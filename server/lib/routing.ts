/**
 * Live routing using OpenStreetMap services:
 * - Nominatim for geocoding (one request per second, identified client, India only).
 * - FOSSGIS OSRM servers for car, bike and foot routes.
 * Neither provides live traffic, and the comparison says so.
 */
import { EFFORT_FACTOR, EXPOSURE_FACTOR } from '../agents/specialists.ts';
import { calculateImpact, MODE_FACTORS, type TravelMode } from './impact.ts';

const USER_AGENT = 'AirWise-AI/1.0 (clean-air assistant; non-commercial)';

export interface Place {
  name: string;
  lat: number;
  lon: number;
}

export interface ModeOption {
  mode: TravelMode;
  distanceKm: number;
  durationMin: number;
  co2eKg: number;
  costInr: number;
  /** Relative PM2.5 dose = minutes × outdoor PM2.5 × in-mode exposure × breathing effort. */
  exposureIndex: number | null;
  source: 'osrm' | 'estimate';
  recommendedForToday: boolean;
  note: string;
}

export interface RouteComparison {
  from: Place;
  to: Place;
  options: ModeOption[];
  methodology: string[];
  limitations: string[];
}

type FetchLike = typeof fetch;

let lastNominatim = 0;

/** Finds a place in India with Nominatim, spacing requests at least 1.1 s apart as its usage policy requires. */
export async function geocode(query: string, fetchImpl: FetchLike = fetch): Promise<Place | null> {
  const wait = lastNominatim + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatim = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&q=${encodeURIComponent(query)}`;
  const res = await fetchImpl(url, { headers: { 'user-agent': USER_AGENT, 'accept-language': 'en' }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Geocoder responded ${res.status}`);
  const [hit] = (await res.json()) as Array<{ display_name: string; lat: string; lon: string }>;
  if (!hit) return null;
  return { name: hit.display_name.split(',').slice(0, 3).join(','), lat: Number(hit.lat), lon: Number(hit.lon) };
}

const OSRM_PROFILE: Partial<Record<TravelMode, string>> = { car: 'routed-car', cycle: 'routed-bike', walk: 'routed-foot' };

async function osrm(profile: string, from: Place, to: Place, fetchImpl: FetchLike): Promise<{ km: number; min: number } | null> {
  const url = `https://routing.openstreetmap.de/${profile}/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false`;
  try {
    const res = await fetchImpl(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { routes?: Array<{ distance: number; duration: number }> };
    const r = data.routes?.[0];
    return r ? { km: r.distance / 1000, min: r.duration / 60 } : null;
  } catch {
    return null;
  }
}

/** Average door-to-door speeds (km/h) for modes without a public router. */
const ESTIMATED_SPEED: Partial<Record<TravelMode, number>> = { two_wheeler: 25, auto: 20, bus: 15, metro: 30 };

const NOTES: Record<TravelMode, string> = {
  car: 'Fastest door to door, highest emissions per person.',
  two_wheeler: 'Cheap, but you breathe traffic exhaust directly.',
  auto: 'No parking needed, but open to roadside smoke.',
  bus: 'Low emissions per person. Waiting at busy stops adds exposure.',
  metro: 'Lowest exposure while riding. Includes walking to the station.',
  walk: 'No emissions. Breathing is heavier, so dose rises in smog.',
  cycle: 'No emissions and fast for short trips. Heavy breathing in smog.',
};

/** Builds the per-mode comparison (time, CO₂e, cost, exposure) from routed or estimated distances. */
export function compareModes(
  from: Place,
  to: Place,
  routes: Partial<Record<TravelMode, { km: number; min: number } | null>>,
  outdoorPm25: number | null,
  severe: boolean,
  usualMode: TravelMode = 'car',
): RouteComparison {
  const baseKm = routes.car?.km ?? haversineKm(from, to) * 1.3;
  const modes: TravelMode[] = ['car', 'two_wheeler', 'auto', 'bus', 'metro', 'cycle', 'walk'];
  const options: ModeOption[] = [];

  for (const mode of modes) {
    const routed = routes[mode];
    const km = routed?.km ?? baseKm;
    if ((mode === 'walk' && km > 5) || (mode === 'cycle' && km > 15)) continue;
    const min = routed?.min ?? (km / (ESTIMATED_SPEED[mode] ?? 20)) * 60 + (mode === 'bus' || mode === 'metro' ? 10 : 0);
    const f = MODE_FACTORS[mode];
    const exposureIndex = outdoorPm25 === null ? null : Math.round((min * outdoorPm25 * EXPOSURE_FACTOR[mode] * EFFORT_FACTOR[mode]) / 10);
    options.push({
      mode,
      distanceKm: Math.round(km * 10) / 10,
      durationMin: Math.round(min),
      co2eKg: Math.round(f.co2ePerKm * km * 100) / 100,
      costInr: Math.round(f.costPerKm * km),
      exposureIndex,
      source: routed ? 'osrm' : 'estimate',
      recommendedForToday: false,
      note: NOTES[mode],
    });
  }

  // Recommend the lowest-emission option that is not an active mode during severe smog.
  const eligible = options.filter((o) => !(severe && (o.mode === 'walk' || o.mode === 'cycle')) && o.mode !== usualMode);
  const pick = [...eligible].sort((a, b) => a.co2eKg + (a.exposureIndex ?? 0) / 1000 - (b.co2eKg + (b.exposureIndex ?? 0) / 1000))[0];
  if (pick) pick.recommendedForToday = true;

  const usual = options.find((o) => o.mode === usualMode);
  const savings = usual && pick ? calculateImpact({ key: 'switch_trip', from: usualMode, to: pick.mode, km: usual.distanceKm, trips: 1 }) : null;

  return {
    from,
    to,
    options,
    methodology: [
      'Car, cycle and walking routes come from OpenStreetMap routing (FOSSGIS OSRM). Other modes are estimated from the car distance and typical city speeds.',
      'Exposure index = minutes × outdoor PM2.5 × share of outdoor air in that mode × breathing effort, divided by 10. Use it to compare options, not as a dose.',
      'CO₂e uses the factors listed on the Impact screen.',
      ...(savings ? [`Switching from ${usualMode} to ${pick!.mode} avoids about ${savings.co2eKg} kg CO₂e on this trip.`] : []),
    ],
    limitations: [
      'No live traffic data is used. Real journey times may be longer at peak hours.',
      'Bus and metro times are estimates and do not use timetables.',
      ...(severe ? ['Walking and cycling are not recommended today because pollution is high.'] : []),
    ],
  };
}

/** Geocodes both places, routes each mode with OSRM where available, and compares the options. */
export async function routeComparison(
  fromQuery: string,
  toQuery: string,
  outdoorPm25: number | null,
  severe: boolean,
  usualMode: TravelMode,
  fetchImpl: FetchLike = fetch,
): Promise<RouteComparison | { error: string }> {
  const from = await geocode(fromQuery, fetchImpl);
  const to = await geocode(toQuery, fetchImpl);
  if (!from) return { error: `We could not find "${fromQuery}". Try adding the area or city name.` };
  if (!to) return { error: `We could not find "${toQuery}". Try adding the area or city name.` };
  const entries = await Promise.all(
    (Object.entries(OSRM_PROFILE) as Array<[TravelMode, string]>).map(async ([mode, profile]) => [mode, await osrm(profile, from, to, fetchImpl)] as const),
  );
  return compareModes(from, to, Object.fromEntries(entries), outdoorPm25, severe, usualMode);
}

/** Straight-line distance between two points in km, used when no route is available. */
export function haversineKm(a: Place, b: Place): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
