/**
 * Air quality and weather for a city: fetches Open-Meteo data, computes the CPCB AQI, marks
 * freshness and confidence, and caches snapshots per city for 15 minutes (merging duplicate requests).
 */
import { computeAqi, categoryFor, subIndex, windowMean, METHODOLOGY, type AqiCategory, type AqiResult, type Pollutant } from './aqi.ts';

export interface City {
  id: string;
  name: string;
  name_hi: string;
  state: string;
  lat: number;
  lon: number;
  enabled: number;
}

export interface PollutantReading {
  key: Pollutant;
  /** Latest hourly value, in `unit`. */
  latest: number | null;
  /** CPCB averaging-period value used for the AQI (24h or 8h). */
  averaged: number | null;
  averaging: '24h' | '8h';
  unit: 'µg/m³' | 'mg/m³';
  subIndex: number | null;
}

export interface HourPoint {
  time: string;
  /** Hourly PM2.5 concentration (µg/m³). */
  pm25: number | null;
  /** PM2.5 sub-index of this single hour. Used to compare hours; not the official 24-hour AQI. */
  hourlyIndex: number | null;
  hourlyCategory: AqiCategory | null;
  /** Official CPCB AQI using the rolling averages that end at this hour. */
  aqi: number | null;
  category: AqiCategory | null;
  kind: 'past' | 'forecast';
}

export interface Weather {
  temperatureC: number | null;
  humidityPct: number | null;
  windKmh: number | null;
  precipitationMm: number | null;
}

export type Freshness = 'current' | 'stale' | 'unavailable';

export interface DataQuality {
  source: string;
  sourceUrl: string;
  sourceType: 'modelled' | 'measured';
  freshness: Freshness;
  coverage: string;
  confidence: 'high' | 'medium' | 'low';
  limitations: string[];
}

export interface EnvironmentSnapshot {
  city: Pick<City, 'id' | 'name' | 'name_hi' | 'state' | 'lat' | 'lon'>;
  observedAt: string | null;
  fetchedAt: string;
  aqi: AqiResult & { methodology: typeof METHODOLOGY };
  pollutants: PollutantReading[];
  weather: Weather | null;
  hourly: HourPoint[];
  dataQuality: DataQuality;
}

/** Raw hourly series from a provider. Arrays are aligned with `time`; missing values are null. */
export interface RawSeries {
  time: string[];
  /** Index of the hour that represents "now" in `time`. */
  nowIndex: number;
  values: Record<Pollutant, Array<number | null>>;
  weather: Weather | null;
  source: string;
  sourceUrl: string;
  sourceType: 'modelled' | 'measured';
  coverage: string;
}

export interface EnvironmentProvider {
  fetch(city: City): Promise<RawSeries>;
}

const AVERAGING: Record<Pollutant, { hours: number; minCount: number; window: '24h' | '8h' }> = {
  pm25: { hours: 24, minCount: 16, window: '24h' },
  pm10: { hours: 24, minCount: 16, window: '24h' },
  no2: { hours: 24, minCount: 16, window: '24h' },
  so2: { hours: 24, minCount: 16, window: '24h' },
  o3: { hours: 8, minCount: 6, window: '8h' },
  co: { hours: 8, minCount: 6, window: '8h' },
};

const POLLUTANTS = Object.keys(AVERAGING) as Pollutant[];
const STALE_AFTER_MS = 3 * 60 * 60 * 1000;

function averagedAt(series: RawSeries, pollutant: Pollutant, index: number): number | null {
  const { hours, minCount } = AVERAGING[pollutant];
  const start = Math.max(0, index - hours + 1);
  const mean = windowMean(series.values[pollutant].slice(start, index + 1), minCount);
  if (mean === null) return null;
  // Providers report CO in µg/m³; CPCB breakpoints are in mg/m³.
  return pollutant === 'co' ? mean / 1000 : mean;
}

