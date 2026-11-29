/** A jar that fills with bubbles as estimated CO₂e savings grow, against a 50 kg monthly goal line. */
import { useEffect, useRef, useState } from 'preact/hooks';

/** Counts up to the new value so a logged action visibly adds to the total. */
export function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = from.current;
    if (reduce || start === target) {
      setValue(target);
      from.current = target;
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      const eased = 1 - (1 - k) ** 3;
      setValue(start + (target - start) * eased);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

/**
 * A jar that fills with CO₂e "bubbles". Each bubble is 1 kg avoided; the fill line is
 * relative to a 50 kg monthly goal. Decorative; the numbers beside it carry the meaning.
 */
export function ImpactJar({ co2eKg, pulseKey }: { co2eKg: number; pulseKey: number }) {
  const goal = 50;
  const fill = Math.min(1, co2eKg / goal);
  const bubbles = Math.min(40, Math.floor(co2eKg));
  const top = 40;
  const bottom = 230;
  const level = bottom - (bottom - top) * fill;
  return (
    <svg class="jar" viewBox="0 0 200 250" aria-hidden="true">
      <defs>
        <clipPath id="jar-clip">
          <path d="M40 40 h120 v170 a20 20 0 0 1 -20 20 h-80 a20 20 0 0 1 -20 -20 Z" />
        </clipPath>
      </defs>
      <g clip-path="url(#jar-clip)">
        <rect x="0" y={level} width="200" height={250 - level} fill="var(--teal-wash)" style={{ transition: 'y 0.9s cubic-bezier(0.2,0.8,0.2,1), height 0.9s cubic-bezier(0.2,0.8,0.2,1)' }} />
        {Array.from({ length: bubbles }, (_, i) => {
          const col = i % 6;
          const row = Math.floor(i / 6);
          return <circle key={`${pulseKey}-${i}`} class="bubble" cx={55 + col * 18 + (row % 2) * 8} cy={215 - row * 18} r="7" fill="var(--teal)" opacity="0.75" style={{ animationDelay: `${i * 0.03}s` }} />;
        })}
      </g>
      <path d="M40 40 h120 v170 a20 20 0 0 1 -20 20 h-80 a20 20 0 0 1 -20 -20 Z" fill="none" stroke="var(--ink-soft)" stroke-width="3" />
      <rect x="52" y="22" width="96" height="18" rx="5" fill="var(--ink-soft)" />
      <line x1="34" x2="166" y1={top} y2={top} stroke="var(--marigold)" stroke-dasharray="4 4" />
    </svg>
  );
}
