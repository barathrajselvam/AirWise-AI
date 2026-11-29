/**
 * Lifestyle agent: summarises the household profile (who lives there, budget, commute) as context
 * for the answer. It makes no recommendations of its own.
 */

import { t } from '../../lib/text.ts';
import type { AgentContext, AgentFinding } from '../types.ts';

export function lifestyleAgent({ profile }: AgentContext): AgentFinding {
  const parts: string[] = [];
  const partsHi: string[] = [];
  if (profile.hasChildren) { parts.push('children at home'); partsHi.push('घर में बच्चे'); }
  if (profile.hasOlderAdults) { parts.push('older adults'); partsHi.push('बुज़ुर्ग'); }
  if (profile.hasSensitiveMember) { parts.push('someone sensitive to smog'); partsHi.push('स्मॉग से संवेदनशील सदस्य'); }
  parts.push(`budget: ${profile.budget}`);
  partsHi.push(`बजट: ${profile.budget}`);
  if (profile.commuteMode !== 'none') { parts.push(`commute ${profile.commuteKm} km by ${profile.commuteMode}`); partsHi.push(`${profile.commuteKm} किमी आना-जाना (${profile.commuteMode})`); }
  return {
    agent: 'lifestyle',
    status: 'success',
    summary: t(`Household: ${parts.join(', ')}.`, `परिवार: ${partsHi.join(', ')}।`),
    recommendations: [],
    evidence: [{ label: 'Household profile', value: parts.join(', '), source: 'Your profile', observedAt: null, kind: 'user_input' }],
    limitations: [],
  };
}
