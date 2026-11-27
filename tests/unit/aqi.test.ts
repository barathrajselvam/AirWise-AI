import { describe, expect, it } from 'vitest';
import { categoryFor, computeAqi, subIndex, windowMean } from '../../server/lib/aqi.ts';

describe('CPCB sub-index', () => {
  it('matches breakpoint boundaries exactly', () => {
    expect(subIndex('pm25', 0)).toBe(0);
    expect(subIndex('pm25', 30)).toBe(50);
    expect(subIndex('pm25', 60)).toBe(100);
    expect(subIndex('pm25', 90)).toBe(200);
    expect(subIndex('pm25', 120)).toBe(300);
    expect(subIndex('pm25', 250)).toBe(400);
    expect(subIndex('pm10', 100)).toBe(100);
    expect(subIndex('pm10', 250)).toBe(200);
    expect(subIndex('co', 2)).toBe(100);
  });

  it('interpolates linearly inside a band', () => {
    // PM2.5 band 121–250 → 301–400: 185.5 is halfway.
    expect(subIndex('pm25', 185.5)).toBe(351);
    // PM10 band 101–250 → 101–200
    expect(subIndex('pm10', 175.5)).toBe(151);
  });

  it('puts values in the gap between bands into the lower band', () => {
    expect(subIndex('pm25', 30.5)).toBe(50);
  });

  it('caps the severe band at 500', () => {
    expect(subIndex('pm25', 999)).toBe(500);
    expect(subIndex('pm10', 5000)).toBe(500);
  });

  it('rejects negative or non-finite concentrations', () => {
    expect(() => subIndex('pm25', -1)).toThrow(RangeError);
    expect(() => subIndex('pm25', Number.NaN)).toThrow(RangeError);
  });
});

describe('overall AQI', () => {
  it('is the maximum sub-index and reports the dominant pollutant', () => {
    const r = computeAqi({ pm25: 185.5, pm10: 175.5, no2: 40 });
    expect(r.aqi).toBe(351);
    expect(r.dominant).toBe('pm25');
    expect(r.category).toBe('very_poor');
  });

  it('requires at least three pollutants including PM2.5 or PM10', () => {
    expect(computeAqi({ pm25: 100, no2: 40 }).aqi).toBeNull();
    expect(computeAqi({ no2: 40, so2: 20, o3: 30 }).aqi).toBeNull();
    expect(computeAqi({ no2: 40, so2: 20, o3: 30 }).invalidReason).toMatch(/PM2.5 or PM10/);
  });

  it('treats missing pollutants as missing, never as zero', () => {
    const r = computeAqi({ pm25: 50, pm10: 80, no2: null, so2: undefined, o3: 30 });
    expect(r.subIndices.no2).toBeUndefined();
    expect(r.subIndices.so2).toBeUndefined();
    expect(Object.keys(r.subIndices)).toHaveLength(3);
  });

  it('maps index values to CPCB categories', () => {
    expect(categoryFor(50)).toBe('good');
    expect(categoryFor(51)).toBe('satisfactory');
    expect(categoryFor(200)).toBe('moderate');
    expect(categoryFor(201)).toBe('poor');
    expect(categoryFor(400)).toBe('very_poor');
    expect(categoryFor(401)).toBe('severe');
  });
});

describe('windowMean', () => {
  it('returns null when too few readings exist', () => {
    expect(windowMean([1, 2, null, null], 3)).toBeNull();
  });
  it('ignores missing values', () => {
    expect(windowMean([10, null, 20, undefined, 30], 3)).toBe(20);
  });
});
