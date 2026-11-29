/**
 * Forecast scrubber: a native range input over past and forecast hours, so it works with keyboard
 * and screen readers; it announces the hour and PM2.5 as you move.
 */
import { catColor } from '../lib/aqi.ts';
import { catLabel, formatIst, tr } from '../lib/i18n.ts';
import type { HourPoint } from '../lib/types.ts';

interface Props {
  hours: HourPoint[];
  index: number;
  nowIndex: number;
  onChange: (index: number) => void;
}

/**
 * Hour-by-hour scrubber. Dragging moves through past and forecast hours and the skyline
 * haze follows, so people can see when the air is cleaner, not just read numbers.
 */
export function Scrubber({ hours, index, nowIndex, onChange }: Props) {
  if (!hours.length) return null;
  const max = Math.max(...hours.map((h) => h.pm25 ?? 0), 60);
  const current = hours[index] ?? hours[nowIndex]!;
  const relative = index === nowIndex ? tr('scrub_now') : current.kind === 'forecast' ? tr('scrub_forecast') : tr('scrub_past');
  const valueText = current.pm25 === null
    ? `${formatIst(current.time)}: ${tr('not_available')}`
    : `${formatIst(current.time)}, ${relative}: PM2.5 ${current.pm25} µg/m³, ${current.hourlyCategory ? catLabel(current.hourlyCategory) : ''}`;

  return (
    <div class="scrubber">
      <div class="scrubber-card">
        <div class="scrubber-read" aria-live="polite">
          <span>
            <strong>{formatIst(current.time)}</strong> <span class="muted small">{relative}</span>
          </span>
          <span class="cat" style={{ '--c': catColor(current.hourlyCategory) }}>
            {current.pm25 === null ? tr('not_available') : `${current.pm25} µg/m³ ${tr('scrub_level')}`}
          </span>
        </div>
        <div class="bars" aria-hidden="true">
          {hours.map((h, i) => (
            <span
              key={h.time}
              data-kind={h.kind}
              data-active={String(i === index)}
              style={{ height: `${Math.max(4, ((h.pm25 ?? 0) / max) * 100)}%`, '--c': catColor(h.hourlyCategory) }}
            />
          ))}
        </div>
        <label class="xs muted" for="hour-scrubber">
          {tr('scrub_hint')}
        </label>
        <input
          id="hour-scrubber"
          type="range"
          min={0}
          max={hours.length - 1}
          step={1}
          value={index}
          aria-valuetext={valueText}
          onInput={(e) => onChange(Number((e.target as HTMLInputElement).value))}
        />
        <div class="scrubber-legend">
          <span>{tr('scrub_past')}</span>
          <span aria-hidden="true">{tr('scrub_now')}</span>
          <span>{tr('scrub_forecast')}</span>
        </div>
      </div>
    </div>
  );
}
