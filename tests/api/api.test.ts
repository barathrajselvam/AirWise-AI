import { describe, expect, it } from 'vitest';
import { client, FixtureProvider, geoFetch, series, signUp, SMOG, testApp } from '../fixtures.ts';

describe('security middleware', () => {
  it('sets security headers including a strict CSP', async () => {
    const { app } = testApp();
    const res = await app.request('http://localhost/api/health');
    expect(res.headers.get('content-security-policy')).toMatch(/default-src 'self'/);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');
  });

  it('blocks cross-site unsafe requests', async () => {
    const c = client(testApp().app);
    const res = await c.post('/api/v1/auth/login', { email: 'a@b.co', password: 'x' }, { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });

  it('requires JSON for unsafe requests', async () => {
    const { app } = testApp();
    const res = await app.request('http://localhost/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'email=a' });
    expect(res.status).toBe(415);
  });

  it('rejects oversized bodies', async () => {
    const c = client(testApp().app);
    const res = await c.post('/api/v1/assistant/chat', { message: 'x'.repeat(40_000), cityId: 'delhi' });
    expect(res.status).toBe(413);
  });

  it('rate-limits login attempts', async () => {
    const c = client(testApp().app);
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await c.post('/api/v1/auth/login', { email: 'nobody@example.test', password: 'wrong' })).status;
    expect(last).toBe(429);
  });

  it('validates input and explains the problem', async () => {
    const c = client(testApp().app);
    const res = await c.post('/api/v1/auth/register', { email: 'not-an-email', name: 'x', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/email/);
  });

  it('does not leak internals on server errors', async () => {
    const { app } = testApp();
    app.get('/api/boom', () => {
      throw new Error('secret stack detail');
    });
    const res = await app.request('http://localhost/api/boom');
    expect(res.status).toBe(500);
    expect(await res.text()).not.toMatch(/secret/);
  });
});

describe('accounts and sessions', () => {
  it('registers, keeps a session cookie, and signs out', async () => {
    const c = client(testApp().app);
    const reg = await signUp(c, 'asha@example.test', 'Asha');
    const cookie = reg.headers.get('set-cookie')!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect((await c.get('/api/v1/users/me')).body.user.name).toBe('Asha');
    await c.post('/api/v1/auth/logout');
    expect((await c.get('/api/v1/users/me')).body.user).toBeNull();
  });

  it('stores passwords hashed, never in plain text', async () => {
    const { app, db } = testApp();
    await signUp(client(app), 'b@example.test');
    const row = db.prepare('SELECT password_hash FROM users').get() as { password_hash: string };
    expect(row.password_hash).toMatch(/^scrypt\$/);
    expect(row.password_hash).not.toContain('correct horse');
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    const { app } = testApp();
    const c = client(app);
    await signUp(c, 'c@example.test');
    const wrong = await client(app).post('/api/v1/auth/login', { email: 'c@example.test', password: 'nope' });
    const unknown = await client(app).post('/api/v1/auth/login', { email: 'zz@example.test', password: 'nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.body.error).toBe(wrong.body.error);
  });

  it('exports and deletes personal data', async () => {
    const { app, db } = testApp();
    const c = client(app);
    await signUp(c, 'd@example.test');
    await c.post('/api/v1/indoor/readings', { room: 'Bedroom', pm25: 55 });
    const exp = await c.get('/api/v1/users/me/export');
    expect(exp.body.indoorReadings).toHaveLength(1);
    expect((await c.del('/api/v1/users/me')).status).toBe(200);
    expect((db.prepare('SELECT COUNT(*) n FROM indoor_readings').get() as { n: number }).n).toBe(0);
  });
});

describe('households', () => {
  const profile = { householdSize: 4, hasChildren: true, commuteMode: 'car', commuteKm: 12 };

  it('invites a member with a one-time code and enforces admin-only changes', async () => {
    const { app } = testApp();
    const admin = client(app);
    await signUp(admin, 'parent@example.test');
    const created = await admin.post('/api/v1/households', { name: 'Sharma home', cityId: 'delhi', profile });
    expect(created.status).toBe(201);
    const { code } = (await admin.post('/api/v1/households/mine/invites')).body;
    expect(code).toHaveLength(8);

    const member = client(app);
    await signUp(member, 'teen@example.test');
    expect((await member.post('/api/v1/households/join', { code })).status).toBe(200);
    expect((await member.patch('/api/v1/households/mine', { profile })).status).toBe(403);

    const third = client(app);
    await signUp(third, 'other@example.test');
    expect((await third.post('/api/v1/households/join', { code })).status).toBe(404);
  });

  it('uses the saved household profile for personalised plans', async () => {
    const { app } = testApp();
    const c = client(app);
    await signUp(c, 'e@example.test');
    await c.post('/api/v1/households', { name: 'Home', cityId: 'delhi', profile: { ...profile, schoolRun: true } });
    const plan = await c.post('/api/v1/planner/daily', { cityId: 'delhi', lang: 'en' });
    expect(plan.body.items.some((i: { id: string }) => i.id === 'plan-school-run')).toBe(true);
  });
});

describe('environment and assistant', () => {
  it('returns the snapshot with provenance', async () => {
    const c = client(testApp().app);
    const res = await c.get('/api/v1/environment/current?city=delhi');
    expect(res.status).toBe(200);
    expect(res.body.aqi.methodology.name).toMatch(/CPCB/);
    expect(res.body.dataQuality.source).toBe('Test fixture');
  });

  it('returns 503 rather than fabricating data when the provider is down', async () => {
    const provider = new FixtureProvider(series(SMOG));
    provider.fail = true;
    const c = client(testApp({ provider }).app);
    expect((await c.get('/api/v1/environment/current?city=delhi')).status).toBe(503);
  });

  it('rejects unknown cities', async () => {
    expect((await client(testApp().app).get('/api/v1/environment/current?city=atlantis')).status).toBe(404);
  });

  it('answers questions and records agent metrics without storing the message', async () => {
    const { app, db } = testApp();
    const res = await client(app).post('/api/v1/assistant/chat', { message: 'Can my kids play outside?', cityId: 'delhi', profile: { hasChildren: true } });
    expect(res.status).toBe(200);
    expect(res.body.recommendations[0].id).toBe('outdoor-move-indoors');
    const run = db.prepare('SELECT * FROM ai_runs').get() as Record<string, unknown>;
    expect(run.intent).toBe('outdoor_activity');
    expect(JSON.stringify(run)).not.toContain('kids');
  });
});

describe('sensors, impact and notifications', () => {
  it('accepts readings only with a valid sensor token', async () => {
    const { app } = testApp();
    const c = client(app);
    await signUp(c, 'f@example.test');
    const { token } = (await c.post('/api/v1/indoor/sensors', { name: 'Bedroom monitor', room: 'Bedroom' })).body;
    expect(token).toMatch(/^aws_/);
    const device = client(app);
    expect((await device.post('/api/v1/indoor/sensor-readings', { pm25: 30 }, { authorization: 'Bearer wrong' })).status).toBe(401);
    expect((await device.post('/api/v1/indoor/sensor-readings', { pm25: 30, co2: 1500 }, { authorization: `Bearer ${token}` })).status).toBe(201);
    const g = await c.post('/api/v1/indoor/guidance', { cityId: 'delhi', lang: 'en' });
    expect(g.body.indoor.source).toBe('sensor');
    expect(g.body.recommendations.some((r: { id: string }) => r.id === 'indoor-co2')).toBe(true);
  });

  it('logs actions and totals impact', async () => {
    const c = client(testApp().app);
    await signUp(c, 'g@example.test');
    await c.post('/api/v1/impact/actions', { key: 'switch_trip', from: 'car', to: 'metro', km: 10, trips: 2 });
    await c.post('/api/v1/impact/actions', { key: 'save_electricity', kwh: 10 });
    const s = await c.get('/api/v1/impact/summary');
    expect(s.body.totals.actions).toBe(2);
    expect(s.body.totals.co2eKg).toBeCloseTo(2.2 + 7.16, 1);
  });

  it('alerts once per day when AQI crosses the user threshold', async () => {
    const c = client(testApp().app);
    await signUp(c, 'h@example.test');
    await c.post('/api/v1/households', { name: 'Home', cityId: 'delhi', profile: {} });
    const first = await c.get('/api/v1/notifications');
    const second = await c.get('/api/v1/notifications');
    expect(first.body.notifications).toHaveLength(1);
    expect(first.body.notifications[0].kind).toBe('aqi_alert');
    expect(second.body.notifications).toHaveLength(1);
  });

  it('reminds when a purifier filter is due', async () => {
    const c = client(testApp().app);
    await signUp(c, 'i@example.test');
    await c.put('/api/v1/indoor/filter', { installedOn: '2025-01-01', intervalDays: 90 });
    const n = await c.get('/api/v1/notifications');
    expect(n.body.notifications.some((x: { kind: string }) => x.kind === 'filter_due')).toBe(true);
  });
});

describe('community', () => {
  it('keeps reports unverified until a coordinator reviews them, and hides reporters', async () => {
    const { app } = testApp();
    const coord = client(app);
    await signUp(coord, 'coord@example.test');
    const { id } = (await coord.post('/api/v1/community/communities', { name: 'Green Park RWA', cityId: 'delhi', area: 'Green Park' })).body;

    const resident = client(app);
    await signUp(resident, 'resident@example.test', 'Private Name');
    expect((await resident.post(`/api/v1/community/communities/${id}/reports`, { category: 'open_burning', description: 'Leaves burning near the park gate', locationText: 'Park gate' })).status).toBe(403);
    await resident.post(`/api/v1/community/communities/${id}/join`);
    const rep = await resident.post(`/api/v1/community/communities/${id}/reports`, { category: 'open_burning', description: 'Leaves burning near the park gate', locationText: 'Park gate' });
    expect(rep.body.status).toBe('unverified');

    expect((await resident.patch(`/api/v1/community/reports/${rep.body.id}`, { status: 'verified' })).status).toBe(403);
    expect((await coord.patch(`/api/v1/community/reports/${rep.body.id}`, { status: 'verified' })).status).toBe(200);

    const dash = await client(app).get(`/api/v1/community/communities/${id}`);
    expect(dash.body.reports[0].status).toBe('verified');
    expect(JSON.stringify(dash.body)).not.toContain('Private Name');
    expect(JSON.stringify(dash.body)).not.toContain('resident@example.test');
  });
});

describe('admin portal', () => {
  it('is restricted to administrators', async () => {
    const { app } = testApp();
    const user = client(app);
    await signUp(user, 'plain@example.test');
    expect((await user.get('/api/v1/admin/overview')).status).toBe(403);
    expect((await client(app).get('/api/v1/admin/overview')).status).toBe(401);
  });

  it('lets an admin feature a directory city, change roles and read the audit log', async () => {
    const { app } = testApp({ adminEmail: 'boss@example.test', fetchImpl: geoFetch() });
    const admin = client(app);
    await signUp(admin, 'boss@example.test');
    const other = client(app);
    await signUp(other, 'helper@example.test');

    expect((await admin.post('/api/v1/admin/cities', { id: 'gn-1269515' })).status).toBe(201);
    expect((await admin.get('/api/v1/cities')).body.cities.some((c: { id: string }) => c.id === 'gn-1269515')).toBe(true);
    expect((await admin.patch('/api/v1/admin/cities/gn-1269515', { featured: false })).status).toBe(200);
    expect((await admin.get('/api/v1/cities')).body.cities.some((c: { id: string }) => c.id === 'gn-1269515')).toBe(false);

    const users = (await admin.get('/api/v1/admin/users')).body.users as Array<{ id: number; email: string }>;
    const helper = users.find((u) => u.email === 'helper@example.test')!;
    expect((await admin.patch(`/api/v1/admin/users/${helper.id}`, { role: 'coordinator' })).status).toBe(200);

    const audit = (await admin.get('/api/v1/admin/audit')).body.entries.map((e: { action: string }) => e.action);
    expect(audit).toEqual(expect.arrayContaining(['city.feature', 'city.unfeature', 'user.role']));
  });
});

describe('city directory API', () => {
  it('lists the four pilot cities as featured', async () => {
    const res = await client(testApp().app).get('/api/v1/cities');
    expect(res.body.cities.map((c: { id: string }) => c.id).sort()).toEqual(['bengaluru', 'delhi', 'lucknow', 'mumbai']);
    expect(res.body.cities[0].name_hi).toBeTruthy();
  });

  it('searches any Indian city and resolves it on first use', async () => {
    const { app, db } = testApp({ fetchImpl: geoFetch() });
    const c = client(app);
    const search = await c.get('/api/v1/cities/search?q=jai');
    expect(search.body.cities[0]).toMatchObject({ id: 'gn-1269515', name: 'Jaipur', name_hi: 'जयपुर', state_hi: 'राजस्थान' });
    // Unknown until used, then stored with provenance.
    expect(db.prepare("SELECT 1 FROM cities WHERE id = 'gn-1269515'").get()).toBeUndefined();
    const env = await c.get('/api/v1/environment/current?city=gn-1269515');
    expect(env.status).toBe(200);
    expect(env.body.city.name).toBe('Jaipur');
    const row = db.prepare("SELECT source, featured FROM cities WHERE id = 'gn-1269515'").get() as { source: string; featured: number };
    expect(row).toEqual({ source: 'open-meteo-geocoding', featured: 0 });
  });

  it('refuses ids that are not populated places in India', async () => {
    const c = client(testApp({ fetchImpl: geoFetch() }).app);
    expect((await c.get('/api/v1/environment/current?city=gn-1269750')).status).toBe(404); // the country
    expect((await c.get('/api/v1/environment/current?city=gn-1172451')).status).toBe(404); // Lahore, PK
    expect((await c.get('/api/v1/environment/current?city=gn-1')).status).toBe(404);
  });

  it('keeps disabled cities out of search and lookups', async () => {
    const { app, db } = testApp({ fetchImpl: geoFetch() });
    const c = client(app);
    await c.get('/api/v1/cities/gn-1269515');
    db.prepare("UPDATE cities SET enabled = 0 WHERE id = 'gn-1269515'").run();
    expect((await c.get('/api/v1/cities/gn-1269515')).status).toBe(404);
    expect((await c.get('/api/v1/cities/search?q=jaipur')).body.cities.some((x: { id: string }) => x.id === 'gn-1269515')).toBe(false);
  });

  it('still finds saved cities when the directory is offline', async () => {
    const res = await client(testApp().app).get('/api/v1/cities/search?q=luck');
    expect(res.body.directoryAvailable).toBe(false);
    expect(res.body.cities[0].id).toBe('lucknow');
  });
});