function round(value: number | null, digits = 1): number | null {
  if (value === null) return null;
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

/** Pure transformation from provider series to the snapshot the app uses. */
export function buildSnapshot(city: City, series: RawSeries, now: Date = new Date()): EnvironmentSnapshot {
  const i = series.nowIndex;
  const averaged: Partial<Record<Pollutant, number | null>> = {};
  for (const p of POLLUTANTS) averaged[p] = averagedAt(series, p, i);
  const aqi = computeAqi(averaged);

  const pollutants: PollutantReading[] = POLLUTANTS.map((p) => {
    const latest = series.values[p][i] ?? null;
    return {
      key: p,
      latest: round(p === 'co' && latest !== null ? latest / 1000 : latest, p === 'co' ? 2 : 1),
      averaged: round(averaged[p] ?? null, p === 'co' ? 2 : 1),
      averaging: AVERAGING[p].window,
      unit: p === 'co' ? 'mg/m³' : 'µg/m³',
      subIndex: aqi.subIndices[p] ?? null,
    };
  });

  const hourly: HourPoint[] = [];
  for (let h = Math.max(0, i - 23); h <= Math.min(series.time.length - 1, i + 24); h++) {
    const concentrations: Partial<Record<Pollutant, number | null>> = {};
    for (const p of POLLUTANTS) concentrations[p] = averagedAt(series, p, h);
    const result = computeAqi(concentrations);
    const pm25 = series.values.pm25[h] ?? null;
    const hourlyIndex = pm25 === null ? null : subIndex('pm25', pm25);
    hourly.push({
      time: series.time[h]!,
      pm25: round(pm25),
      hourlyIndex,
      hourlyCategory: hourlyIndex === null ? null : categoryFor(hourlyIndex),
      aqi: result.aqi,
      category: result.aqi === null ? null : categoryFor(result.aqi),
      kind: h <= i ? 'past' : 'forecast',
    });
  }

  const observedAt = series.time[i] ?? null;
  const ageMs = observedAt ? now.getTime() - new Date(observedAt).getTime() : Infinity;
  const freshness: Freshness = observedAt === null ? 'unavailable' : ageMs > STALE_AFTER_MS ? 'stale' : 'current';
  const missing = pollutants.filter((p) => p.averaged === null).map((p) => p.key);

  const limitations = [
    series.sourceType === 'modelled'
      ? 'These are model estimates for a grid area, not readings from a monitoring station.'
      : 'Readings come from the nearest monitoring station and may differ on your street.',
    'Street-level pollution near traffic, construction or burning can be much higher.',
  ];
  if (missing.length) limitations.push(`Not available: ${missing.join(', ')}. Missing values are not counted as zero.`);
  if (freshness === 'stale') limitations.push('This data is more than 3 hours old. Conditions may have changed.');

  const confidence: DataQuality['confidence'] =
    freshness !== 'current' || aqi.aqi === null ? 'low' : series.sourceType === 'measured' ? 'high' : 'medium';

  return {
    city: { id: city.id, name: city.name, name_hi: city.name_hi, state: city.state, lat: city.lat, lon: city.lon },
    observedAt,
    fetchedAt: now.toISOString(),
    aqi: { ...aqi, methodology: METHODOLOGY },
    pollutants,
    weather: series.weather,
    hourly,
    dataQuality: {
      source: series.source,
      sourceUrl: series.sourceUrl,
      sourceType: series.sourceType,
      freshness,
      coverage: series.coverage,
      confidence,
      limitations,
    },
  };
}

/** Open-Meteo air quality (CAMS models) and weather. Free for non-commercial use. */
export class OpenMeteoProvider implements EnvironmentProvider {
  private readonly fetchImpl: typeof fetch;
  constructor(fetchImpl: typeof fetch = fetch) {
    this.fetchImpl = fetchImpl;
  }

  async fetch(city: City): Promise<RawSeries> {
    const coords = `latitude=${city.lat}&longitude=${city.lon}`;
    const aqUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?${coords}` +
      '&hourly=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone' +
      '&past_days=2&forecast_days=2&timezone=GMT';
    const wxUrl =
      `https://api.open-meteo.com/v1/forecast?${coords}` +
      '&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&timezone=GMT';

    const [aqRes, wxRes] = await Promise.all([
      this.fetchImpl(aqUrl, { signal: AbortSignal.timeout(8000) }),
      this.fetchImpl(wxUrl, { signal: AbortSignal.timeout(8000) }).catch(() => null),
    ]);
    if (!aqRes.ok) throw new Error(`Air quality provider responded ${aqRes.status}`);
    const aq = (await aqRes.json()) as { hourly?: Record<string, Array<number | null>> & { time: string[] } };
    if (!aq.hourly || !Array.isArray(aq.hourly.time)) throw new Error('Air quality provider returned no hourly data');

    const time = aq.hourly.time.map((t) => `${t}:00Z`);
    const nowMs = Date.now();
    let nowIndex = 0;
    for (let k = 0; k < time.length; k++) if (new Date(time[k]!).getTime() <= nowMs) nowIndex = k;

    const col = (name: string) => sanitize(aq.hourly?.[name], time.length);

    let weather: Weather | null = null;
    if (wxRes?.ok) {
      const wx = (await wxRes.json()) as { current?: Record<string, number> };
      const c = wx.current ?? {};
      weather = {
        temperatureC: num(c.temperature_2m),
        humidityPct: num(c.relative_humidity_2m),
        windKmh: num(c.wind_speed_10m),
        precipitationMm: num(c.precipitation),
      };
    }

    return {
      time,
      nowIndex,
      values: {
        pm25: col('pm2_5'),
        pm10: col('pm10'),
        no2: col('nitrogen_dioxide'),
        so2: col('sulphur_dioxide'),
        o3: col('ozone'),
        co: col('carbon_monoxide'),
      },
      weather,
      source: 'Open-Meteo Air Quality API (Copernicus CAMS models)',
      sourceUrl: 'https://open-meteo.com/en/docs/air-quality-api',
      sourceType: 'modelled',
      coverage: 'City-wide model grid (about 40 km cells)',
    };
  }
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Keep only plausible, non-negative numbers; everything else becomes null (missing). */
function sanitize(values: unknown, length: number): Array<number | null> {
  const arr = Array.isArray(values) ? values : [];
  return Array.from({ length }, (_, k) => {
    const v = num(arr[k]);
    return v !== null && v >= 0 && v < 100_000 ? v : null;
  });
}

/** Caches snapshots per city and falls back to the last good one, clearly marked stale. */
export class EnvironmentService {
  private readonly cache = new Map<string, { snapshot: EnvironmentSnapshot; series: RawSeries; expires: number }>();
  private readonly inflight = new Map<string, Promise<EnvironmentSnapshot>>();
  private readonly provider: EnvironmentProvider;
  private readonly ttlMs: number;

  constructor(provider: EnvironmentProvider, ttlMs = 15 * 60 * 1000) {
    this.provider = provider;
    this.ttlMs = ttlMs;
  }

  async get(city: City): Promise<EnvironmentSnapshot> {
    const hit = this.cache.get(city.id);
    if (hit && hit.expires > Date.now()) return hit.snapshot;
    const pending = this.inflight.get(city.id);
    if (pending) return pending;

    const work = (async () => {
      try {
        const series = await this.provider.fetch(city);
        const snapshot = buildSnapshot(city, series);
        this.cache.set(city.id, { snapshot, series, expires: Date.now() + this.ttlMs });
        return snapshot;
      } catch (error) {
        if (hit) {
          // Rebuild from the old series so freshness is recalculated against the current time.
          const stale = buildSnapshot(city, hit.series);
          stale.dataQuality.limitations.push('The data provider is not responding. Showing the last data we received.');
          return stale;
        }
        throw error;
      } finally {
        this.inflight.delete(city.id);
      }
    })();
    this.inflight.set(city.id, work);
    return work;
  }
}
