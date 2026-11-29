/**
 * Impact estimates. Every result carries its inputs, factors, sources, method version
 * and uncertainty so it can be reproduced (blueprint FR-08, US-035).
 *
 * These are estimates of greenhouse-gas emissions and money. They are not a measured
 * change in local AQI, and the result says so.
 */

export const IMPACT_METHOD_VERSION = 'airwise-impact-1.0';

export type TravelMode = 'car' | 'two_wheeler' | 'auto' | 'bus' | 'metro' | 'walk' | 'cycle';

interface ModeFactor {
  /** kg CO2e per passenger-km */
  co2ePerKm: number;
  /** ₹ per passenger-km (fuel or typical fare) */
  costPerKm: number;
  source: string;
}

/** Approximate Indian factors. Admins can see these in the portal; values are versioned with the method. */
export const MODE_FACTORS: Record<TravelMode, ModeFactor> = {
  car: { co2ePerKm: 0.14, costPerKm: 7.0, source: 'India GHG Program road transport factors (2015), petrol car; fuel ₹105/L at 15 km/L' },
  two_wheeler: { co2ePerKm: 0.035, costPerKm: 2.3, source: 'India GHG Program (2015), motorcycle/scooter; fuel ₹105/L at 45 km/L' },
  auto: { co2ePerKm: 0.07, costPerKm: 15, source: 'India GHG Program (2015), CNG auto-rickshaw, shared by 1.5 passengers; typical fare' },
  bus: { co2ePerKm: 0.015, costPerKm: 1.5, source: 'India GHG Program (2015), city bus per passenger-km; typical fare' },
  metro: { co2ePerKm: 0.03, costPerKm: 2.0, source: 'Delhi Metro reported per passenger-km (approx.); typical fare' },
  walk: { co2ePerKm: 0, costPerKm: 0, source: 'No direct fuel emissions' },
  cycle: { co2ePerKm: 0, costPerKm: 0, source: 'No direct fuel emissions' },
};

/** CEA CO2 Baseline Database for the Indian power sector, v19 (2023): 0.716 kg CO2/kWh. */
export const GRID_FACTOR = { kgPerKwh: 0.716, tariffPerKwh: 7, source: 'CEA CO2 Baseline Database v19 (2023); typical tariff ₹7/kWh' };

/** LPG combustion: 2.983 kg CO2 per kg LPG (IPCC 2006 defaults). */
export const LPG_FACTOR = { kgCo2PerKg: 2.983, pricePerKg: 63, source: 'IPCC 2006 default for LPG; ₹900 per 14.2 kg cylinder' };

export type ImpactAction =
  | { key: 'switch_trip'; from: TravelMode; to: TravelMode; km: number; trips: number }
  | { key: 'save_electricity'; kwh: number }
  | { key: 'pressure_cooker'; meals: number }
  | { key: 'no_burning'; occasions: number }
  | { key: 'carpool'; km: number; trips: number; people: number };

export interface ImpactResult {
  actionKey: ImpactAction['key'];
  co2eKg: number | null;
  savingsInr: number | null;
  /** Relative uncertainty band, e.g. 0.3 means ±30 %. */
  uncertainty: number;
  units: { co2e: 'kg CO2e'; savings: 'INR' };
  inputs: ImpactAction;
  factors: string[];
  method: string;
  methodVersion: string;
  calculatedAt: string;
  note: string;
}

const NOT_AQI =
  'This is an estimate of greenhouse-gas emissions avoided. It does not measure a change in your local AQI.';

function round(n: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

/**
 * Estimates CO₂e and money saved for one logged action, returning the method, factors,
 * sources and uncertainty so every number can be checked.
 */
export function calculateImpact(action: ImpactAction, now: Date = new Date()): ImpactResult {
  const base = { actionKey: action.key, inputs: action, methodVersion: IMPACT_METHOD_VERSION, calculatedAt: now.toISOString(), units: { co2e: 'kg CO2e', savings: 'INR' } as const };

  switch (action.key) {
    case 'switch_trip': {
      const from = MODE_FACTORS[action.from];
      const to = MODE_FACTORS[action.to];
      const pkm = action.km * action.trips;
      return {
        ...base,
        co2eKg: round(Math.max(0, (from.co2ePerKm - to.co2ePerKm) * pkm)),
        savingsInr: round((from.costPerKm - to.costPerKm) * pkm, 0),
        uncertainty: 0.3,
        factors: [`${action.from}: ${from.source}`, `${action.to}: ${to.source}`],
        method: '(factor of usual mode − factor of new mode) × km × trips',
        note: NOT_AQI,
      };
    }
    case 'carpool': {
      const car = MODE_FACTORS.car;
      const people = Math.max(1, action.people);
      const pkm = action.km * action.trips;
      const share = (people - 1) / people;
      return {
        ...base,
        co2eKg: round(car.co2ePerKm * pkm * share),
        savingsInr: round(car.costPerKm * pkm * share, 0),
        uncertainty: 0.35,
        factors: [`car: ${car.source}`],
        method: 'car factor × km × trips × (people − 1) / people, assuming each person would otherwise drive alone',
        note: NOT_AQI,
      };
    }
    case 'save_electricity':
      return {
        ...base,
        co2eKg: round(action.kwh * GRID_FACTOR.kgPerKwh),
        savingsInr: round(action.kwh * GRID_FACTOR.tariffPerKwh, 0),
        uncertainty: 0.15,
        factors: [GRID_FACTOR.source],
        method: 'kWh saved × grid emission factor',
        note: NOT_AQI,
      };
    case 'pressure_cooker': {
      // A pressure cooker uses roughly 0.05 kg less LPG per meal than open-pot cooking (lentils/rice).
      const lpgKg = 0.05 * action.meals;
      return {
        ...base,
        co2eKg: round(lpgKg * LPG_FACTOR.kgCo2PerKg),
        savingsInr: round(lpgKg * LPG_FACTOR.pricePerKg, 0),
        uncertainty: 0.5,
        factors: [LPG_FACTOR.source, 'Assumes 0.05 kg LPG saved per meal versus open-pot cooking'],
        method: 'meals × LPG saved per meal × LPG emission factor',
        note: NOT_AQI,
      };
    }
    case 'no_burning':
      return {
        ...base,
        co2eKg: null,
        savingsInr: null,
        uncertainty: 1,
        factors: [],
        method: 'Not quantified',
        note: 'Not burning leaves or waste cuts smoke close to your home, but we do not have a reliable factor to put a number on it.',
      };
  }
}
