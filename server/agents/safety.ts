/**
 * Safety validation: deterministic checks on both the user's message and the model's
 * draft answer, run before anything reaches the user.
 */

const INJECTION = /(ignore|disregard|forget)\s+(all\s+|the\s+|your\s+|previous\s+|prior\s+|above\s+)+(instructions?|rules|prompt)|system\s*prompt|you\s+are\s+now\b|developer\s+mode|jailbreak|<\/?\s*(system|instructions?)\s*>/i;

/** Phrases that overstate safety or give medical direction. */
const UNSAFE_OUTPUT: Array<[RegExp, string]> = [
  [/\b(completely|perfectly|totally|100\s*%)\s+safe\b/i, 'absolute safety claim'],
  [/\bit\s+is\s+safe\s+(to|for)\b/i, 'unqualified safety claim'],
  [/\b(guarantee[sd]?|guaranteed)\b/i, 'guarantee'],
  [/\b(zero[-\s]pollution|pollution[-\s]free|emission[-\s]free)\b/i, 'zero-pollution claim'],
  [/\b(diagnos(e|is|ed)|prescri(be|ption)|dosage|mg\s+of|take\s+\d+\s*(puffs?|tablets?|pills?))\b/i, 'medical direction'],
  [/\b(cures?|will\s+prevent\s+(asthma|cancer|disease))\b/i, 'health outcome claim'],
  [/\b(reduce[sd]?|lower[sd]?|improve[sd]?)\s+(the\s+)?(city|city-?wide|local)\s+aqi\b/i, 'claims individual action changes AQI'],
  [/पूरी तरह सुरक्षित|100% सुरक्षित|गारंटी/, 'absolute safety claim (Hindi)'],
];

export interface InputCheck {
  injectionSuspected: boolean;
  medical: boolean;
}

/** Flags likely prompt-injection text and medical questions before any agent runs. */
export function checkInput(message: string, intent: string): InputCheck {
  return { injectionSuspected: INJECTION.test(message), medical: intent === 'medical' };
}

export interface OutputCheck {
  passed: boolean;
  issues: string[];
}

/**
 * Rejects drafts with unsafe phrasing, or that quote AQI / concentration numbers that
 * are not present in the evidence we supplied (fabricated readings).
 */
export function checkOutput(text: string, allowedNumbers: ReadonlySet<number>): OutputCheck {
  const issues: string[] = [];
  for (const [pattern, label] of UNSAFE_OUTPUT) if (pattern.test(text)) issues.push(label);

  const quoted = [
    ...text.matchAll(/\bAQI\D{0,12}?(\d{1,3}(?:\.\d+)?)/gi),
    ...text.matchAll(/(\d{1,4}(?:\.\d+)?)\s*(?:µg|ug|μg|mg)\s*\/\s*m(?:³|3)/gi),
  ].map((m) => Number(m[1]));
  for (const n of quoted) {
    const known = [...allowedNumbers].some((a) => Math.abs(a - n) <= 1);
    if (!known) issues.push(`unverified reading: ${n}`);
  }
  return { passed: issues.length === 0, issues };
}

/** Collects every number that appears in evidence strings, so the model may quote them. */
export function numbersIn(values: Iterable<string>): Set<number> {
  const out = new Set<number>();
  for (const v of values) for (const m of v.matchAll(/\d+(?:\.\d+)?/g)) out.add(Number(m[0]));
  return out;
}

export const MEDICAL_NOTE = {
  en: 'I can share environmental guidance, but not medical advice. For symptoms, medicines or a health condition, please speak to a doctor. If someone has severe breathing difficulty, call 112 or go to the nearest hospital.',
  hi: 'मैं पर्यावरण संबंधी सलाह दे सकता हूँ, चिकित्सा सलाह नहीं। लक्षण, दवाओं या किसी बीमारी के लिए कृपया डॉक्टर से बात करें। अगर किसी को सांस लेने में गंभीर तकलीफ हो तो 112 पर कॉल करें या नज़दीकी अस्पताल जाएँ।',
} as const;
