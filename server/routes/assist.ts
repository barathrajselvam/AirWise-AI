/**
 * Core feature routes: cities, current environment, the assistant, the daily planner, indoor guidance,
 * readings and sensors, purifier filters, route comparison and impact logging.
 */
import { Hono } from 'hono';
import { z } from 'zod';
import { ask, localise } from '../agents/orchestrator.ts';
import { communityAgent, indoorAgent, sustainabilityAgent } from '../agents/specialists.ts';
import type { AgentContext, IndoorReading } from '../agents/types.ts';
import { audit, type Db } from '../db.ts';
import { body, fail, getCity, idParam, rateLimit, requireUser, type AppEnv, type Ctx } from '../http.ts';
import { CATEGORIES } from '../lib/aqi.ts';
import type { City, EnvironmentSnapshot } from '../lib/environment.ts';
import { calculateImpact, GRID_FACTOR, IMPACT_METHOD_VERSION, LPG_FACTOR, MODE_FACTORS, type ImpactAction, type ImpactResult } from '../lib/impact.ts';
import { buildDailyPlan } from '../lib/planner.ts';
import { ProfileSchema, DEFAULT_PROFILE, type Profile } from '../lib/profile.ts';
import { routeComparison } from '../lib/routing.ts';
import { randomToken, sha256 } from '../lib/security.ts';
import { CATEGORY_LABEL, CATEGORY_RANK, type Lang } from '../lib/text.ts';
import { householdFor } from './account.ts';

const Lang = z.enum(['en', 'hi']).default('en');
const CityId = z.string().max(40);
const ManualReading = z.object({
  room: z.string().trim().min(1).max(40).default('Living room'),
  pm25: z.number().min(0).max(2000),
  co2: z.number().min(200).max(10000).nullable().optional(),
  humidity: z.number().min(0).max(100).nullable().optional(),
});

async function snapshotFor(c: Ctx, city: City): Promise<EnvironmentSnapshot | null> {
  try {
    return await c.get('deps').environment.get(city);
  } catch (error) {
    console.warn(`Environment data unavailable for ${city.id}: ${(error as Error).message}`);
    return null;
  }
}

/** Signed-in household members use their saved profile; guests may send one. */
function profileFor(c: Ctx, guestProfile: Profile | undefined): Profile {
  const user = c.get('user');
  if (user) {
    const hh = householdFor(c.get('deps').db, user.id);
    if (hh) return hh.profile;
  }
  return guestProfile ?? DEFAULT_PROFILE;
}

function latestIndoor(db: Db, userId: number | undefined): IndoorReading | null {
  if (!userId) return null;
  const row = db
    .prepare("SELECT room, pm25, co2, humidity, source, observed_at FROM indoor_readings WHERE user_id = ? AND observed_at > datetime('now', '-3 hours') ORDER BY observed_at DESC LIMIT 1")
    .get(userId) as { room: string; pm25: number; co2: number | null; humidity: number | null; source: 'sensor' | 'manual'; observed_at: string } | undefined;
  return row ? { room: row.room, pm25: row.pm25, co2: row.co2, humidity: row.humidity, source: row.source, observedAt: `${row.observed_at.replace(' ', 'T')}Z` } : null;
}

function impactTotals(db: Db, userId: number | undefined): AgentContext['impactTotals'] {
  if (!userId) return undefined;
  const rows = db.prepare('SELECT result_json FROM user_actions WHERE user_id = ?').all(userId) as Array<{ result_json: string }>;
  let co2eKg = 0;
  let savingsInr = 0;
  for (const r of rows) {
    const parsed = JSON.parse(r.result_json) as { co2eKg: number | null; savingsInr: number | null };
    co2eKg += parsed.co2eKg ?? 0;
    savingsInr += parsed.savingsInr ?? 0;
  }
  return { co2eKg, savingsInr, actions: rows.length };
}

export const assist = new Hono<AppEnv>();

// ── Environment ──────────────────────────────────────────────────────────────

/** Featured cities, shown before the user types a search. */
assist.get('/cities', (c) => {
  c.header('Cache-Control', 'public, max-age=600');
  return c.json({ cities: c.get('deps').cities.featured() });
});

