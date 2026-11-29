/** Exposure agent: whether to move outdoor play and exercise indoors, and mask advice, weighted for children, older adults and sensitive members. */

import { CATEGORY_LABEL, formatIstTime, t } from '../../lib/text.ts';
import type { AgentContext, AgentFinding, Recommendation } from '../types.ts';
import { bestHour, envEvidence, noData, rank } from './shared.ts';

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
