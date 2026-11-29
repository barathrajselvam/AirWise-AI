/**
 * Account routes: register, sign in and out, profile, data export and deletion, households and invites.
 * Session tokens are stored only as SHA-256 hashes; the cookie is HttpOnly and SameSite=Lax.
 */
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { audit, type Db } from '../db.ts';
import { body, fail, getCity, idParam, rateLimit, requireUser, type AppEnv, type Ctx, type SessionUser } from '../http.ts';
import { parseProfile, ProfileSchema, type Profile } from '../lib/profile.ts';
import { hashPassword, inviteCode, randomToken, sha256, verifyPassword } from '../lib/security.ts';

export const SESSION_COOKIE = 'aw_session';
const SESSION_DAYS = 30;

const Email = z.string().trim().toLowerCase().email().max(200);
const Password = z.string().min(10, 'must be at least 10 characters').max(200);
const Name = z.string().trim().min(1).max(80);

/** Looks up the user for a session cookie by its SHA-256 hash; returns null if missing or expired. */
export function loadSessionUser(db: Db, token: string | undefined): SessionUser | null {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role, u.language, u.alert_threshold FROM sessions s
       JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > datetime('now')`,
    )
    .get(sha256(token)) as SessionUser | undefined;
  return row ?? null;
}

function startSession(c: Ctx, userId: number): void {
  const { db, config } = c.get('deps');
  const token = randomToken();
  db.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', '+${SESSION_DAYS} days'))`).run(sha256(token), userId);
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  });
}

export interface HouseholdView {
  id: number;
  name: string;
  cityId: string;
  profile: Profile;
  role: 'admin' | 'member';
  members: Array<{ id: number; name: string; role: 'admin' | 'member' }>;
}

/** Returns the household a user belongs to, with its profile, or null. */
export function householdFor(db: Db, userId: number): HouseholdView | null {
  const row = db
    .prepare(
      `SELECT h.id, h.name, h.city_id, h.profile_json, m.role FROM household_members m
       JOIN households h ON h.id = m.household_id WHERE m.user_id = ?`,
    )
    .get(userId) as { id: number; name: string; city_id: string; profile_json: string; role: 'admin' | 'member' } | undefined;
  if (!row) return null;
  const members = db
    .prepare('SELECT u.id, u.name, m.role FROM household_members m JOIN users u ON u.id = m.user_id WHERE m.household_id = ? ORDER BY m.role, u.name')
    .all(row.id) as unknown as HouseholdView['members'];
  return { id: row.id, name: row.name, cityId: row.city_id, profile: parseProfile(JSON.parse(row.profile_json)), role: row.role, members };
}

export const account = new Hono<AppEnv>();

account.post('/auth/register', rateLimit((d) => d.limiters.auth, 'auth'), async (c) => {
  const { db, config } = c.get('deps');
  const input = await body(c, z.object({ email: Email, name: Name, password: Password }));
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(input.email)) fail(409, 'An account with this email already exists. Sign in instead.');
  const role = config.adminEmail && input.email === config.adminEmail ? 'admin' : 'user';
  const result = db
    .prepare('INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(input.email, input.name, await hashPassword(input.password), role);
  const id = Number(result.lastInsertRowid);
  audit(db, id, 'user.register', `user:${id}`, role);
  startSession(c, id);
  return c.json({ ok: true }, 201);
});

account.post('/auth/login', rateLimit((d) => d.limiters.auth, 'auth'), async (c) => {
  const { db } = c.get('deps');
  const input = await body(c, z.object({ email: Email, password: z.string().max(200) }));
  const row = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(input.email) as { id: number; password_hash: string } | undefined;
  // Always run a hash to keep timing similar whether or not the account exists.
  const ok = row ? await verifyPassword(input.password, row.password_hash) : (await hashPassword(input.password), false);
  if (!row || !ok) fail(401, 'Email or password is incorrect.');
  startSession(c, row.id);
  return c.json({ ok: true });
});

