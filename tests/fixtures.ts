import { createApp } from '../server/app.ts';
import { loadConfig } from '../server/config.ts';
import { openDatabase } from '../server/db.ts';
import type { LlmClient } from '../server/agents/llm.ts';
import type { City, EnvironmentProvider, RawSeries } from '../server/lib/environment.ts';
import type { Pollutant } from '../server/lib/aqi.ts';

export const DELHI: City = { id: 'delhi', name: 'Delhi NCR', name_hi: 'दिल्ली एनसीआर', state: 'Delhi', lat: 28.6, lon: 77.2, enabled: 1 };

/**
 * Synthetic hourly series for tests: 48 past hours + 24 forecast hours, constant values
 * unless overridden. Clearly test data, never shown to users.
 */
export function series(values: Partial<Record<Pollutant, number | null>>, opts: { now?: Date; hours?: number; pm25Curve?: (h: number) => number } = {}): RawSeries {
  const now = opts.now ?? new Date();
  const hours = opts.hours ?? 72;
  const nowIndex = 47;
  const start = new Date(now);
  start.setUTCMinutes(0, 0, 0);
  const time = Array.from({ length: hours }, (_, i) => new Date(start.getTime() + (i - nowIndex) * 3600_000).toISOString());
  const col = (p: Pollutant) =>
    Array.from({ length: hours }, (_, i) => {
      if (p === 'pm25' && opts.pm25Curve) return opts.pm25Curve(i);
      const v = values[p];
      return v === undefined ? null : v;
    });
  return {
    time,
    nowIndex,
    values: { pm25: col('pm25'), pm10: col('pm10'), no2: col('no2'), so2: col('so2'), o3: col('o3'), co: col('co') },
    weather: { temperatureC: 14, humidityPct: 70, windKmh: 4, precipitationMm: 0 },
    source: 'Test fixture',
    sourceUrl: 'https://example.test',
    sourceType: 'modelled',
    coverage: 'Test grid',
  };
}

/** Severe winter smog fixture: PM2.5 ~180 µg/m³ (CPCB "Very poor"). CO in µg/m³ as providers report it. */
export const SMOG = { pm25: 180, pm10: 260, no2: 90, so2: 20, o3: 40, co: 1800 };
export const CLEAN = { pm25: 20, pm10: 40, no2: 20, so2: 10, o3: 30, co: 500 };

export class FixtureProvider implements EnvironmentProvider {
  calls = 0;
  fail = false;
  data: RawSeries;
  constructor(data: RawSeries) {
    this.data = data;
  }
  async fetch(): Promise<RawSeries> {
    this.calls++;
    if (this.fail) throw new Error('provider down');
    return this.data;
  }
}

const noNetwork = (async () => {
  throw new Error('network disabled in tests');
}) as typeof fetch;

/** Fake Open-Meteo Geocoding API. Returns Hindi names when `language=hi`. */
export const GEO_PLACES = [
  { id: 1269515, name: 'Jaipur', hi: 'जयपुर', admin1: 'Rajasthan', admin1_hi: 'राजस्थान', latitude: 26.9196, longitude: 75.7878, feature_code: 'PPLA', country_code: 'IN', population: 3046163 },
  { id: 1269514, name: 'Jaipur', hi: 'Jaipur', admin1: 'Assam', admin1_hi: 'असम', latitude: 27.3, longitude: 95.4, feature_code: 'PPL', country_code: 'IN', population: 0 },
  { id: 1273294, name: 'Delhi', hi: 'दिल्ली', admin1: 'Delhi', admin1_hi: 'दिल्ली', latitude: 28.65, longitude: 77.23, feature_code: 'PPLA', country_code: 'IN', population: 10927986 },
  { id: 1269750, name: 'India', hi: 'भारत', admin1: '', admin1_hi: '', latitude: 22, longitude: 79, feature_code: 'PCLI', country_code: 'IN', population: 1e9 },
  { id: 1172451, name: 'Lahore', hi: 'लाहौर', admin1: 'Punjab', admin1_hi: 'पंजाब', latitude: 31.55, longitude: 74.34, feature_code: 'PPLA', country_code: 'PK', population: 6310888 },
];

export function geoFetch(log: string[] = []): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    log.push(url.pathname);
    const hi = url.searchParams.get('language') === 'hi';
    const shape = (p: (typeof GEO_PLACES)[number]) => ({ ...p, name: hi ? p.hi : p.name, admin1: hi ? p.admin1_hi : p.admin1 });
    if (url.pathname.endsWith('/search')) {
      const q = (url.searchParams.get('name') ?? '').toLowerCase();
      return new Response(JSON.stringify({ results: GEO_PLACES.filter((p) => p.name.toLowerCase().startsWith(q)).map(shape) }));
    }
    if (url.pathname.endsWith('/get')) {
      const p = GEO_PLACES.find((x) => String(x.id) === url.searchParams.get('id'));
      return p ? new Response(JSON.stringify(shape(p))) : new Response('{"error":true}', { status: 400 });
    }
    throw new Error(`unexpected request ${url}`);
  }) as typeof fetch;
}

export function testApp(opts: { provider?: EnvironmentProvider; llm?: LlmClient | null; adminEmail?: string; fetchImpl?: typeof fetch } = {}) {
  const config = {
    ...loadConfig({ NODE_ENV: 'test', AIRWISE_OFFLINE: opts.fetchImpl ? '0' : '1' }),
    adminEmail: opts.adminEmail ?? 'admin@example.test',
  };
  const db = openDatabase(':memory:');
  const provider = opts.provider ?? new FixtureProvider(series(SMOG));
  const { app, deps } = createApp({ db, config, provider, llm: opts.llm ?? null, fetchImpl: opts.fetchImpl ?? noNetwork });
  return { app, db, deps, provider };
}

/** Minimal cookie-aware client around `app.request`. */
export function client(app: ReturnType<typeof testApp>['app']) {
  let cookie = '';
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(`http://localhost${path}`, {
      method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0]!.includes('=;') || /Max-Age=0/i.test(set) ? '' : set.split(';')[0]!;
    const json = await res.json().catch(() => null);
    return { status: res.status, body: json as any, headers: res.headers };
  };
  return {
    get: (p: string) => call('GET', p),
    post: (p: string, b?: unknown, h?: Record<string, string>) => call('POST', p, b ?? {}, h),
    patch: (p: string, b: unknown) => call('PATCH', p, b),
    put: (p: string, b: unknown) => call('PUT', p, b),
    del: (p: string) => call('DELETE', p),
    raw: call,
  };
}

export async function signUp(c: ReturnType<typeof client>, email: string, name = 'Test User') {
  const res = await c.post('/api/v1/auth/register', { email, name, password: 'correct horse battery' });
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
  return res;
}
