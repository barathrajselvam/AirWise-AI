/**
 * Specialist agents. Each is a deterministic function of verified context that returns
 * structured findings with evidence. The language model never invents these facts; it
 * only phrases them (see orchestrator.ts).
 */
import type { AqiCategory } from '../lib/aqi.ts';
import type { EnvironmentSnapshot, HourPoint } from '../lib/environment.ts';
import { calculateImpact, type TravelMode } from '../lib/impact.ts';
import { CATEGORY_LABEL, CATEGORY_MEANING, CATEGORY_RANK, formatIstTime, istHour, t } from '../lib/text.ts';
import type { AgentContext, AgentFinding, Evidence, Recommendation } from './types.ts';

const rank = (c: AqiCategory | null | undefined) => (c ? CATEGORY_RANK[c] : -1);

function noData(agent: AgentFinding['agent']): AgentFinding {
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
function forecastHours(env: EnvironmentSnapshot): HourPoint[] {
  return env.hourly.filter((h) => h.kind === 'forecast' && h.pm25 !== null);
}

const lower = (a: HourPoint, b: HourPoint) => ((b.pm25 ?? Infinity) < (a.pm25 ?? Infinity) ? b : a);

/** The forecast hour with the lowest PM2.5 inside [fromHour, toHour) IST, if any. */
export function bestHour(env: EnvironmentSnapshot, fromHour: number, toHour: number): HourPoint | null {
  const candidates = forecastHours(env).filter((h) => {
    const hr = istHour(h.time);
    return hr >= fromHour && hr < toHour;
  });
  return candidates.length ? candidates.reduce(lower) : null;
}

// ── Environmental ────────────────────────────────────────────────────────────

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

// ── Forecast ─────────────────────────────────────────────────────────────────

export function forecastAgent({ env }: AgentContext): AgentFinding {
  if (!env) return noData('forecast');
  const hours = forecastHours(env);
  if (!hours.length) return { ...noData('forecast'), summary: t('No forecast is available.', 'पूर्वानुमान उपलब्ध नहीं है।') };
  const best = hours.reduce(lower);
  const worst = hours.reduce((a, b) => ((b.pm25 ?? -1) > (a.pm25 ?? -1) ? b : a));
  const next6 = hours.slice(0, 6).map((h) => h.pm25 ?? 0);
  const first = next6[0] ?? 0;
  const change = first > 0 && next6.length >= 2 ? (next6[next6.length - 1]! - first) / first : 0;
  const trendText =
    change > 0.15 ? t('likely to get worse', 'और बिगड़ने की संभावना') : change < -0.15 ? t('likely to improve', 'सुधार की संभावना') : t('likely to stay similar', 'लगभग समान रहने की संभावना');
  return {
    agent: 'forecast',
    status: 'success',
    summary: t(
      `Over the next 6 hours air is ${trendText.en}. Lowest PM2.5 in the next 24 hours: around ${formatIstTime(best.time)} (${best.pm25} µg/m³). Highest: around ${formatIstTime(worst.time)} (${worst.pm25} µg/m³).`,
      `अगले 6 घंटों में हवा ${trendText.hi} है। अगले 24 घंटों में सबसे कम PM2.5: लगभग ${formatIstTime(best.time)} बजे (${best.pm25} µg/m³)। सबसे ज़्यादा: लगभग ${formatIstTime(worst.time)} बजे (${worst.pm25} µg/m³)।`,
    ),
    recommendations: [],
    evidence: [
      { label: 'Lowest forecast PM2.5 (IST)', value: `${formatIstTime(best.time)}, ${best.pm25} µg/m³`, source: env.dataQuality.source, observedAt: best.time, kind: 'forecast' },
      { label: 'Highest forecast PM2.5 (IST)', value: `${formatIstTime(worst.time)}, ${worst.pm25} µg/m³`, source: env.dataQuality.source, observedAt: worst.time, kind: 'forecast' },
    ],
    limitations: ['Forecasts are model predictions and can be wrong, especially during calm, foggy nights.'],
  };
}

// ── Exposure (outdoor activity) ──────────────────────────────────────────────

export function exposureAgent({ env, profile }: AgentContext): AgentFinding {
  if (!env || !env.aqi.category) return noData('exposure');
  const r = rank(env.aqi.category);
  const sensitive = profile.hasChildren || profile.hasOlderAdults || profile.hasSensitiveMember;
  const recs: Recommendation[] = [];
  const best = bestHour(env, 10, 18);

  if (r >= 4 || (r >= 3 && sensitive)) {
    recs.push({
      id: 'outdoor-move-indoors',
      category: 'outdoor',
      priority: 1,
      title: t('Swap outdoor play and exercise for indoor activities today', 'आज बाहर खेलने और व्यायाम की जगह घर के अंदर गतिविधियाँ करें'),
      why: t(
        `At "${CATEGORY_LABEL[env.aqi.category].en}" levels, heavy breathing outdoors raises how much polluted air you take in. ${sensitive ? 'Your household includes children, older adults or someone sensitive to smog.' : ''}`.trim(),
        `"${CATEGORY_LABEL[env.aqi.category].hi}" स्तर पर बाहर तेज़ सांस लेने से ज़्यादा प्रदूषित हवा अंदर जाती है। ${sensitive ? 'आपके घर में बच्चे, बुज़ुर्ग या स्मॉग से संवेदनशील कोई सदस्य है।' : ''}`.trim(),
      ),
      tradeoff: t('Indoor space may be limited. Try yoga, dance or skipping indoors.', 'घर में जगह कम हो सकती है। योग, नृत्य या रस्सी कूद आज़माएँ।'),
    });
  } else if (r >= 2) {
    recs.push({
      id: 'outdoor-shorten',
      category: 'outdoor',
      priority: 2,
      title: t(
        best ? `Keep outdoor time short and light; aim for around ${formatIstTime(best.time)}` : 'Keep outdoor time short and light',
        best ? `बाहर का समय कम और हल्का रखें; लगभग ${formatIstTime(best.time)} बजे का समय चुनें` : 'बाहर का समय कम और हल्का रखें',
      ),
      why: t(
        'Light activity means slower breathing, so you take in less pollution. Afternoon air is often cleaner than early morning in winter.',
        'हल्की गतिविधि में सांस धीमी रहती है, इसलिए कम प्रदूषण अंदर जाता है। सर्दियों में दोपहर की हवा अक्सर सुबह से साफ़ होती है।',
      ),
    });
  } else {
    recs.push({
      id: 'outdoor-ok',
      category: 'outdoor',
      priority: 3,
      title: t('Outdoor activity is reasonable today', 'आज बाहर गतिविधि ठीक है'),
      why: t('Estimated air quality is in the lower categories. Avoid busy roads when you can.', 'अनुमानित वायु गुणवत्ता निचली श्रेणी में है। हो सके तो व्यस्त सड़कों से बचें।'),
    });
  }

  if (r >= 3) {
    recs.push({
      id: 'outdoor-mask',
      category: 'outdoor',
      priority: 2,
      title: t('If you must go out, wear a well-fitted N95 or FFP2 mask', 'बाहर जाना ज़रूरी हो तो अच्छी तरह फिट N95 या FFP2 मास्क पहनें'),
      why: t(
        'Cloth and surgical masks do little against fine particles. Fit matters more than brand. Masks are not designed for small children.',
        'कपड़े और सर्जिकल मास्क बारीक कणों से बहुत कम बचाते हैं। ब्रांड से ज़्यादा फिटिंग मायने रखती है। मास्क छोटे बच्चों के लिए नहीं बने हैं।',
      ),
      tradeoff: t('An N95 costs about ₹30–60 and can be reused a few times if kept dry.', 'N95 लगभग ₹30–60 का आता है और सूखा रखने पर कुछ बार दोबारा इस्तेमाल हो सकता है।'),
    });
  }

  return {
    agent: 'exposure',
    status: 'success',
    summary: recs[0]!.title,
    recommendations: recs,
    evidence: envEvidence(env).slice(0, 1),
    limitations: ['This is environmental guidance, not medical advice. Follow your doctor’s advice for any health condition.'],
  };
}

// ── Lifestyle ────────────────────────────────────────────────────────────────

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

// ── Indoor air ───────────────────────────────────────────────────────────────

export function indoorAgent({ env, profile, indoor }: AgentContext): AgentFinding {
  const recs: Recommendation[] = [];
  const evidence: Evidence[] = [];
  const limitations: string[] = [];
  const outdoorPm = env?.pollutants.find((p) => p.key === 'pm25')?.latest ?? null;
  const r = rank(env?.aqi.category);
  const best = env ? bestHour(env, 11, 17) : null;

  if (indoor) {
    evidence.push({ label: `Indoor PM2.5 (${indoor.room})`, value: `${indoor.pm25} µg/m³`, source: indoor.source === 'sensor' ? 'Your sensor' : 'Your manual entry', observedAt: indoor.observedAt, kind: indoor.source === 'sensor' ? 'measurement' : 'user_input' });
  } else {
    limitations.push('No indoor reading is available, so we cannot tell whether your indoor air is cleaner than outdoors.');
  }

  // Ventilation decision.
  if (indoor && outdoorPm !== null && indoor.pm25 > outdoorPm * 1.2) {
    recs.push({
      id: 'vent-open-now',
      category: 'indoor',
      priority: 1,
      title: t('Open windows for 10–15 minutes now', 'अभी 10–15 मिनट के लिए खिड़कियाँ खोलें'),
      why: t(
        `Your indoor PM2.5 (${indoor.pm25}) is higher than outdoors (${outdoorPm}). Something indoors, like cooking, incense or smoking, is likely adding pollution.`,
        `आपके घर के अंदर PM2.5 (${indoor.pm25}) बाहर (${outdoorPm}) से ज़्यादा है। खाना पकाना, अगरबत्ती या धूम्रपान जैसी कोई चीज़ प्रदूषण बढ़ा रही है।`,
      ),
    });
  } else if (r >= 3) {
    recs.push({
      id: 'vent-short-burst',
      category: 'indoor',
      priority: 1,
      title: t(
        best ? `Keep windows mostly closed; air out briefly around ${formatIstTime(best.time)}` : 'Keep windows mostly closed; air out briefly once or twice',
        best ? `खिड़कियाँ ज़्यादातर बंद रखें; लगभग ${formatIstTime(best.time)} बजे थोड़ी देर हवा आने दें` : 'खिड़कियाँ ज़्यादातर बंद रखें; दिन में एक-दो बार थोड़ी देर हवा आने दें',
      ),
      why: t(
        'Outdoor air is heavily polluted, but a sealed home builds up moisture, CO₂ and cooking fumes. Short airing at the cleanest hour balances both.',
        'बाहर की हवा बहुत प्रदूषित है, लेकिन पूरी तरह बंद घर में नमी, CO₂ और खाना पकाने का धुआँ जमा होता है। सबसे साफ़ समय पर थोड़ी देर हवा देना दोनों में संतुलन रखता है।',
      ),
      tradeoff: t('Do not seal rooms completely for days.', 'कमरों को कई दिनों तक पूरी तरह बंद न रखें।'),
    });
  } else {
    recs.push({
      id: 'vent-normal',
      category: 'indoor',
      priority: 2,
      title: t('Ventilate normally, ideally in the afternoon', 'सामान्य रूप से हवा आने दें, बेहतर है दोपहर में'),
      why: t('Outdoor air is in a lower category, so fresh air helps clear indoor fumes and moisture.', 'बाहर की हवा निचली श्रेणी में है, इसलिए ताज़ी हवा घर के धुएँ और नमी को साफ़ करने में मदद करती है।'),
    });
  }

  recs.push({
    id: 'indoor-cooking',
    category: 'indoor',
    priority: 2,
    title: t('Use the exhaust fan or open the kitchen window while cooking', 'खाना पकाते समय एग्ज़ॉस्ट फ़ैन चलाएँ या रसोई की खिड़की खोलें'),
    why: t('Frying and tadka release fine particles that can exceed outdoor levels for a while.', 'तलने और तड़के से बारीक कण निकलते हैं जो कुछ समय के लिए बाहर से भी ज़्यादा हो सकते हैं।'),
  });

  if (profile.cookingFuel === 'biomass' || profile.cookingFuel === 'kerosene') {
    recs.push({
      id: 'indoor-fuel',
      category: 'safety',
      priority: 1,
      title: t('Cook with the door and window open, and move to LPG if you can', 'दरवाज़ा और खिड़की खोलकर खाना पकाएँ, और संभव हो तो LPG अपनाएँ'),
      why: t('Wood, dung and kerosene smoke is one of the largest indoor pollution sources. PM Ujjwala Yojana may help with an LPG connection.', 'लकड़ी, उपले और केरोसिन का धुआँ घर के अंदर प्रदूषण का सबसे बड़ा स्रोत है। प्रधानमंत्री उज्ज्वला योजना से LPG कनेक्शन में मदद मिल सकती है।'),
    });
  }

  if (profile.heating === 'coal_wood' || profile.heating === 'gas') {
    recs.push({
      id: 'indoor-co-safety',
      category: 'safety',
      priority: 1,
      title: t('Never use an angithi, coal or gas heater in a closed room', 'बंद कमरे में अंगीठी, कोयला या गैस हीटर कभी न जलाएँ'),
      why: t(
        'Burning fuel indoors produces carbon monoxide, which has no smell and can kill during sleep. Keep a window open and put it out before sleeping.',
        'घर के अंदर ईंधन जलाने से कार्बन मोनोऑक्साइड बनती है, जिसकी कोई गंध नहीं होती और सोते समय जान ले सकती है। खिड़की खुली रखें और सोने से पहले बुझा दें।',
      ),
    });
  }

  recs.push({
    id: 'indoor-cleaning',
    category: 'indoor',
    priority: 3,
    title: t('Wet-mop floors and wipe surfaces instead of dry sweeping', 'झाड़ू की जगह गीला पोछा लगाएँ और सतहें पोंछें'),
    why: t('Dry sweeping puts settled dust back into the air. Avoid incense and mosquito coils on smoggy days.', 'सूखी झाड़ू जमी धूल को फिर से हवा में उड़ा देती है। स्मॉग वाले दिनों में अगरबत्ती और मच्छर कॉइल से बचें।'),
  });

  if (!profile.hasPurifier && r >= 3) {
    recs.push(
      profile.budget === 'none' || profile.budget === 'low'
        ? {
            id: 'indoor-diy-purifier',
            category: 'indoor',
            priority: 2,
            title: t('Make a low-cost box-fan filter for one room', 'एक कमरे के लिए कम लागत वाला बॉक्स-फ़ैन फ़िल्टर बनाएँ'),
            why: t(
              'Tape a MERV-13 or HEPA-type filter to a table or box fan. Studies of these DIY units show large PM2.5 reductions in a closed room. Run it in the room where people sleep.',
              'टेबल या बॉक्स फ़ैन पर MERV-13 या HEPA-प्रकार का फ़िल्टर टेप करें। अध्ययनों में ऐसे घरेलू उपकरण बंद कमरे में PM2.5 काफ़ी घटाते हैं। इसे सोने वाले कमरे में चलाएँ।',
            ),
            tradeoff: t('About ₹1,000–2,000 for the filter. Less effective than a certified purifier.', 'फ़िल्टर लगभग ₹1,000–2,000 का। प्रमाणित प्यूरीफ़ायर से कम प्रभावी।'),
          }
        : {
            id: 'indoor-buy-purifier',
            category: 'indoor',
            priority: 2,
            title: t('Choose a purifier by its CADR, sized to your bedroom', 'प्यूरीफ़ायर उसके CADR के हिसाब से, अपने बेडरूम के आकार के अनुसार चुनें'),
            why: t('CADR in m³/h should be at least 5 × the room volume. A true HEPA filter matters more than extra features. Avoid ionisers that make ozone.', 'CADR (m³/घंटा) कमरे के आयतन का कम से कम 5 गुना होना चाहिए। अतिरिक्त फ़ीचर से ज़्यादा असली HEPA फ़िल्टर मायने रखता है। ओज़ोन बनाने वाले आयोनाइज़र से बचें।'),
          },
    );
  }

  if (indoor?.co2 !== null && indoor?.co2 !== undefined && indoor.co2 > 1200) {
    recs.push({
      id: 'indoor-co2',
      category: 'indoor',
      priority: 1,
      title: t('Let fresh air in: CO₂ is building up indoors', 'ताज़ी हवा आने दें: घर में CO₂ बढ़ रही है'),
      why: t(`Your sensor shows ${indoor.co2} ppm CO₂. Above about 1,000 ppm, rooms feel stuffy and people get drowsy.`, `आपका सेंसर ${indoor.co2} ppm CO₂ दिखा रहा है। लगभग 1,000 ppm से ऊपर कमरा भारी लगता है और नींद आती है।`),
    });
  }
  if (indoor?.humidity !== null && indoor?.humidity !== undefined && indoor.humidity > 65) {
    recs.push({
      id: 'indoor-damp',
      category: 'indoor',
      priority: 2,
      title: t('Reduce dampness to prevent mould', 'फफूंदी से बचने के लिए नमी कम करें'),
      why: t(`Indoor humidity is ${indoor.humidity}%. Dry clothes outside or near a window and air the bathroom after use.`, `घर की नमी ${indoor.humidity}% है। कपड़े बाहर या खिड़की के पास सुखाएँ और नहाने के बाद बाथरूम में हवा आने दें।`),
    });
  }

  return {
    agent: 'indoor',
    status: indoor ? 'success' : 'partial',
    summary: recs[0]!.title,
    recommendations: recs,
    evidence: [...evidence, ...(env ? envEvidence(env).slice(0, 2) : [])],
    limitations,
  };
}

// ── Mobility ─────────────────────────────────────────────────────────────────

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

// ── Sustainability ───────────────────────────────────────────────────────────

export function sustainabilityAgent({ profile }: AgentContext): AgentFinding {
  const cooker = calculateImpact({ key: 'pressure_cooker', meals: 14 });
  const power = calculateImpact({ key: 'save_electricity', kwh: 30 });
  const recs: Recommendation[] = [
    {
      id: 'sus-no-burning',
      category: 'sustainability',
      priority: 1,
      title: t('Do not burn leaves, garbage or plastic, and ask neighbours not to', 'पत्ते, कचरा या प्लास्टिक न जलाएँ, और पड़ोसियों से भी कहें'),
      why: t('Open burning sends smoke straight into the air your street breathes. Compost leaves or hand waste to the municipal collector.', 'खुले में जलाने से धुआँ सीधे आपकी गली की हवा में जाता है। पत्तों की खाद बनाएँ या कचरा नगरपालिका को दें।'),
      impact: calculateImpact({ key: 'no_burning', occasions: 1 }),
    },
    {
      id: 'sus-pressure-cooker',
      category: 'sustainability',
      priority: 2,
      title: t('Cook dal and rice in a pressure cooker', 'दाल और चावल प्रेशर कुकर में पकाएँ'),
      why: t(`Over 14 meals this saves about ${cooker.co2eKg} kg CO₂e and ₹${cooker.savingsInr} in LPG, and means less time with the stove on.`, `14 बार खाना पकाने में लगभग ${cooker.co2eKg} किग्रा CO₂e और ₹${cooker.savingsInr} की LPG बचती है, और चूल्हा कम देर जलता है।`),
      impact: cooker,
    },
    {
      id: 'sus-electricity',
      category: 'sustainability',
      priority: 3,
      title: t('Cut 1 kWh a day: LED bulbs, fans over AC, geyser on a timer', 'रोज़ 1 kWh बचाएँ: LED बल्ब, एसी की जगह पंखा, गीज़र टाइमर पर'),
      why: t(`Most Indian electricity comes from coal. Saving 30 kWh in a month avoids about ${power.co2eKg} kg CO₂e and ₹${power.savingsInr}.`, `भारत की ज़्यादातर बिजली कोयले से बनती है। महीने में 30 kWh बचाने से लगभग ${power.co2eKg} किग्रा CO₂e और ₹${power.savingsInr} बचते हैं।`),
      impact: power,
    },
    {
      id: 'sus-errands',
      category: 'sustainability',
      priority: 3,
      title: t('Combine errands into one trip, or buy from shops within walking distance', 'सारे काम एक ही चक्कर में निपटाएँ, या पैदल दूरी की दुकानों से खरीदें'),
      why: t('Fewer short car trips means less cold-engine exhaust, which is the dirtiest part of a drive.', 'कम छोटे चक्कर का मतलब है ठंडे इंजन का कम धुआँ, जो सफ़र का सबसे गंदा हिस्सा होता है।'),
    },
  ];
  if (profile.heating === 'electric') {
    recs.push({
      id: 'sus-heater',
      category: 'sustainability',
      priority: 3,
      title: t('Heat one room, not the whole home, and use the heater thermostat', 'पूरे घर की जगह एक कमरा गरम करें, और हीटर का थर्मोस्टेट इस्तेमाल करें'),
      why: t('Room heaters use 1–2 kWh per hour. Warm clothing and closing doors to unused rooms cut both bills and power-plant emissions.', 'रूम हीटर हर घंटे 1–2 kWh बिजली लेते हैं। गरम कपड़े और खाली कमरों के दरवाज़े बंद रखने से बिल और बिजलीघर का प्रदूषण दोनों घटते हैं।'),
    });
  }
  return {
    agent: 'sustainability',
    status: 'success',
    summary: recs[0]!.title,
    recommendations: recs,
    evidence: [],
    limitations: ['CO₂e estimates measure climate impact. They do not mean your local AQI will change.'],
  };
}

// ── Impact ───────────────────────────────────────────────────────────────────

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

// ── Community ────────────────────────────────────────────────────────────────

export function communityAgent({ env }: AgentContext): AgentFinding {
  const r = rank(env?.aqi.category);
  const recs: Recommendation[] = [
    {
      id: 'com-report',
      category: 'community',
      priority: 1,
      title: t('Report open burning or uncovered construction dust', 'खुले में जलाने या बिना ढके निर्माण की धूल की शिकायत करें'),
      why: t('Use the Community tab to log it for your neighbourhood, and the Sameer app or your city’s helpline to alert the pollution control board.', 'अपने मोहल्ले के लिए कम्युनिटी टैब में दर्ज करें, और प्रदूषण नियंत्रण बोर्ड को बताने के लिए समीर ऐप या शहर की हेल्पलाइन का उपयोग करें।'),
    },
    {
      id: 'com-no-idling',
      category: 'community',
      priority: 2,
      title: t('Start a no-idling drive at school gates', 'स्कूल गेट पर इंजन बंद रखने का अभियान शुरू करें'),
      why: t('Parents waiting with engines running put exhaust right where children breathe.', 'इंजन चालू रखकर इंतज़ार करने वाले माता-पिता बच्चों की सांस वाली जगह पर ही धुआँ छोड़ते हैं।'),
    },
    {
      id: 'com-leaf-compost',
      category: 'community',
      priority: 2,
      title: t('Set up a shared leaf-compost pit with your RWA', 'अपनी RWA के साथ पत्तों की साझा खाद का गड्ढा बनाएँ'),
      why: t('Gives guards and gardeners an alternative to burning leaves in winter.', 'सर्दियों में चौकीदारों और मालियों को पत्ते जलाने का विकल्प मिलता है।'),
    },
  ];
  if (r >= 3) {
    recs.push({
      id: 'com-heaters',
      category: 'community',
      priority: 1,
      title: t('Give night guards an electric heater instead of a wood fire', 'रात के चौकीदारों को लकड़ी की आग की जगह बिजली का हीटर दें'),
      why: t('Guards burn whatever they find to keep warm, which adds smoke at night when the air is most still.', 'चौकीदार गर्म रहने के लिए जो मिले जला देते हैं, जिससे रात में धुआँ बढ़ता है जब हवा सबसे स्थिर होती है।'),
    });
  }
  return { agent: 'community', status: 'success', summary: recs[0]!.title, recommendations: recs, evidence: [], limitations: ['Community reports are unverified until a coordinator reviews them.'] };
}