/** Any populated place in India, from the Open-Meteo Geocoding API (GeoNames data). */
assist.get('/cities/search', rateLimit((d) => d.limiters.citySearch, 'city-search'), async (c) => {
  const q = (c.req.query('q') ?? '').slice(0, 60);
  const { results, directoryAvailable } = await c.get('deps').cities.search(q);
  c.header('Cache-Control', 'public, max-age=3600');
  return c.json({ cities: results, directoryAvailable, source: 'Open-Meteo Geocoding API (GeoNames)' });
});

assist.get('/cities/:id', async (c) => {
  const city = await getCity(c, c.req.param('id'));
  const row = c.get('deps').db.prepare('SELECT id, name, name_hi, state, state_hi, population, lat, lon, featured FROM cities WHERE id = ?').get(city.id);
  return c.json({ city: row });
});

assist.get('/environment/current', async (c) => {
  const city = await getCity(c, c.req.query('city'));
  const snapshot = await snapshotFor(c, city);
  if (!snapshot) fail(503, 'Air quality data is temporarily unavailable. Please try again in a few minutes.');
  c.header('Cache-Control', 'private, max-age=300');
  return c.json(snapshot);
});

// ── Assistant ────────────────────────────────────────────────────────────────

const ChatInput = z.object({
  message: z.string().trim().min(1).max(1000),
  cityId: CityId,
  lang: Lang,
  profile: ProfileSchema.optional(),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(2000) })).max(12).default([]),
});

assist.post('/assistant/chat', rateLimit((d) => d.limiters.assistant, 'assistant'), async (c) => {
  const { db, llm } = c.get('deps');
  const input = await body(c, ChatInput);
  const city = await getCity(c, input.cityId);
  const user = c.get('user');
  const ctx: AgentContext = {
    env: await snapshotFor(c, city),
    profile: profileFor(c, input.profile),
    indoor: latestIndoor(db, user?.id),
    impactTotals: impactTotals(db, user?.id),
  };
  const result = await ask({ message: input.message, history: input.history, lang: input.lang, ctx }, { llm });
  db.prepare('INSERT INTO ai_runs (intent, agents, engine, safety, latency_ms) VALUES (?, ?, ?, ?, ?)').run(
    result.intent,
    result.agents.join(','),
    result.engine,
    result.safety.status,
    result.latencyMs,
  );
  return c.json(result);
});

// ── Planner and recommendations ──────────────────────────────────────────────

assist.post('/planner/daily', async (c) => {
  const { db } = c.get('deps');
  const input = await body(c, z.object({ cityId: CityId, lang: Lang, profile: ProfileSchema.optional() }));
  const city = await getCity(c, input.cityId);
  const user = c.get('user');
  const ctx: AgentContext = { env: await snapshotFor(c, city), profile: profileFor(c, input.profile), indoor: latestIndoor(db, user?.id) };
  return c.json(buildDailyPlan(ctx, input.lang));
});

assist.post('/recommendations/:id/feedback', async (c) => {
  const id = c.req.param('id');
  if (!/^[a-z0-9-]{3,60}$/.test(id)) fail(400, 'Invalid recommendation id.');
  const { verdict } = await body(c, z.object({ verdict: z.enum(['accepted', 'rejected']) }));
  // Stored anonymously: only which recommendation and the verdict.
  audit(c.get('deps').db, null, `recommendation.${verdict}`, `recommendation:${id}`);
  return c.json({ ok: true });
});

assist.post('/community/suggestions', async (c) => {
  const input = await body(c, z.object({ cityId: CityId, lang: Lang }));
  const city = await getCity(c, input.cityId);
  const finding = communityAgent({ env: await snapshotFor(c, city), profile: DEFAULT_PROFILE, indoor: null });
  return c.json({ recommendations: finding.recommendations.map((r) => localise(r, input.lang)), limitations: finding.limitations });
});

// ── Indoor air ───────────────────────────────────────────────────────────────

