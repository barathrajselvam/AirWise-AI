/** Forecast agent: the 6-hour trend (worse, better or similar) and the cleanest and dirtiest hours in the next 24. */

import { formatIstTime, t } from '../../lib/text.ts';
import type { AgentContext, AgentFinding } from '../types.ts';
import { forecastHours, lower, noData } from './shared.ts';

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
