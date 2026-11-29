/** Sustainability agent: lower-emission habits (no burning, pressure cooking, saving electricity, fewer car trips) with impact estimates. */

import { calculateImpact } from '../../lib/impact.ts';
import { t } from '../../lib/text.ts';
import type { AgentContext, AgentFinding, Recommendation } from '../types.ts';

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
