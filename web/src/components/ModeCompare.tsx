/** Table comparing travel modes by time, CO₂e and cost, and smog breathed, highlighting today's best pick. */
import { modeLabel, tr } from '../lib/i18n.ts';
import type { ModeOption } from '../lib/types.ts';

/** Bars grow in from zero when a comparison loads, so the differences read at a glance. */
export function ModeCompare({ options }: { options: ModeOption[] }) {
  const maxTime = Math.max(...options.map((o) => o.durationMin), 1);
  const maxCo2 = Math.max(...options.map((o) => o.co2eKg), 0.01);
  const maxExp = Math.max(...options.map((o) => o.exposureIndex ?? 0), 1);
  return (
    <div class="modes" role="table" aria-label={tr('travel_title')}>
      <div class="modes-head" role="row">
        <span role="columnheader">{tr('usual_mode').split(' ')[0]}</span>
        <span role="columnheader">{tr('time')}</span>
        <span role="columnheader">{tr('emissions')}</span>
        <span role="columnheader">{tr('exposure')}</span>
      </div>
      {options.map((o) => (
        <div class="mode-row" role="row" key={o.mode} data-pick={String(o.recommendedForToday)} title={o.note}>
          <span class="mode-name" role="cell">
            {modeLabel(o.mode)}
            {o.recommendedForToday && <span class="pill pill-ok">{tr('pick_today')}</span>}
          </span>
          <Meter role="cell" pct={(o.durationMin / maxTime) * 100} text={`${o.durationMin} min${o.source === 'estimate' ? '*' : ''}`} color="var(--ink-soft)" />
          <Meter role="cell" pct={(o.co2eKg / maxCo2) * 100} text={`${o.co2eKg} kg, ₹${o.costInr}`} color="var(--teal)" />
          <Meter role="cell" pct={((o.exposureIndex ?? 0) / maxExp) * 100} text={o.exposureIndex === null ? '—' : String(o.exposureIndex)} color="var(--aqi-poor)" />
        </div>
      ))}
    </div>
  );
}

function Meter({ pct, text, color, role }: { pct: number; text: string; color: string; role: "cell" }) {
  return (
    <span class="meter" role={role}>
      <span>{text}</span>
      <span class="meter-track" aria-hidden="true">
        <span class="meter-fill grow-x" style={{ display: 'block', '--pct': `${Math.max(3, pct)}%`, '--c': color }} />
      </span>
    </span>
  );
}
