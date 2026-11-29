/** Helpers shared by the specialist agents: category ranking, the no-data finding, evidence and forecast lookups. */

import type { AqiCategory } from '../../lib/aqi.ts';
import type { EnvironmentSnapshot, HourPoint } from '../../lib/environment.ts';
import { CATEGORY_LABEL, CATEGORY_RANK, istHour, t } from '../../lib/text.ts';
import type { AgentFinding, Evidence } from '../types.ts';

export const rank = (c: AqiCategory | null | undefined) => (c ? CATEGORY_RANK[c] : -1);

export function noData(agent: AgentFinding['agent']): AgentFinding {
  return {
    agent,
    status: 'no_data',
    summary: t(
      'Air quality data is not available right now, so this advice is general guidance only.',
      'अभी वायु गुणवत्ता डेटा उपलब्ध नहीं है, इसलिए यह केवल सामान्य सलाह है।',
    ),
    recommendations: [],
    evidence: [],
    limitations: ['No current air quality data.'],
  };
}

export function envEvidence(env: EnvironmentSnapshot): Evidence[] {
  const out: Evidence[] = [];
  if (env.aqi.aqi !== null && env.aqi.category) {
    out.push({
      label: 'AQI (CPCB)',
      value: `${env.aqi.aqi} (${CATEGORY_LABEL[env.aqi.category].en})`,
      source: env.dataQuality.source,
      observedAt: env.observedAt,
      kind: env.dataQuality.sourceType === 'modelled' ? 'model_estimate' : 'measurement',
    });
  }
  for (const p of env.pollutants) {
    if (p.averaged === null) continue;
    out.push({
      label: `${p.key.toUpperCase()} ${p.averaging} average`,
      value: `${p.averaged} ${p.unit}`,
      source: env.dataQuality.source,
      observedAt: env.observedAt,
      kind: env.dataQuality.sourceType === 'modelled' ? 'model_estimate' : 'measurement',
    });
  }
  return out;
}

/** Upcoming hours with an hourly PM2.5 value (within the next 24 hours). */
export function forecastHours(env: EnvironmentSnapshot): HourPoint[] {
  return env.hourly.filter((h) => h.kind === 'forecast' && h.pm25 !== null);
}

export const lower = (a: HourPoint, b: HourPoint) => ((b.pm25 ?? Infinity) < (a.pm25 ?? Infinity) ? b : a);

/** The forecast hour with the lowest PM2.5 inside [fromHour, toHour) IST, if any. */
export function bestHour(env: EnvironmentSnapshot, fromHour: number, toHour: number): HourPoint | null {
  const candidates = forecastHours(env).filter((h) => {
    const hr = istHour(h.time);
    return hr >= fromHour && hr < toHour;
  });
  return candidates.length ? candidates.reduce(lower) : null;
}
