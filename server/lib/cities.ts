/**
 * City directory backed by the Open-Meteo Geocoding API (GeoNames data, free, no key).
 * https://open-meteo.com/en/docs/geocoding-api
 *
 * - `search` finds populated places in India by name, with English and Hindi names.
 * - `resolve` turns a city id into a stored city the first time someone picks it.
 *
 * City ids for directory cities are `gn-<GeoNames id>`. The four pilot cities keep their
 * short seed ids. Known cities in the database are always searched first, so search
 * still works offline or when the API is down.
 */
import type { Db } from '../db.ts';
import type { City } from './environment.ts';

export interface CitySummary {
  id: string;
  name: string;
  name_hi: string;
  state: string;
  state_hi: string;
  population: number | null;
  lat: number;
  lon: number;
  featured: boolean;
}

interface GeoResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  feature_code?: string;
  country_code?: string;
  population?: number;
  admin1?: string;
}

const BASE = 'https://geocoding-api.open-meteo.com/v1';
const ID_PATTERN = /^gn-(\d{1,10})$/;
const SEARCH_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_POPULATION = 10_000;
/** GeoNames codes for capitals and administrative seats. */
const SEAT_CODES = new Set(['PPLC', 'PPLA', 'PPLA2', 'PPLA3']);

/** India's bounding box, as a sanity check on coordinates from the API. */
const inIndia = (lat: number, lon: number) => lat >= 6 && lat <= 37.5 && lon >= 68 && lon <= 98;

/** Keeps printable text only; the UI renders it as text, this just keeps stored names tidy. */
const clean = (s: unknown, max = 80): string =>
  typeof s === 'string' ? [...s].filter((ch) => ch.charCodeAt(0) >= 32 && ch !== '<' && ch !== '>').join('').trim().slice(0, max) : '';

function isUsable(r: GeoResult): boolean {
  return (
    r.country_code === 'IN' &&
    typeof r.feature_code === 'string' &&
    r.feature_code.startsWith('PPL') &&
    Number.isFinite(r.latitude) &&
    Number.isFinite(r.longitude) &&
    inIndia(r.latitude, r.longitude)
  );
}

export class CityDirectory {
  private readonly db: Db;
  private readonly fetchImpl: typeof fetch;
  private readonly allowNetwork: boolean;
  private readonly cache = new Map<string, { at: number; results: CitySummary[] }>();

  constructor(db: Db, fetchImpl: typeof fetch, allowNetwork: boolean) {
    this.db = db;
    this.fetchImpl = fetchImpl;
    this.allowNetwork = allowNetwork;
  }

  featured(): CitySummary[] {
    const rows = this.db.prepare('SELECT * FROM cities WHERE enabled = 1 AND featured = 1 ORDER BY population DESC, name').all() as unknown as CityRow[];
    return rows.map(toSummary);
  }

  /** Searches stored cities first, then the directory. Never throws for API failures. */
  async search(query: string, limit = 8): Promise<{ results: CitySummary[]; directoryAvailable: boolean }> {
    const q = query.trim().slice(0, 60);
    if (q.length < 2) return { results: this.featured(), directoryAvailable: true };

    const like = `%${q.replace(/[%_]/g, '')}%`;
    const local = (this.db
      .prepare('SELECT * FROM cities WHERE enabled = 1 AND (name LIKE ? OR name_hi LIKE ?) ORDER BY featured DESC, population DESC LIMIT ?')
      .all(like, like, limit) as unknown as CityRow[]).map(toSummary);

    let remote: CitySummary[] = [];
    let directoryAvailable = true;
    if (this.allowNetwork) {
      try {
        remote = await this.searchRemote(q);
      } catch (error) {
        directoryAvailable = false;
        console.warn(`City directory unavailable: ${(error as Error).message}`);
      }
    } else {
      directoryAvailable = false;
    }

    // Remote results for cities we already store (e.g. pilot cities) are shown as the stored entry.
    const disabled = new Set((this.db.prepare('SELECT id FROM cities WHERE enabled = 0').all() as Array<{ id: string }>).map((r) => r.id));
    const seen = new Set(local.map((c) => c.id));
    const nearKnown = (c: CitySummary) => local.some((k) => Math.abs(k.lat - c.lat) < 0.15 && Math.abs(k.lon - c.lon) < 0.15);
    const merged = [...local, ...remote.filter((c) => !seen.has(c.id) && !disabled.has(c.id) && !nearKnown(c))];
    return { results: merged.slice(0, limit), directoryAvailable };
  }

