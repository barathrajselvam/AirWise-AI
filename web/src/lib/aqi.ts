/** Frontend AQI helpers: category order, colours and the haze level used by the skyline animation. */
import type { AqiCategory, Pollutant } from './types.ts';

export const CATEGORY_ORDER: AqiCategory[] = ['good', 'satisfactory', 'moderate', 'poor', 'very_poor', 'severe'];

export const catColor = (c: AqiCategory | null | undefined): string => (c ? `var(--aqi-${c})` : 'var(--line)');

/** Maps an index value to its CPCB category (same bands as the server). */
export function categoryOf(index: number): AqiCategory {
  if (index <= 50) return 'good';
  if (index <= 100) return 'satisfactory';
  if (index <= 200) return 'moderate';
  if (index <= 300) return 'poor';
  if (index <= 400) return 'very_poor';
  return 'severe';
}

/** 0 for clear air … 1 for severe smog. Drives the skyline haze. */
export const hazeLevel = (index: number | null): number => (index === null ? 0.35 : Math.min(1, Math.max(0, index / 450)));

export const POLLUTANT_NAME: Record<Pollutant, string> = {
  pm25: 'PM2.5',
  pm10: 'PM10',
  no2: 'NO₂',
  so2: 'SO₂',
  o3: 'O₃',
  co: 'CO',
};

/** Typical winter sources, used in pollutant explanations. */
export const POLLUTANT_ABOUT: Record<Pollutant, { en: string; hi: string }> = {
  pm25: {
    en: 'Fine particles small enough to reach deep into the lungs. In winter they come from vehicles, crop and waste burning, and coal or wood fires, trapped by cold, still air.',
    hi: 'बहुत बारीक कण जो फेफड़ों में गहराई तक पहुँचते हैं। सर्दियों में ये वाहनों, पराली और कचरा जलाने, और कोयले या लकड़ी की आग से आते हैं, और ठंडी, स्थिर हवा में फँस जाते हैं।',
  },
  pm10: {
    en: 'Coarser dust from roads, construction and open soil. Often rises on dry, windy days.',
    hi: 'सड़कों, निर्माण और खुली मिट्टी से मोटी धूल। सूखे, हवादार दिनों में अक्सर बढ़ती है।',
  },
  no2: {
    en: 'A gas mainly from vehicle exhaust. Highest near busy roads at rush hour.',
    hi: 'मुख्य रूप से वाहनों के धुएँ से निकलने वाली गैस। व्यस्त सड़कों के पास भीड़ के समय सबसे ज़्यादा।',
  },
  so2: {
    en: 'A gas from burning coal and heavy fuel oil in power plants and industry.',
    hi: 'बिजलीघरों और उद्योगों में कोयला और भारी तेल जलाने से निकलने वाली गैस।',
  },
  o3: {
    en: 'Forms in sunlight from vehicle and industrial gases. Usually peaks in the afternoon.',
    hi: 'धूप में वाहनों और उद्योगों की गैसों से बनती है। आमतौर पर दोपहर में सबसे ज़्यादा।',
  },
  co: {
    en: 'Carbon monoxide from incomplete burning. Indoors, an angithi or heater in a closed room can make it deadly.',
    hi: 'अधूरे जलने से बनने वाली कार्बन मोनोऑक्साइड। बंद कमरे में अंगीठी या हीटर इसे जानलेवा बना सकते हैं।',
  },
};

/** Category band for a single PM2.5 concentration, using CPCB breakpoints. Indicative only. */
export function pm25Category(v: number): AqiCategory {
  if (v <= 30) return 'good';
  if (v <= 60) return 'satisfactory';
  if (v <= 90) return 'moderate';
  if (v <= 120) return 'poor';
  if (v <= 250) return 'very_poor';
  return 'severe';
}
