import { describe, expect, it } from 'vitest';
import { calculateImpact, IMPACT_METHOD_VERSION, MODE_FACTORS } from '../../server/lib/impact.ts';

describe('impact calculations', () => {
  const at = new Date('2026-11-27T10:00:00Z');

  it('computes a mode switch reproducibly with method, factors and units', () => {
    const r = calculateImpact({ key: 'switch_trip', from: 'car', to: 'metro', km: 10, trips: 2 }, at);
    const expected = (MODE_FACTORS.car.co2ePerKm - MODE_FACTORS.metro.co2ePerKm) * 20;
    expect(r.co2eKg).toBeCloseTo(expected, 2);
    expect(r.savingsInr).toBe(Math.round((MODE_FACTORS.car.costPerKm - MODE_FACTORS.metro.costPerKm) * 20));
    expect(r.methodVersion).toBe(IMPACT_METHOD_VERSION);
    expect(r.calculatedAt).toBe(at.toISOString());
    expect(r.units.co2e).toBe('kg CO2e');
    expect(r.factors.length).toBe(2);
    expect(calculateImpact({ key: 'switch_trip', from: 'car', to: 'metro', km: 10, trips: 2 }, at)).toEqual(r);
  });

  it('never reports negative CO2e when switching to a dirtier mode', () => {
    expect(calculateImpact({ key: 'switch_trip', from: 'bus', to: 'car', km: 5, trips: 1 }).co2eKg).toBe(0);
  });

  it('says impact is not a change in local AQI', () => {
    expect(calculateImpact({ key: 'save_electricity', kwh: 10 }).note).toMatch(/does not measure a change in your local AQI/);
  });

  it('splits carpool savings across riders', () => {
    const r = calculateImpact({ key: 'carpool', km: 10, trips: 1, people: 2 });
    expect(r.co2eKg).toBeCloseTo(MODE_FACTORS.car.co2ePerKm * 10 * 0.5, 2);
  });

  it('does not invent a number where no reliable factor exists', () => {
    const r = calculateImpact({ key: 'no_burning', occasions: 3 });
    expect(r.co2eKg).toBeNull();
    expect(r.savingsInr).toBeNull();
  });
});