  private async searchRemote(q: string): Promise<CitySummary[]> {
    const key = q.toLowerCase();
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < SEARCH_TTL_MS) return hit.results;

    const url = (lang: string) => `${BASE}/search?name=${encodeURIComponent(q)}&count=20&countryCode=IN&language=${lang}&format=json`;
    const [en, hi] = await Promise.all([this.getJson<{ results?: GeoResult[] }>(url('en')), this.getJson<{ results?: GeoResult[] }>(url('hi')).catch(() => ({ results: [] }))]);
    const hindi = new Map((hi.results ?? []).map((r) => [r.id, r]));
    const usable = (en.results ?? []).filter(isUsable);
    // Prefer towns and administrative seats; small villages share names with big cities and
    // add little, since air data covers ~40 km cells. Fall back to all matches if none qualify.
    const significant = usable.filter((r) => (r.population ?? 0) >= MIN_POPULATION || SEAT_CODES.has(r.feature_code ?? ''));
    const results = (significant.length ? significant : usable)
      .sort((a, b) => (b.population ?? 0) - (a.population ?? 0))
      .map((r) => fromGeo(r, hindi.get(r.id)));

    if (this.cache.size > 500) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, { at: Date.now(), results });
    return results;
  }

  /**
   * Returns an enabled city by id. Directory cities are fetched and stored on first use.
   * Returns null for unknown, invalid or disabled ids.
   */
  async resolve(id: string | undefined): Promise<City | null> {
    if (!id) return null;
    const row = this.db.prepare('SELECT * FROM cities WHERE id = ?').get(id) as CityRow | undefined;
    if (row) return row.enabled ? row : null;

    const match = ID_PATTERN.exec(id);
    if (!match || !this.allowNetwork) return null;

    const geoId = match[1];
    const [en, hi] = await Promise.all([
      this.getJson<GeoResult>(`${BASE}/get?id=${geoId}&language=en`),
      this.getJson<GeoResult>(`${BASE}/get?id=${geoId}&language=hi`).catch(() => undefined),
    ]).catch(() => [undefined, undefined] as const);
    if (!en || !isUsable(en)) return null;

    const s = fromGeo(en, hi);
    this.db
      .prepare('INSERT OR IGNORE INTO cities (id, name, name_hi, state, state_hi, lat, lon, population, featured, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)')
      .run(s.id, s.name, s.name_hi, s.state, s.state_hi, s.lat, s.lon, s.population, 'open-meteo-geocoding');
    return (this.db.prepare('SELECT * FROM cities WHERE id = ? AND enabled = 1').get(s.id) as CityRow | undefined) ?? null;
  }

  private async getJson<T>(url: string): Promise<T> {
    const res = await this.fetchImpl(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(`Geocoding API responded ${res.status}`);
    return (await res.json()) as T;
  }
}

export interface CityRow extends City {
  state_hi: string | null;
  population: number | null;
  featured: number;
  source: string;
}

function toSummary(r: CityRow): CitySummary {
  return {
    id: r.id,
    name: r.name,
    name_hi: r.name_hi,
    state: r.state,
    state_hi: r.state_hi ?? r.state,
    population: r.population,
    lat: r.lat,
    lon: r.lon,
    featured: r.featured === 1,
  };
}

function fromGeo(en: GeoResult, hi: GeoResult | undefined): CitySummary {
  const name = clean(en.name);
  const state = clean(en.admin1);
  return {
    id: `gn-${en.id}`,
    name,
    name_hi: clean(hi?.name) || name,
    state,
    state_hi: clean(hi?.admin1) || state,
    population: typeof en.population === 'number' && en.population > 0 ? en.population : null,
    lat: Math.round(en.latitude * 1e4) / 1e4,
    lon: Math.round(en.longitude * 1e4) / 1e4,
    featured: false,
  };
}