assist.post('/indoor/guidance', async (c) => {
  const { db } = c.get('deps');
  const input = await body(c, z.object({ cityId: CityId, lang: Lang, profile: ProfileSchema.optional(), reading: ManualReading.optional() }));
  const city = await getCity(c, input.cityId);
  const user = c.get('user');
  const guestReading: IndoorReading | null = input.reading
    ? { room: input.reading.room, pm25: input.reading.pm25, co2: input.reading.co2 ?? null, humidity: input.reading.humidity ?? null, source: 'manual', observedAt: new Date().toISOString() }
    : null;
  const env = await snapshotFor(c, city);
  const indoor = guestReading ?? latestIndoor(db, user?.id);
  const finding = indoorAgent({ env, profile: profileFor(c, input.profile), indoor });
  const filter = user ? (db.prepare('SELECT installed_on, interval_days FROM purifier_filters WHERE user_id = ?').get(user.id) as { installed_on: string; interval_days: number } | undefined) : undefined;
  return c.json({
    indoor,
    outdoorPm25: env?.pollutants.find((p) => p.key === 'pm25')?.latest ?? null,
    outdoorCategory: env?.aqi.category ?? null,
    recommendations: finding.recommendations.map((r) => localise(r, input.lang)),
    evidence: finding.evidence,
    limitations: finding.limitations,
    filter: filter ? { installedOn: filter.installed_on, intervalDays: filter.interval_days } : null,
  });
});

assist.post('/indoor/readings', async (c) => {
  const user = requireUser(c);
  const input = await body(c, ManualReading);
  c.get('deps').db.prepare("INSERT INTO indoor_readings (user_id, room, pm25, co2, humidity, source) VALUES (?, ?, ?, ?, ?, 'manual')").run(user.id, input.room, input.pm25, input.co2 ?? null, input.humidity ?? null);
  return c.json({ ok: true }, 201);
});

assist.get('/indoor/readings', (c) => {
  const user = requireUser(c);
  const rows = c.get('deps').db.prepare('SELECT room, pm25, co2, humidity, source, observed_at FROM indoor_readings WHERE user_id = ? ORDER BY observed_at DESC LIMIT 48').all(user.id);
  return c.json({ readings: rows });
});

assist.get('/indoor/sensors', (c) => {
  const user = requireUser(c);
  const rows = c.get('deps').db.prepare('SELECT id, name, room, created_at FROM sensors WHERE user_id = ? ORDER BY id').all(user.id);
  return c.json({ sensors: rows });
});

assist.post('/indoor/sensors', async (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const input = await body(c, z.object({ name: z.string().trim().min(1).max(60), room: z.string().trim().min(1).max(40) }));
  const count = (db.prepare('SELECT COUNT(*) n FROM sensors WHERE user_id = ?').get(user.id) as { n: number }).n;
  if (count >= 10) fail(409, 'You can register up to 10 sensors.');
  const token = `aws_${randomToken(24)}`;
  const id = Number(db.prepare('INSERT INTO sensors (user_id, name, room, token_hash) VALUES (?, ?, ?, ?)').run(user.id, input.name, input.room, sha256(token)).lastInsertRowid);
  audit(db, user.id, 'sensor.register', `sensor:${id}`);
  // The token is shown once; only its hash is stored.
  return c.json({ id, token }, 201);
});

assist.delete('/indoor/sensors/:id', (c) => {
  const user = requireUser(c);
  const { db } = c.get('deps');
  const id = idParam(c);
  const res = db.prepare('DELETE FROM sensors WHERE id = ? AND user_id = ?').run(id, user.id);
  if (!res.changes) fail(404, 'Sensor not found.');
  audit(db, user.id, 'sensor.delete', `sensor:${id}`);
  return c.json({ ok: true });
});

