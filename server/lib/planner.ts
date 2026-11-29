/**
 * Daily planner: combines the exposure, indoor, mobility and sustainability agents with the forecast
 * to build a timed list of actions (school run, commute, airing the house, outdoor time, errands, cooking).
 */
import { bestHour, exposureAgent, indoorAgent, mobilityAgent, sustainabilityAgent } from '../agents/specialists.ts';
import { localise, type LocalisedRecommendation } from '../agents/orchestrator.ts';
import type { AgentContext, Recommendation } from '../agents/types.ts';
import { CATEGORY_LABEL, CATEGORY_RANK, formatIstTime, t, type Lang } from './text.ts';

export interface PlanItem {
  id: string;
  time: string;
  slot: 'morning' | 'midday' | 'evening' | 'night';
  /** Forecast hourly PM2.5 level for that hour, when known (not the official AQI). */
  forecastPm25: number | null;
  forecastCategory: string | null;
  recommendation: LocalisedRecommendation;
}

export interface DailyPlan {
  date: string;
  briefing: string;
  items: PlanItem[];
  limitations: string[];
}

function slotFor(time: string): PlanItem['slot'] {
  const h = Number(time.slice(0, 2));
  if (h < 11) return 'morning';
  if (h < 17) return 'midday';
  if (h < 21) return 'evening';
  return 'night';
}

function addMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const total = (h * 60 + m + minutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Builds a chronological plan from the specialist agents (blueprint US-021). */
export function buildDailyPlan(ctx: AgentContext, lang: Lang, now: Date = new Date()): DailyPlan {
  const { env, profile } = ctx;
  const items: PlanItem[] = [];
  const hourAt = (time: string) => {
    if (!env) return undefined;
    const hour = Number(time.slice(0, 2));
    return env.hourly.find((h) => h.kind === 'forecast' && Number(formatIstTime(h.time).slice(0, 2)) === hour);
  };
  const add = (time: string, rec: Recommendation | undefined) => {
    if (!rec || items.some((i) => i.id === rec.id)) return;
    const hour = hourAt(time);
    items.push({ id: rec.id, time, slot: slotFor(time), forecastPm25: hour?.pm25 ?? null, forecastCategory: hour?.hourlyCategory ?? null, recommendation: localise(rec, lang) });
  };

  const exposure = exposureAgent(ctx).recommendations;
  const indoor = indoorAgent(ctx).recommendations;
  const mobility = mobilityAgent(ctx).recommendations;
  const sustain = sustainabilityAgent(ctx).recommendations;
  const severe = env?.aqi.category ? CATEGORY_RANK[env.aqi.category] >= 3 : false;

  if (profile.schoolRun) {
    add('07:30', {
      id: 'plan-school-run',
      category: 'travel',
      priority: 1,
      title: t('School run: wait away from the gate traffic, engine off', 'स्कूल छोड़ते समय: गेट के ट्रैफ़िक से दूर, इंजन बंद रखकर इंतज़ार करें'),
      why: t(
        severe ? 'Morning winter air is often the most polluted of the day. A few metres from the road makes a difference.' : 'Exhaust is concentrated near idling vehicles at school gates.',
        severe ? 'सर्दियों में सुबह की हवा अक्सर दिन की सबसे प्रदूषित होती है। सड़क से कुछ मीटर दूर रहना भी फ़र्क डालता है।' : 'स्कूल गेट पर खड़े वाहनों के पास धुआँ ज़्यादा होता है।',
      ),
    });
  }

  if (profile.commuteMode !== 'none') add(addMinutes(profile.workStart, -40), mobility[0]);

  const ventilation = indoor.find((r) => r.id.startsWith('vent-'));
  const ventHour = env ? bestHour(env, 11, 17) : null;
  add(ventHour ? formatIstTime(ventHour.time) : '13:00', ventilation);

  const outdoorHour = env ? bestHour(env, 12, 18) : null;
  add(outdoorHour ? formatIstTime(outdoorHour.time) : '16:00', exposure[0]);
  add('16:30', sustain.find((r) => r.id === 'sus-errands'));
  add('19:00', indoor.find((r) => r.id === 'indoor-cooking'));
  add('19:30', sustain.find((r) => r.id === 'sus-pressure-cooker'));
  add('21:00', indoor.find((r) => r.id === 'indoor-co-safety') ?? sustain.find((r) => r.id === 'sus-no-burning'));
  if (profile.commuteMode !== 'none') add(addMinutes(profile.workEnd, 0), mobility.find((r) => r.id === 'travel-timing'));
  add('22:00', indoor.find((r) => r.id === 'indoor-diy-purifier' || r.id === 'indoor-buy-purifier'));

  items.sort((a, b) => a.time.localeCompare(b.time));

  let briefing: string;
  if (env?.aqi.aqi !== null && env?.aqi.aqi !== undefined && env.aqi.category) {
    const label = CATEGORY_LABEL[env.aqi.category][lang];
    const best = bestHour(env, 6, 22);
    briefing =
      lang === 'hi'
        ? `आज ${env.city.name_hi} में अनुमानित AQI ${env.aqi.aqi} (${label}) है।${best ? ` आज सबसे साफ़ हवा लगभग ${formatIstTime(best.time)} बजे रहने का अनुमान है।` : ''}`
        : `Today in ${env.city.name}, the estimated AQI is ${env.aqi.aqi} (${label}).${best ? ` The cleanest air today is forecast around ${formatIstTime(best.time)}.` : ''}`;
  } else {
    briefing = lang === 'hi' ? 'अभी वायु डेटा उपलब्ध नहीं है। नीचे सामान्य सलाह दी गई है।' : 'Air data is not available right now. The plan below is general guidance.';
  }

  return {
    date: new Date(now.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10),
    briefing,
    items,
    limitations: [
      ...(env?.dataQuality.limitations.slice(0, 2) ?? ['No current air quality data.']),
      'Changing your schedule reduces what you breathe in. It does not reduce pollution in the city.',
    ],
  };
}
