/**
 * Intent router: classifies a question with keyword patterns (English, Hinglish and Hindi)
 * and maps each intent to the specialist agents it needs.
 */
import type { AgentName } from './types.ts';

export type Intent =
  | 'outdoor_activity'
  | 'ventilation'
  | 'commute'
  | 'indoor'
  | 'impact'
  | 'community'
  | 'causes'
  | 'medical'
  | 'general';

/** Keyword patterns in English, Hindi and common Hinglish. Order matters: first match wins. */
const PATTERNS: Array<[Intent, RegExp]> = [
  ['medical', /\b(medicine|medication|inhaler|dose|dosage|asthma|copd|diagnos\w*|symptom\w*|treat\w*|cure|doctor|hospital|cough\w*|wheez\w*|pregnan\w*)\b|दवा|दवाई|इनहेलर|अस्थमा|खांसी|खाँसी|इलाज|डॉक्टर|गर्भ/i],
  ['ventilation', /\b(window\w*|ventilat\w*|fresh air|air out|khidki)\b|खिड़की|खिडकी|हवादार/i],
  ['outdoor_activity', /\b(outside|outdoor\w*|park|play\w*|run\w*|jog\w*|walk(?!ing to work)|exercise|cricket|morning walk|bahar|khel\w*)\b|बाहर|पार्क|खेल|दौड़|व्यायाम|टहल/i],
  ['commute', /\b(commut\w*|route|travel|drive|driving|metro|bus|office|car|bike|scooter|cycle|cycling|auto)\b|मेट्रो|बस|दफ़्तर|दफ्तर|गाड़ी|रास्ता|सफ़र/i],
  ['indoor', /\b(indoor\w*|purifier|filter|home air|house air|inside|kitchen|cook\w*|heater|angithi|mould|mold|damp)\b|घर के अंदर|प्यूरीफ़ायर|प्यूरीफायर|रसोई|हीटर|अंगीठी|नमी/i],
  ['impact', /\b(impact|co2|carbon|saved|savings|footprint|emission\w*)\b|प्रभाव|कार्बन|बचत|उत्सर्जन/i],
  ['community', /\b(community|neighbou?r\w*|rwa|society|colony|school|together|campaign)\b|समुदाय|पड़ोस|मोहल्ला|सोसाइटी|कॉलोनी/i],
  ['causes', /\b(why|cause\w*|reason|source\w*|stubble|parali|contribut\w*)\b|क्यों|कारण|पराली|स्रोत/i],
];

/** Returns the first matching intent. Medical is checked first so health questions always get the medical note. */
export function classifyIntent(message: string): Intent {
  for (const [intent, pattern] of PATTERNS) if (pattern.test(message)) return intent;
  return 'general';
}

/** Selective routing (blueprint §18): invoke only the agents an intent needs. */
export const ROUTES: Record<Intent, AgentName[]> = {
  ventilation: ['environmental', 'forecast', 'indoor'],
  outdoor_activity: ['environmental', 'forecast', 'lifestyle', 'exposure'],
  commute: ['environmental', 'forecast', 'mobility'],
  indoor: ['environmental', 'indoor', 'lifestyle'],
  impact: ['impact', 'sustainability'],
  community: ['environmental', 'community', 'sustainability'],
  causes: ['environmental', 'forecast', 'sustainability'],
  medical: ['environmental', 'exposure'],
  general: ['environmental', 'forecast', 'exposure', 'indoor'],
};
