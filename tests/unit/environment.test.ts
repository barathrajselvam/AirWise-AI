import { describe, expect, it } from 'vitest';
import { buildSnapshot, EnvironmentService, OpenMeteoProvider } from '../../server/lib/environment.ts';
import { CLEAN, DELHI, FixtureProvider, series, SMOG } from '../fixtures.ts';

describe('buildSnapshot', () => {
  it('computes CPCB AQI from 24h/8h averages and converts CO to mg/m³', () => {
    const snap = buildSnapshot(DELHI, series(SMOG));
    // PM2.5 180 in band 121–250 → 301–400: 301 + (99 / 129) × 59 = 346.3
    expect(snap.aqi.aqi).toBe(346);
    expect(snap.aqi.dominant).toBe('pm25');
    const co = snap.pollutants.find((p) => p.key === 'co')!;
    expect(co.unit).toBe('mg/m³');
    expect(co.averaged).toBe(1.8);
  });

  it('marks missing pollutants as unavailable and lists them as a limitation', () => {
    const snap = buildSnapshot(DELHI, series({ pm25: 50, pm10: 80, o3: 30 }));
    const no2 = snap.pollutants.find((p) => p.key === 'no2')!;
    expect(no2.averaged).toBeNull();
    expect(no2.subIndex).toBeNull();
    expect(snap.dataQuality.limitations.join(' ')).toMatch(/Not available: no2, so2, co/);
  });

  it('flags stale data and lowers confidence', () => {
    const old = new Date(Date.now() - 6 * 3600_000);
    const snap = buildSnapshot(DELHI, series(CLEAN, { now: old }));
    expect(snap.dataQuality.freshness).toBe('stale');
    expect(snap.dataQuality.confidence).toBe('low');
  });

  it('labels model data as estimates with medium confidence when current', () => {
    const snap = buildSnapshot(DELHI, series(CLEAN));
    expect(snap.dataQuality.freshness).toBe('current');
    expect(snap.dataQuality.confidence).toBe('medium');
    expect(snap.dataQuality.limitations[0]).toMatch(/model estimates/);
  });

  it('separates past hours from forecast hours', () => {
    const snap = buildSnapshot(DELHI, series(SMOG));
    expect(snap.hourly.filter((h) => h.kind === 'past')).toHaveLength(24);
    expect(snap.hourly.filter((h) => h.kind === 'forecast')).toHaveLength(24);
  });
});

describe('EnvironmentService', () => {
  it('caches per city', async () => {
    const provider = new FixtureProvider(series(SMOG));
    const svc = new EnvironmentService(provider);
    await svc.get(DELHI);
    await svc.get(DELHI);
    expect(provider.calls).toBe(1);
  });

  it('serves the last good data, marked, when the provider fails', async () => {
    const provider = new FixtureProvider(series(SMOG));
    const svc = new EnvironmentService(provider, 0);
    await svc.get(DELHI);
    provider.fail = true;
    const snap = await svc.get(DELHI);
    expect(snap.dataQuality.limitations.join(' ')).toMatch(/not responding/);
  });

  it('throws when the provider fails and nothing is cached', async () => {
    const provider = new FixtureProvider(series(SMOG));
    provider.fail = true;
    await expect(new EnvironmentService(provider).get(DELHI)).rejects.toThrow('provider down');
  });
});

describe('OpenMeteoProvider', () => {
  it('parses provider JSON and drops invalid values instead of zero-filling', async () => {
    const now = new Date();
    now.setUTCMinutes(0, 0, 0);
    const time = Array.from({ length: 3 }, (_, i) => new Date(now.getTime() + (i - 1) * 3600_000).toISOString().slice(0, 16));
    const fake = (async (url: string) => {
      if (url.includes('air-quality')) {
        return new Response(JSON.stringify({ hourly: { time, pm2_5: [100, -5, 'x'], pm10: [1, 2, 3], carbon_monoxide: [1, 2, 3], nitrogen_dioxide: [1, 2, 3], sulphur_dioxide: [1, 2, 3], ozone: [null, 2, 3] } }));
      }
      return new Response(JSON.stringify({ current: { temperature_2m: 12, relative_humidity_2m: 80, wind_speed_10m: 3, precipitation: 0 } }));
    }) as typeof fetch;
    const raw = await new OpenMeteoProvider(fake).fetch(DELHI);
    expect(raw.values.pm25).toEqual([100, null, null]);
    expect(raw.values.o3[0]).toBeNull();
    expect(raw.nowIndex).toBe(1);
    expect(raw.weather?.temperatureC).toBe(12);
  });
});
