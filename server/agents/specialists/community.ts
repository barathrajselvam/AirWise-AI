/** Community agent: neighbourhood actions such as reporting burning and organising clean-air drives. */

import { t } from '../../lib/text.ts';
import type { AgentContext, AgentFinding, Recommendation } from '../types.ts';
import { rank } from './shared.ts';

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
