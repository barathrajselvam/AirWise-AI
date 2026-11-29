/** Admin routes. Every handler requires the admin role, and changes are written to the audit log. */
import { Hono } from 'hono';
import { z } from 'zod';
import { audit } from '../db.ts';
import { body, fail, idParam, requireRole, type AppEnv } from '../http.ts';
import { GRID_FACTOR, IMPACT_METHOD_VERSION, LPG_FACTOR, MODE_FACTORS } from '../lib/impact.ts';
import { METHODOLOGY } from '../lib/aqi.ts';

export const admin = new Hono<AppEnv>();

admin.use('/admin/*', async (c, next) => {
  requireRole(c, 'admin');
  await next();
});

admin.get('/admin/overview', (c) => {
  const { db, llm } = c.get('deps');
  const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  return c.json({
    users: n('SELECT COUNT(*) n FROM users'),
    households: n('SELECT COUNT(*) n FROM households'),
    communities: n('SELECT COUNT(*) n FROM communities'),
    pendingReports: n("SELECT COUNT(*) n FROM pollution_reports WHERE status = 'unverified'"),
    actions: n('SELECT COUNT(*) n FROM user_actions'),
    sensors: n('SELECT COUNT(*) n FROM sensors'),
    aiEngine: llm ? llm.name : 'rules only (no GEMINI_API_KEY set)',
    aqiMethodology: METHODOLOGY,
  });
});

admin.get('/admin/cities', (c) =>
  c.json({ cities: c.get('deps').db.prepare('SELECT id, name, name_hi, state, population, enabled, featured, source FROM cities ORDER BY featured DESC, population DESC, name').all() }),
);

/** Adds a city from the directory (by `gn-` id from city search) and features it. */
admin.post('/admin/cities', async (c) => {
  const user = requireRole(c, 'admin');
  const { db, cities } = c.get('deps');
  const { id } = await body(c, z.object({ id: z.string().regex(/^(gn-\d{1,10}|[a-z][a-z0-9-]{1,30})$/) }));
  const city = await cities.resolve(id);
  if (!city) fail(404, 'City not found in the directory, or it is disabled.');
  db.prepare('UPDATE cities SET featured = 1 WHERE id = ?').run(city.id);
  audit(db, user.id, 'city.feature', `city:${city.id}`, city.name);
  return c.json({ ok: true, id: city.id }, 201);
});

admin.patch('/admin/cities/:cityId', async (c) => {
  const user = requireRole(c, 'admin');
  const { db } = c.get('deps');
  const input = await body(c, z.object({ enabled: z.boolean().optional(), featured: z.boolean().optional() }));
  const id = c.req.param('cityId');
  const res = db
    .prepare('UPDATE cities SET enabled = COALESCE(?, enabled), featured = COALESCE(?, featured) WHERE id = ?')
    .run(input.enabled === undefined ? null : Number(input.enabled), input.featured === undefined ? null : Number(input.featured), id);
  if (!res.changes) fail(404, 'City not found.');
  if (input.enabled !== undefined) audit(db, user.id, input.enabled ? 'city.enable' : 'city.disable', `city:${id}`);
  if (input.featured !== undefined) audit(db, user.id, input.featured ? 'city.feature' : 'city.unfeature', `city:${id}`);
  return c.json({ ok: true });
});

admin.get('/admin/users', (c) => {
  const q = `%${(c.req.query('q') ?? '').slice(0, 60)}%`;
  const rows = c.get('deps').db.prepare('SELECT id, email, name, role, created_at FROM users WHERE email LIKE ? OR name LIKE ? ORDER BY id DESC LIMIT 100').all(q, q);
  return c.json({ users: rows });
});

admin.patch('/admin/users/:id', async (c) => {
  const user = requireRole(c, 'admin');
  const { db } = c.get('deps');
  const id = idParam(c);
  if (id === user.id) fail(400, 'You cannot change your own role.');
  const { role } = await body(c, z.object({ role: z.enum(['user', 'coordinator', 'admin']) }));
  const res = db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
  if (!res.changes) fail(404, 'User not found.');
  audit(db, user.id, 'user.role', `user:${id}`, role);
  return c.json({ ok: true });
});

admin.get('/admin/reports', (c) => {
  const status = c.req.query('status') ?? 'unverified';
  if (!['unverified', 'verified', 'rejected'].includes(status)) fail(400, 'Unknown status.');
  const rows = c.get('deps').db
    .prepare(
      `SELECT r.id, r.category, r.description, r.location_text AS locationText, r.status, r.created_at AS createdAt, c.name AS community
       FROM pollution_reports r JOIN communities c ON c.id = r.community_id WHERE r.status = ? ORDER BY r.created_at DESC LIMIT 100`,
    )
    .all(status);
  return c.json({ reports: rows });
});

admin.get('/admin/agents/metrics', (c) => {
  const { db } = c.get('deps');
  const totals = db
    .prepare(
      `SELECT COUNT(*) runs, COALESCE(ROUND(AVG(latency_ms)), 0) avgLatencyMs,
        COALESCE(SUM(engine != 'rules'), 0) llmRuns, COALESCE(SUM(safety = 'revised'), 0) revised
       FROM ai_runs WHERE created_at > datetime('now', '-7 days')`,
    )
    .get();
  const byIntent = db.prepare("SELECT intent, COUNT(*) n, ROUND(AVG(latency_ms)) avgMs FROM ai_runs WHERE created_at > datetime('now', '-7 days') GROUP BY intent ORDER BY n DESC").all();
  const feedback = db.prepare("SELECT action, COUNT(*) n FROM audit_logs WHERE action LIKE 'recommendation.%' GROUP BY action").all();
  return c.json({ window: '7 days', totals, byIntent, feedback });
});

admin.get('/admin/audit', (c) => {
  const rows = c.get('deps').db
    .prepare('SELECT a.id, a.action, a.resource, a.detail, a.created_at AS createdAt, u.email AS actor FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.id DESC LIMIT 200')
    .all();
  return c.json({ entries: rows });
});

admin.get('/admin/factors', (c) => c.json({ methodVersion: IMPACT_METHOD_VERSION, modes: MODE_FACTORS, grid: GRID_FACTOR, lpg: LPG_FACTOR }));
