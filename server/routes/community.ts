/**
 * Community routes: groups, membership, pollution reports with coordinator moderation, and activities.
 * Reports are returned without the reporter's identity.
 */
import { Hono } from 'hono';
import { z } from 'zod';
import { audit, type Db } from '../db.ts';
import { body, fail, getCity, idParam, requireUser, type AppEnv, type SessionUser } from '../http.ts';

export const REPORT_CATEGORIES = ['open_burning', 'construction_dust', 'vehicle_smoke', 'industrial_smoke', 'garbage_dump', 'other'] as const;

function membership(db: Db, communityId: number, userId: number | undefined): 'coordinator' | 'member' | null {
  if (!userId) return null;
  const row = db.prepare('SELECT role FROM community_members WHERE community_id = ? AND user_id = ?').get(communityId, userId) as { role: 'coordinator' | 'member' } | undefined;
  return row?.role ?? null;
}

function canModerate(db: Db, communityId: number, user: SessionUser): boolean {
  return user.role === 'admin' || membership(db, communityId, user.id) === 'coordinator';
}

function exists(db: Db, id: number): void {
  if (!db.prepare('SELECT 1 FROM communities WHERE id = ?').get(id)) fail(404, 'Community not found.');
}

export const community = new Hono<AppEnv>();

community.get('/community/communities', async (c) => {
  const { db } = c.get('deps');
  const city = await getCity(c, c.req.query('city'));
  const userId = c.get('user')?.id ?? 0;
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.area,
        (SELECT COUNT(*) FROM community_members m WHERE m.community_id = c.id) AS members,
        (SELECT role FROM community_members m WHERE m.community_id = c.id AND m.user_id = ?) AS myRole
       FROM communities c WHERE c.city_id = ? ORDER BY members DESC, c.name LIMIT 50`,
    )
    .all(userId, city.id);
  return c.json({ communities: rows });
});

community.post('/community/communities', async (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const input = await body(c, z.object({ name: z.string().trim().min(3).max(80), cityId: z.string().max(40), area: z.string().trim().min(2).max(80) }));
  await getCity(c, input.cityId);
  const id = Number(db.prepare('INSERT INTO communities (name, city_id, area, created_by) VALUES (?, ?, ?, ?)').run(input.name, input.cityId, input.area, user.id).lastInsertRowid);
  db.prepare("INSERT INTO community_members (community_id, user_id, role) VALUES (?, ?, 'coordinator')").run(id, user.id);
  audit(db, user.id, 'community.create', `community:${id}`);
  return c.json({ id }, 201);
});

community.post('/community/communities/:id/join', (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const id = idParam(c);
  exists(db, id);
  db.prepare("INSERT OR IGNORE INTO community_members (community_id, user_id, role) VALUES (?, ?, 'member')").run(id, user.id);
  return c.json({ ok: true });
});

community.post('/community/communities/:id/leave', (c) => {
  const user = requireUser(c);
  c.get('deps').db.prepare('DELETE FROM community_members WHERE community_id = ? AND user_id = ?').run(idParam(c), user.id);
  return c.json({ ok: true });
});

/** Aggregated dashboard. Never exposes household details or who filed a report. */
community.get('/community/communities/:id', (c) => {
  const { db } = c.get('deps');
  const id = idParam(c);
  const info = db.prepare('SELECT id, name, area, city_id AS cityId FROM communities WHERE id = ?').get(id);
  if (!info) fail(404, 'Community not found.');
  const user = c.get('user');
  const myRole = membership(db, id, user?.id);
  const moderator = user ? canModerate(db, id, user) : false;

  const members = (db.prepare('SELECT COUNT(*) n FROM community_members WHERE community_id = ?').get(id) as { n: number }).n;
  const impact = db
    .prepare(
      `SELECT COUNT(a.id) actions, COALESCE(SUM(json_extract(a.result_json, '$.co2eKg')), 0) co2eKg,
        COUNT(DISTINCT a.user_id) participants
       FROM user_actions a JOIN community_members m ON m.user_id = a.user_id
       WHERE m.community_id = ? AND a.created_at > datetime('now', '-30 days')`,
    )
    .get(id) as { actions: number; co2eKg: number; participants: number };

  const reports = db
    .prepare(
      `SELECT id, category, description, location_text AS locationText, status, created_at AS createdAt,
        CASE WHEN reporter_id = ? THEN 1 ELSE 0 END AS mine
       FROM pollution_reports WHERE community_id = ? AND (status != 'rejected' OR ? = 1)
       ORDER BY created_at DESC, id DESC LIMIT 50`,
    )
    .all(user?.id ?? 0, id, moderator ? 1 : 0);

  const activities = db
    .prepare(
      `SELECT a.id, a.title, a.description, a.happens_on AS happensOn,
        (SELECT COUNT(*) FROM activity_participants p WHERE p.activity_id = a.id) AS participants,
        EXISTS (SELECT 1 FROM activity_participants p WHERE p.activity_id = a.id AND p.user_id = ?) AS joined
       FROM community_activities a WHERE a.community_id = ? AND a.happens_on >= date('now', '-1 day')
       ORDER BY a.happens_on LIMIT 20`,
    )
    .all(user?.id ?? 0, id);

  const byCategory = db.prepare("SELECT category, COUNT(*) n FROM pollution_reports WHERE community_id = ? AND status != 'rejected' GROUP BY category").all(id);

  return c.json({
    community: info,
    myRole,
    canModerate: moderator,
    stats: { members, ...impact, co2eKg: Math.round(impact.co2eKg * 10) / 10 },
    reportsByCategory: byCategory,
    reports,
    activities,
    note: 'Collective impact counts actions logged by members in the last 30 days. Individual households are never shown.',
  });
});

community.post('/community/communities/:id/reports', async (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const id = idParam(c);
  exists(db, id);
  if (!membership(db, id, user.id)) fail(403, 'Join this community to report an issue here.');
  const input = await body(
    c,
    z.object({ category: z.enum(REPORT_CATEGORIES), description: z.string().trim().min(10).max(600), locationText: z.string().trim().min(3).max(120) }),
  );
  const recent = (db.prepare("SELECT COUNT(*) n FROM pollution_reports WHERE reporter_id = ? AND created_at > datetime('now', '-1 hour')").get(user.id) as { n: number }).n;
  if (recent >= 5) fail(429, 'You can file up to 5 reports an hour.');
  const reportId = Number(db.prepare('INSERT INTO pollution_reports (community_id, reporter_id, category, description, location_text) VALUES (?, ?, ?, ?, ?)').run(id, user.id, input.category, input.description, input.locationText).lastInsertRowid);
  audit(db, user.id, 'report.create', `report:${reportId}`);
  return c.json({ id: reportId, status: 'unverified' }, 201);
});

community.patch('/community/reports/:id', async (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const id = idParam(c);
  const report = db.prepare('SELECT community_id FROM pollution_reports WHERE id = ?').get(id) as { community_id: number } | undefined;
  if (!report) fail(404, 'Report not found.');
  if (!canModerate(db, report.community_id, user)) fail(403, 'Only coordinators can review reports.');
  const { status } = await body(c, z.object({ status: z.enum(['verified', 'rejected', 'unverified']) }));
  db.prepare('UPDATE pollution_reports SET status = ?, reviewed_by = ? WHERE id = ?').run(status, user.id, id);
  audit(db, user.id, `report.${status}`, `report:${id}`);
  return c.json({ ok: true, status });
});

community.post('/community/communities/:id/activities', async (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const id = idParam(c);
  exists(db, id);
  if (!canModerate(db, id, user)) fail(403, 'Only coordinators can add activities.');
  const input = await body(c, z.object({ title: z.string().trim().min(3).max(100), description: z.string().trim().max(600).default(''), happensOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }));
  const activityId = Number(db.prepare('INSERT INTO community_activities (community_id, title, description, happens_on, created_by) VALUES (?, ?, ?, ?, ?)').run(id, input.title, input.description, input.happensOn, user.id).lastInsertRowid);
  audit(db, user.id, 'activity.create', `activity:${activityId}`);
  return c.json({ id: activityId }, 201);
});

community.post('/community/activities/:id/join', (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const id = idParam(c);
  const activity = db.prepare('SELECT community_id FROM community_activities WHERE id = ?').get(id) as { community_id: number } | undefined;
  if (!activity) fail(404, 'Activity not found.');
  if (!membership(db, activity.community_id, user.id)) fail(403, 'Join the community first.');
  const joined = db.prepare('SELECT 1 FROM activity_participants WHERE activity_id = ? AND user_id = ?').get(id, user.id);
  if (joined) db.prepare('DELETE FROM activity_participants WHERE activity_id = ? AND user_id = ?').run(id, user.id);
  else db.prepare('INSERT INTO activity_participants (activity_id, user_id) VALUES (?, ?)').run(id, user.id);
  return c.json({ joined: !joined });
});
