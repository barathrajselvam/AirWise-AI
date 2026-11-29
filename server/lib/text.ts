/** Bilingual text helpers for the server: English/Hindi pairs, AQI category labels and IST time formatting. */
import type { AqiCategory } from './aqi.ts';

export type Lang = 'en' | 'hi';
export interface Bilingual {
  en: string;
  hi: string;
}

export const t = (en: string, hi: string): Bilingual => ({ en, hi });

export const CATEGORY_LABEL: Record<AqiCategory, Bilingual> = {
  good: t('Good', 'अच्छा'),
  satisfactory: t('Satisfactory', 'संतोषजनक'),
  moderate: t('Moderately polluted', 'मध्यम प्रदूषित'),
  poor: t('Poor', 'खराब'),
  very_poor: t('Very poor', 'बहुत खराब'),
  severe: t('Severe', 'गंभीर'),
};

/** CPCB's own one-line health impact descriptions, paraphrased. */
export const CATEGORY_MEANING: Record<AqiCategory, Bilingual> = {
  good: t('Minimal impact.', 'न्यूनतम प्रभाव।'),
  satisfactory: t('Minor breathing discomfort for sensitive people.', 'संवेदनशील लोगों को हल्की सांस की तकलीफ हो सकती है।'),
  moderate: t(
    'Breathing discomfort for people with lung or heart conditions, children and older adults.',
    'फेफड़े या हृदय रोग वाले लोगों, बच्चों और बुज़ुर्गों को सांस लेने में तकलीफ हो सकती है।',
  ),
  poor: t('Breathing discomfort for most people on prolonged exposure.', 'लंबे समय तक रहने पर अधिकतर लोगों को सांस की तकलीफ।'),
  very_poor: t('Respiratory illness on prolonged exposure.', 'लंबे समय तक रहने पर सांस की बीमारी हो सकती है।'),
  severe: t(
    'Affects healthy people and seriously affects those with existing conditions.',
    'स्वस्थ लोगों पर भी असर, और पहले से बीमार लोगों पर गंभीर असर।',
  ),
};

/** Ordinal rank, used for comparisons (0 = good … 5 = severe). */
export const CATEGORY_RANK: Record<AqiCategory, number> = {
  good: 0,
  satisfactory: 1,
  moderate: 2,
  poor: 3,
  very_poor: 4,
  severe: 5,
};

/** Hour of day in India Standard Time (UTC+05:30) for an ISO timestamp. */
export function istHour(iso: string): number {
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600 * 1000);
  return d.getUTCHours();
}

/** Formats a timestamp as HH:MM in IST (UTC+5:30), independent of the server's time zone. */
export function formatIstTime(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600 * 1000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
