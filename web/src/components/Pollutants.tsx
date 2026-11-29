/** Pollutant list: level bars for each pollutant, with what it is and where it comes from on selection. */
import { useState } from 'preact/hooks';
import { catColor, categoryOf, POLLUTANT_ABOUT, POLLUTANT_NAME } from '../lib/aqi.ts';
import { tr } from '../lib/i18n.ts';
import { lang } from '../lib/store.ts';
import type { Pollutant, PollutantReading } from '../lib/types.ts';

/** Sub-index bars on a 0–500 scale, so pollutants with different units can be compared. */
export function Pollutants({ items, dominant }: { items: PollutantReading[]; dominant: Pollutant | null }) {
  const [open, setOpen] = useState<Pollutant | null>(dominant);
  const sorted = [...items].sort((a, b) => (b.subIndex ?? -1) - (a.subIndex ?? -1));
  return (
    <div class="pollutants">
      {sorted.map((p) => {
        const expanded = open === p.key;
        const cat = p.subIndex === null ? null : categoryOf(p.subIndex);
        return (
          <div key={p.key}>
            <button
              type="button"
              class="pollutant"
              aria-expanded={expanded}
              aria-controls={`pol-${p.key}`}
              onClick={() => setOpen(expanded ? null : p.key)}
            >
              <span class="pollutant-name">{POLLUTANT_NAME[p.key]}</span>
              <span class="pollutant-track" aria-hidden="true">
                {p.subIndex !== null && <span class="pollutant-fill" style={{ display: 'block', '--pct': `${Math.min(100, (p.subIndex / 500) * 100)}%`, '--c': catColor(cat) }} />}
              </span>
              <span class="pollutant-value">
                {p.averaged === null ? tr('not_available') : `${p.averaged} ${p.unit}`}
              </span>
            </button>
            {expanded && (
              <div id={`pol-${p.key}`} class="pollutant-detail">
                <p>{POLLUTANT_ABOUT[p.key][lang.value]}</p>
                <p class="xs muted mt-xs">
                  {p.averaging === '24h' ? tr('avg_24h') : tr('avg_8h')}
                  {p.subIndex !== null ? `, ${tr('sub_index')} ${p.subIndex}` : ''}
                  {p.latest !== null ? `. ${lang.value === 'hi' ? 'पिछला घंटा' : 'Latest hour'}: ${p.latest} ${p.unit}` : ''}
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
