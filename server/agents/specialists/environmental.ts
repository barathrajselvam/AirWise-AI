/** Environmental agent: what the air is like right now (AQI, category, main pollutant). */

import { CATEGORY_LABEL, CATEGORY_MEANING, t } from '../../lib/text.ts';
import type { AgentContext, AgentFinding } from '../types.ts';
import { envEvidence, noData } from './shared.ts';

export function environmentalAgent({ env }: AgentContext): AgentFinding {
  if (!env || env.aqi.aqi === null || !env.aqi.category) return noData('environmental');
  const { aqi, category, dominant } = env.aqi;
  const label = CATEGORY_LABEL[category];
  const meaning = CATEGORY_MEANING[category];
  const dom = dominant ? dominant.toUpperCase().replace('PM25', 'PM2.5') : '';
  return {
    agent: 'environmental',
    status: env.dataQuality.freshness === 'current' ? 'success' : 'partial',
    summary: t(
      `Estimated AQI in ${env.city.name} is ${aqi} (${label.en}), mainly from ${dom}. ${meaning.en}`,
      `${env.city.name_hi} में अनुमानित AQI ${aqi} (${label.hi}) है, मुख्य रूप से ${dom} के कारण। ${meaning.hi}`,
    ),
    recommendations: [],
    evidence: envEvidence(env),
    limitations: env.dataQuality.limitations,
  };
}