/** Device ingestion: `Authorization: Bearer aws_…`. */
assist.post('/indoor/sensor-readings', rateLimit((d) => d.limiters.auth, 'sensor'), async (c) => {
  const { db } = c.get('deps');
  const auth = c.req.header('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const sensor = token ? (db.prepare('SELECT id, user_id, room FROM sensors WHERE token_hash = ?').get(sha256(token)) as { id: number; user_id: number; room: string } | undefined) : undefined;
  if (!sensor) fail(401, 'Unknown sensor token.');
  const input = await body(c, ManualReading.omit({ room: true }));
  db.prepare("INSERT INTO indoor_readings (user_id, sensor_id, room, pm25, co2, humidity, source) VALUES (?, ?, ?, ?, ?, ?, 'sensor')").run(sensor.user_id, sensor.id, sensor.room, input.pm25, input.co2 ?? null, input.humidity ?? null);
  return c.json({ ok: true }, 201);
});

assist.put('/indoor/filter', async (c) => {
  const user = requireUser(c);
  const input = await body(c, z.object({ installedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), intervalDays: z.number().int().min(14).max(730) }));
  c.get('deps').db.prepare('INSERT INTO purifier_filters (user_id, installed_on, interval_days) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET installed_on = excluded.installed_on, interval_days = excluded.interval_days').run(user.id, input.installedOn, input.intervalDays);
  return c.json({ ok: true });
});

// ── Mobility ─────────────────────────────────────────────────────────────────

assist.post('/mobility/routes', rateLimit((d) => d.limiters.routing, 'routing'), async (c) => {
  const { config, fetchImpl } = c.get('deps');
  const input = await body(
    c,
    z.object({
      cityId: CityId,
      from: z.string().trim().min(3).max(120),
      to: z.string().trim().min(3).max(120),
      usualMode: z.enum(['car', 'two_wheeler', 'auto', 'bus', 'metro', 'walk', 'cycle']).default('car'),
    }),
  );
  if (!config.allowNetwork) fail(503, 'Route lookup is turned off in offline mode.');
  const city = await getCity(c, input.cityId);
  const env = await snapshotFor(c, city);
  const pm25 = env?.pollutants.find((p) => p.key === 'pm25')?.latest ?? null;
  const severe = env?.aqi.category ? CATEGORY_RANK[env.aqi.category] >= 3 : false;
  // Bias the geocoder towards the selected city.
  const q = (s: string) => (s.toLowerCase().includes(city.name.toLowerCase().split(' ')[0]!) ? s : `${s}, ${city.name}`);
  try {
    const result = await routeComparison(q(input.from), q(input.to), pm25, severe, input.usualMode, fetchImpl);
    if ('error' in result) fail(404, result.error);
    return c.json({ ...result, outdoorPm25: pm25 });
  } catch (error) {
    if (error instanceof Error && 'status' in error) throw error;
    fail(502, 'The route service is not responding. Try again shortly.');
  }
});

// ── Impact ───────────────────────────────────────────────────────────────────

const TravelMode = z.enum(['car', 'two_wheeler', 'auto', 'bus', 'metro', 'walk', 'cycle']);
const ActionInput: z.ZodType<ImpactAction> = z.discriminatedUnion('key', [
  z.object({ key: z.literal('switch_trip'), from: TravelMode, to: TravelMode, km: z.number().min(0.1).max(500), trips: z.number().int().min(1).max(60) }),
  z.object({ key: z.literal('save_electricity'), kwh: z.number().min(0.1).max(2000) }),
  z.object({ key: z.literal('pressure_cooker'), meals: z.number().int().min(1).max(200) }),
  z.object({ key: z.literal('no_burning'), occasions: z.number().int().min(1).max(100) }),
  z.object({ key: z.literal('carpool'), km: z.number().min(0.1).max(500), trips: z.number().int().min(1).max(60), people: z.number().int().min(2).max(8) }),
]);

assist.get('/impact/factors', (c) =>
  c.json({ methodVersion: IMPACT_METHOD_VERSION, modes: MODE_FACTORS, grid: GRID_FACTOR, lpg: LPG_FACTOR }),
);

assist.post('/impact/estimate', async (c) => c.json(calculateImpact(await body(c, ActionInput))));

assist.post('/impact/actions', async (c) => {
  const user = requireUser(c);
  const action = await body(c, ActionInput);
  const result = calculateImpact(action);
  c.get('deps').db.prepare('INSERT INTO user_actions (user_id, action_key, input_json, result_json) VALUES (?, ?, ?, ?)').run(user.id, action.key, JSON.stringify(action), JSON.stringify(result));
  return c.json(result, 201);
});

