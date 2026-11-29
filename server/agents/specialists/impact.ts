/** Impact agent: summarises what the household has already achieved from logged actions. */

import { t } from '../../lib/text.ts';
import type { AgentContext, AgentFinding } from '../types.ts';

export function impactAgent({ impactTotals }: AgentContext): AgentFinding {
  if (!impactTotals || impactTotals.actions === 0) {
    return {
      agent: 'impact',
      status: 'no_data',
      summary: t('You have not logged any actions yet. Mark actions as done to see your estimated impact.', 'आपने अभी तक कोई काम दर्ज नहीं किया है। अनुमानित प्रभाव देखने के लिए कामों को पूरा चिह्नित करें।'),
      recommendations: [],
      evidence: [],
      limitations: [],
    };
  }
  const { co2eKg, savingsInr, actions } = impactTotals;
  return {
    agent: 'impact',
    status: 'success',
    summary: t(
      `From ${actions} logged actions you have avoided an estimated ${co2eKg.toFixed(1)} kg CO₂e and saved about ₹${Math.round(savingsInr)}.`,
      `${actions} दर्ज कामों से आपने अनुमानित ${co2eKg.toFixed(1)} किग्रा CO₂e बचाई है और लगभग ₹${Math.round(savingsInr)} बचाए हैं।`,
    ),
    recommendations: [],
    evidence: [{ label: 'Logged actions', value: `${actions} actions, ${co2eKg.toFixed(1)} kg CO₂e`, source: 'Your impact log', observedAt: null, kind: 'user_input' }],
    limitations: ['These are estimates with about ±30% uncertainty, not measurements.'],
  };
}
