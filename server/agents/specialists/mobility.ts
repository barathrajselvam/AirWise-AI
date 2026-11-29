/** Mobility agent: lower-exposure, lower-emission ways to travel, plus the factors the route comparison uses. */

import { calculateImpact, type TravelMode } from '../../lib/impact.ts';
import { t } from '../../lib/text.ts';
import type { AgentContext, AgentFinding, Recommendation } from '../types.ts';
import { rank } from './shared.ts';

/** Rough share of outdoor PM2.5 a traveller breathes in each mode, relative to walking (1.0). */
export const EXPOSURE_FACTOR: Record<TravelMode, number> = {
  walk: 1.0,
  cycle: 1.0,
  two_wheeler: 1.2,
  auto: 1.1,
  bus: 0.8,
  car: 0.6,
  metro: 0.5,
};

/** Breathing rate relative to resting (more effort → more air inhaled). */
export const EFFORT_FACTOR: Record<TravelMode, number> = {
  walk: 1.8,
  cycle: 2.5,
  two_wheeler: 1.1,
  auto: 1.0,
  bus: 1.0,
  car: 1.0,
  metro: 1.0,
};

export function mobilityAgent({ env, profile }: AgentContext): AgentFinding {
  const recs: Recommendation[] = [];
  const r = rank(env?.aqi.category);
  const from = profile.commuteMode;
  if (from === 'none') {
    return { agent: 'mobility', status: 'success', summary: t('No regular commute set.', 'कोई नियमित आना-जाना सेट नहीं है।'), recommendations: [], evidence: [], limitations: [] };
  }
  const km = profile.commuteKm;

  if (from === 'car' || from === 'two_wheeler' || from === 'auto') {
    const impact = calculateImpact({ key: 'switch_trip', from, to: 'metro', km, trips: 2 });
    recs.push({
      id: 'travel-metro',
      category: 'travel',
      priority: 1,
      title: t('Take the metro or a bus for today’s commute', 'आज आने-जाने के लिए मेट्रो या बस लें'),
      why: t(
        `For a ${km * 2} km round trip this avoids about ${impact.co2eKg} kg CO₂e and saves about ₹${impact.savingsInr}. Vehicle exhaust is a major winter smog source in Indian cities, and inside the metro you breathe less street-level smoke.`,
        `${km * 2} किमी के आने-जाने में लगभग ${impact.co2eKg} किग्रा CO₂e बचती है और लगभग ₹${impact.savingsInr} की बचत होती है। सर्दियों के स्मॉग में वाहनों का धुआँ बड़ा कारण है, और मेट्रो के अंदर सड़क का धुआँ कम मिलता है।`,
      ),
      tradeoff: t('May take longer, and the walk to the station is outdoors.', 'समय ज़्यादा लग सकता है, और स्टेशन तक पैदल जाना बाहर होता है।'),
      impact,
    });
    if (from === 'car') {
      const carpool = calculateImpact({ key: 'carpool', km, trips: 2, people: 3 });
      recs.push({
        id: 'travel-carpool',
        category: 'travel',
        priority: 2,
        title: t('Share the car with two colleagues or neighbours', 'दो सहकर्मियों या पड़ोसियों के साथ कार साझा करें'),
        why: t(`Three people sharing avoids about ${carpool.co2eKg} kg CO₂e today compared with three cars.`, `तीन लोगों के साझा करने से तीन कारों की तुलना में आज लगभग ${carpool.co2eKg} किग्रा CO₂e बचती है।`),
        impact: carpool,
      });
    }
  }

  if ((from === 'walk' || from === 'cycle') && r >= 3) {
    recs.push({
      id: 'travel-active-caution',
      category: 'travel',
      priority: 1,
      title: t('Consider the metro or bus instead of walking or cycling today', 'आज पैदल या साइकिल की जगह मेट्रो या बस पर विचार करें'),
      why: t(
        'Walking and cycling are usually the cleanest choices, but in heavy smog you breathe harder and closer to traffic. Use back streets if you do go.',
        'पैदल और साइकिल आमतौर पर सबसे साफ़ विकल्प हैं, लेकिन घने स्मॉग में आप तेज़ सांस लेते हैं और ट्रैफ़िक के करीब होते हैं। जाएँ तो अंदर की गलियों से जाएँ।',
      ),
    });
  }

  recs.push({
    id: 'travel-timing',
    category: 'travel',
    priority: 3,
    title: t('Avoid idling and keep car windows up with air on recirculate', 'गाड़ी खड़ी करके इंजन चालू न रखें, और खिड़कियाँ बंद रखकर एसी रीसर्कुलेट पर रखें'),
    why: t('Idling adds exhaust near homes and schools. Recirculation reduces how much roadside smoke enters the car.', 'इंजन चालू रखकर खड़े रहने से घरों और स्कूलों के पास धुआँ बढ़ता है। रीसर्कुलेशन से सड़क का धुआँ गाड़ी में कम आता है।'),
  });

  return {
    agent: 'mobility',
    status: 'success',
    summary: recs[0]!.title,
    recommendations: recs,
    evidence: [{ label: 'Commute', value: `${km} km by ${from}`, source: 'Your profile', observedAt: null, kind: 'user_input' }],
    limitations: ['Electric vehicles and the metro still have emissions from power generation; none of these options is zero-pollution.'],
  };
}
