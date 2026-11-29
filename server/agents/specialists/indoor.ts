/** Indoor agent: ventilation timing, indoor pollution sources, DIY filtration, CO and damp safety. */

import { formatIstTime, t } from '../../lib/text.ts';
import type { AgentContext, AgentFinding, Evidence, Recommendation } from '../types.ts';
import { bestHour, envEvidence, rank } from './shared.ts';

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
