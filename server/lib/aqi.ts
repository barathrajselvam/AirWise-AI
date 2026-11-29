/**
 * Indian National AQI, following the CPCB methodology (2014).
 *
 * - Sub-index for each pollutant by linear interpolation between breakpoints.
 * - PM10, PM2.5, NO2 and SO2 use 24-hour averages; O3 and CO use 8-hour averages.
 * - Overall AQI is the maximum sub-index, valid only when at least three pollutants
 *   are available and one of them is PM2.5 or PM10.
 * - CPCB leaves the "Severe" band open-ended. We close it at the upper bounds below and
 *   cap the AQI at 500; this assumption is recorded in METHODOLOGY.
 */

export type Pollutant = 'pm25' | 'pm10' | 'no2' | 'so2' | 'o3' | 'co';

export type AqiCategory = 'good' | 'satisfactory' | 'moderate' | 'poor' | 'very_poor' | 'severe';

export const METHODOLOGY = {
  name: 'CPCB National Air Quality Index',
  version: 'cpcb-2014/airwise-1',
  severeBandUpperBounds: 'PM2.5 380, PM10 600, NO2 800, SO2 2400, O3 1000, CO 50 (mg/m³)',
} as const;

const INDEX_BANDS = [
  [0, 50],
  [51, 100],
  [101, 200],
  [201, 300],
  [301, 400],
  [401, 500],
] as const;

/** Concentration breakpoints [low, high] per band. CO in mg/m³, others in µg/m³. */
const BREAKPOINTS: Record<Pollutant, ReadonlyArray<readonly [number, number]>> = {
  pm10: [[0, 50], [51, 100], [101, 250], [251, 350], [351, 430], [431, 600]],
  pm25: [[0, 30], [31, 60], [61, 90], [91, 120], [121, 250], [251, 380]],
  no2: [[0, 40], [41, 80], [81, 180], [181, 280], [281, 400], [401, 800]],
  so2: [[0, 40], [41, 80], [81, 380], [381, 800], [801, 1600], [1601, 2400]],
  o3: [[0, 50], [51, 100], [101, 168], [169, 208], [209, 748], [749, 1000]],
  co: [[0, 1], [1.1, 2], [2.1, 10], [10.1, 17], [17.1, 34], [34.1, 50]],
};

export const CATEGORIES: ReadonlyArray<{ key: AqiCategory; min: number; max: number }> = [
  { key: 'good', min: 0, max: 50 },
  { key: 'satisfactory', min: 51, max: 100 },
  { key: 'moderate', min: 101, max: 200 },
  { key: 'poor', min: 201, max: 300 },
  { key: 'very_poor', min: 301, max: 400 },
  { key: 'severe', min: 401, max: 500 },
];

/** CPCB sub-index for one pollutant: linear interpolation within its breakpoint band. */
export function subIndex(pollutant: Pollutant, concentration: number): number {
  if (!Number.isFinite(concentration) || concentration < 0) {
    throw new RangeError(`Invalid concentration for ${pollutant}: ${concentration}`);
  }
  const bands = BREAKPOINTS[pollutant];
  for (let i = 0; i < bands.length; i++) {
    const [cLow, cHigh] = bands[i]!;
    const next = bands[i + 1];
    // Values between one band's high and the next band's low (e.g. 30.5) belong to the lower band.
    const effectiveHigh = next ? next[0] : cHigh;
    if (concentration <= effectiveHigh || !next) {
      const [iLow, iHigh] = INDEX_BANDS[i]!;
      const clamped = Math.min(concentration, cHigh);
      const span = cHigh - cLow;
      const value = span === 0 ? iLow : ((iHigh - iLow) / span) * (Math.max(clamped, cLow) - cLow) + iLow;
      return Math.min(500, Math.round(value));
    }
  }
  return 500;
}

/** Maps an AQI value to its CPCB category. */
export function categoryFor(aqi: number): AqiCategory {
  return (CATEGORIES.find((c) => aqi <= c.max) ?? CATEGORIES[CATEGORIES.length - 1]!).key;
}

export interface AqiResult {
  aqi: number | null;
  category: AqiCategory | null;
  dominant: Pollutant | null;
  subIndices: Partial<Record<Pollutant, number>>;
  /** Why the AQI could not be computed, if it could not. */
  invalidReason: string | null;
}

/** Averaged concentrations; a missing pollutant must be undefined/null, never zero. */
export type Concentrations = Partial<Record<Pollutant, number | null>>;

/**
 * Overall CPCB AQI: the highest sub-index. Valid only with at least three pollutants,
 * including PM2.5 or PM10; otherwise returns null with the reason.
 */
export function computeAqi(concentrations: Concentrations): AqiResult {
  const subIndices: Partial<Record<Pollutant, number>> = {};
  for (const [key, value] of Object.entries(concentrations) as Array<[Pollutant, number | null | undefined]>) {
    if (value === null || value === undefined || !Number.isFinite(value)) continue;
    subIndices[key] = subIndex(key, value);
  }
  const available = Object.keys(subIndices) as Pollutant[];
  const hasParticulate = available.includes('pm25') || available.includes('pm10');
  if (available.length < 3 || !hasParticulate) {
    return {
      aqi: null,
      category: null,
      dominant: null,
      subIndices,
      invalidReason: 'CPCB AQI needs at least three pollutants, including PM2.5 or PM10.',
    };
  }
  let dominant: Pollutant = available[0]!;
  for (const p of available) if ((subIndices[p] ?? 0) > (subIndices[dominant] ?? 0)) dominant = p;
  const aqi = subIndices[dominant]!;
  return { aqi, category: categoryFor(aqi), dominant, subIndices, invalidReason: null };
}

/** Mean of the finite values in a window; null if fewer than `minCount` values exist. */
export function windowMean(values: ReadonlyArray<number | null | undefined>, minCount: number): number | null {
  const finite = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (finite.length < minCount) return null;
  return finite.reduce((a, b) => a + b, 0) / finite.length;
}