assist.get('/impact/summary', (c) => {
  const user = requireUser(c);
  const rows = c.get('deps').db.prepare('SELECT id, action_key, result_json, created_at FROM user_actions WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 200').all(user.id) as Array<{ id: number; action_key: string; result_json: string; created_at: string }>;
  const actions = rows.map((r) => ({ id: r.id, createdAt: r.created_at, ...(JSON.parse(r.result_json) as ImpactResult) }));
  const sum = (k: 'co2eKg' | 'savingsInr') => actions.reduce((a, b) => a + (b[k] ?? 0), 0);
  return c.json({
    totals: { co2eKg: Math.round(sum('co2eKg') * 100) / 100, savingsInr: Math.round(sum('savingsInr')), actions: actions.length },
    actions,
    note: 'Estimates of greenhouse-gas emissions and money saved. They are not measured changes in local AQI.',
  });
});

assist.post('/sustainability/suggestions', async (c) => {
  const input = await body(c, z.object({ lang: Lang, profile: ProfileSchema.optional() }));
  const finding = sustainabilityAgent({ env: null, profile: profileFor(c, input.profile), indoor: null });
  return c.json({ recommendations: finding.recommendations.map((r) => localise(r, input.lang)), limitations: finding.limitations });
});

// ── Notifications ────────────────────────────────────────────────────────────

async function refreshNotifications(c: Ctx, userId: number, threshold: number, lang: Lang): Promise<void> {
  const { db } = c.get('deps');
  const hh = householdFor(db, userId);
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const insert = db.prepare('INSERT OR IGNORE INTO notifications (user_id, kind, title, body, dedupe_key) VALUES (?, ?, ?, ?, ?)');

  if (hh) {
    const city = await c.get('deps').cities.resolve(hh.cityId);
    const env = city ? await snapshotFor(c, city) : null;
    if (env?.aqi.aqi !== null && env?.aqi.aqi !== undefined && env.aqi.category && env.aqi.aqi >= threshold) {
      const label = CATEGORY_LABEL[env.aqi.category][lang];
      insert.run(
        userId,
        'aqi_alert',
        lang === 'hi' ? `${env.city.name_hi} में वायु गुणवत्ता ${label}` : `Air quality in ${env.city.name} is ${label}`,
        lang === 'hi' ? `अनुमानित AQI ${env.aqi.aqi}। आज की योजना में सबसे साफ़ समय देखें।` : `Estimated AQI ${env.aqi.aqi}. Check today’s plan for the cleanest hours.`,
        `aqi:${hh.cityId}:${today}:${env.aqi.category}`,
      );
    }
  }

  const filter = db.prepare("SELECT installed_on, interval_days FROM purifier_filters WHERE user_id = ? AND date(installed_on, '+' || interval_days || ' days') <= date('now')").get(userId) as { installed_on: string } | undefined;
  if (filter) {
    insert.run(
      userId,
      'filter_due',
      lang === 'hi' ? 'प्यूरीफ़ायर फ़िल्टर बदलने का समय' : 'Time to check your purifier filter',
      lang === 'hi' ? 'पुराना फ़िल्टर हवा कम साफ़ करता है। फ़िल्टर बदलने के बाद नई तारीख डालें।' : 'A clogged filter cleans much less air. Update the date after you replace it.',
      `filter:${filter.installed_on}`,
    );
  }
}

assist.get('/notifications', async (c) => {
  const user = requireUser(c);
  await refreshNotifications(c, user.id, user.alert_threshold, user.language);
  const rows = c.get('deps').db.prepare('SELECT id, kind, title, body, read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 30').all(user.id);
  return c.json({ notifications: rows, thresholds: CATEGORIES.slice(1).map((k) => ({ key: k.key, min: k.min })) });
});

assist.post('/notifications/read-all', (c) => {
  const user = requireUser(c);
  c.get('deps').db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(user.id);
  return c.json({ ok: true });
});