account.post('/auth/logout', (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) c.get('deps').db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

account.get('/users/me', (c) => {
  const user = c.get('user');
  if (!user) return c.json({ user: null, household: null });
  return c.json({ user, household: householdFor(c.get('deps').db, user.id) });
});

account.patch('/users/me', async (c) => {
  const user = requireUser(c);
  const input = await body(
    c,
    z.object({ name: Name.optional(), language: z.enum(['en', 'hi']).optional(), alertThreshold: z.number().int().min(51).max(401).optional() }),
  );
  c.get('deps')
    .db.prepare('UPDATE users SET name = COALESCE(?, name), language = COALESCE(?, language), alert_threshold = COALESCE(?, alert_threshold) WHERE id = ?')
    .run(input.name ?? null, input.language ?? null, input.alertThreshold ?? null, user.id);
  return c.json({ ok: true });
});

/** Data export (blueprint §26: export and deletion workflows). */
account.get('/users/me/export', (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const q = (sql: string) => db.prepare(sql).all(user.id);
  c.header('Content-Disposition', 'attachment; filename="airwise-my-data.json"');
  return c.json({
    exportedAt: new Date().toISOString(),
    user,
    household: householdFor(db, user.id),
    actions: q('SELECT action_key, input_json, result_json, created_at FROM user_actions WHERE user_id = ?'),
    indoorReadings: q('SELECT room, pm25, co2, humidity, source, observed_at FROM indoor_readings WHERE user_id = ?'),
    sensors: q('SELECT name, room, created_at FROM sensors WHERE user_id = ?'),
    reports: q('SELECT category, description, location_text, status, created_at FROM pollution_reports WHERE reporter_id = ?'),
    notifications: q('SELECT kind, title, body, created_at FROM notifications WHERE user_id = ?'),
  });
});

account.delete('/users/me', (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const hh = householdFor(db, user.id);
  if (hh && hh.role === 'admin' && hh.members.length === 1) db.prepare('DELETE FROM households WHERE id = ?').run(hh.id);
  db.prepare('UPDATE pollution_reports SET reviewed_by = NULL WHERE reviewed_by = ?').run(user.id);
  db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
  audit(db, null, 'user.delete', `user:${user.id}`);
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

// ── Households ───────────────────────────────────────────────────────────────

const HouseholdInput = z.object({ name: z.string().trim().min(1).max(80), cityId: z.string().max(40), profile: ProfileSchema });

account.post('/households', async (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const input = await body(c, HouseholdInput);
  await getCity(c, input.cityId);
  if (householdFor(db, user.id)) fail(409, 'You already belong to a household. Leave it first to create a new one.');
  const id = Number(db.prepare('INSERT INTO households (name, city_id, profile_json) VALUES (?, ?, ?)').run(input.name, input.cityId, JSON.stringify(input.profile)).lastInsertRowid);
  db.prepare("INSERT INTO household_members (household_id, user_id, role) VALUES (?, ?, 'admin')").run(id, user.id);
  audit(db, user.id, 'household.create', `household:${id}`);
  return c.json({ household: householdFor(db, user.id) }, 201);
});

account.patch('/households/mine', async (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const hh = householdFor(db, user.id);
  if (!hh) fail(404, 'You are not in a household yet.');
  if (hh.role !== 'admin') fail(403, 'Only the household admin can change these settings.');
  const input = await body(c, HouseholdInput.partial());
  if (input.cityId) await getCity(c, input.cityId);
  db.prepare('UPDATE households SET name = COALESCE(?, name), city_id = COALESCE(?, city_id), profile_json = COALESCE(?, profile_json) WHERE id = ?').run(
    input.name ?? null,
    input.cityId ?? null,
    input.profile ? JSON.stringify(input.profile) : null,
    hh.id,
  );
  return c.json({ household: householdFor(db, user.id) });
});

account.post('/households/mine/invites', (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const hh = householdFor(db, user.id);
  if (!hh || hh.role !== 'admin') fail(403, 'Only the household admin can invite members.');
  const code = inviteCode();
  db.prepare("INSERT INTO household_invites (code_hash, household_id, expires_at) VALUES (?, ?, datetime('now', '+7 days'))").run(sha256(code), hh.id);
  audit(db, user.id, 'household.invite', `household:${hh.id}`);
  return c.json({ code, expiresInDays: 7 }, 201);
});

account.post('/households/join', rateLimit((d) => d.limiters.auth, 'join'), async (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const { code } = await body(c, z.object({ code: z.string().trim().toUpperCase().length(8) }));
  if (householdFor(db, user.id)) fail(409, 'You already belong to a household.');
  const invite = db.prepare("SELECT household_id FROM household_invites WHERE code_hash = ? AND expires_at > datetime('now')").get(sha256(code)) as { household_id: number } | undefined;
  if (!invite) fail(404, 'This invite code is not valid or has expired. Ask for a new one.');
  db.prepare('DELETE FROM household_invites WHERE code_hash = ?').run(sha256(code));
  db.prepare("INSERT INTO household_members (household_id, user_id, role) VALUES (?, ?, 'member')").run(invite.household_id, user.id);
  audit(db, user.id, 'household.join', `household:${invite.household_id}`);
  return c.json({ household: householdFor(db, user.id) });
});

account.delete('/households/mine/members/:userId', (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const target = idParam(c, 'userId');
  const hh = householdFor(db, user.id);
  if (!hh || hh.role !== 'admin') fail(403, 'Only the household admin can remove members.');
  if (target === user.id) fail(400, 'Use "Leave household" to remove yourself.');
  db.prepare('DELETE FROM household_members WHERE household_id = ? AND user_id = ?').run(hh.id, target);
  audit(db, user.id, 'household.remove_member', `household:${hh.id}`, `user:${target}`);
  return c.json({ household: householdFor(db, user.id) });
});

account.post('/households/mine/leave', (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const hh = householdFor(db, user.id);
  if (!hh) fail(404, 'You are not in a household.');
  db.prepare('DELETE FROM household_members WHERE user_id = ?').run(user.id);
  const remaining = db.prepare('SELECT user_id, role FROM household_members WHERE household_id = ? ORDER BY role').all(hh.id) as Array<{ user_id: number; role: string }>;
  if (!remaining.length) db.prepare('DELETE FROM households WHERE id = ?').run(hh.id);
  else if (!remaining.some((m) => m.role === 'admin')) db.prepare("UPDATE household_members SET role = 'admin' WHERE household_id = ? AND user_id = ?").run(hh.id, remaining[0]!.user_id);
  audit(db, user.id, 'household.leave', `household:${hh.id}`);
  return c.json({ ok: true });
});
