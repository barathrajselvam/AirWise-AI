/**
 * Window visualisation: shows smog and cooking-fume particles moving in or out as windows are
 * opened or closed, so the ventilation trade-off is easy to see.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { tr } from '../lib/i18n.ts';
import { lang } from '../lib/store.ts';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'smog' | 'fume';
}

const WALL_X = 220;
const WIN_TOP = 90;
const WIN_BOTTOM = 220;
const W = 600;
const H = 300;

interface Props {
  /** 0 = clean outdoor air, 1 = severe. */
  outdoorLevel: number;
  open: boolean;
  onToggle: (open: boolean) => void;
  caption: string;
}

/**
 * A small particle simulation: smog outside, cooking fumes inside. Opening the window
 * lets both move through, so people can see the trade-off behind ventilation advice.
 */
export function WindowViz({ outdoorLevel, open, onToggle, caption }: Props) {
  const [particles, setParticles] = useState<Particle[]>([]);
  const state = useRef<Particle[]>([]);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const smogCount = Math.round(8 + outdoorLevel * 52);
    state.current = Array.from({ length: smogCount }, () => ({
      x: Math.random() * (WALL_X - 20) + 5,
      y: Math.random() * (H - 40) + 10,
      vx: (Math.random() - 0.5) * 1.2,
      vy: (Math.random() - 0.5) * 1.2,
      kind: 'smog' as const,
    }));
    if (reduce) {
      setParticles([...state.current]);
      return;
    }
    let frame = 0;
    let raf = 0;
    const tick = () => {
      frame++;
      const isOpen = openRef.current;
      // The stove keeps adding fumes indoors.
      if (frame % 14 === 0 && state.current.filter((p) => p.kind === 'fume').length < 40) {
        state.current.push({ x: 470 + Math.random() * 30, y: 238, vx: (Math.random() - 0.5) * 0.6, vy: -0.8 - Math.random() * 0.6, kind: 'fume' });
      }
      for (const p of state.current) {
        p.vx += (Math.random() - 0.5) * 0.25;
        p.vy += (Math.random() - 0.5) * 0.25;
        if (p.kind === 'fume') p.vy -= 0.01;
        // Open window: a gentle cross-draught pulls indoor air out and outdoor air in.
        if (isOpen && p.y > WIN_TOP && p.y < WIN_BOTTOM) p.vx += p.kind === 'fume' ? -0.05 : 0.03;
        p.vx = Math.max(-1.6, Math.min(1.6, p.vx));
        p.vy = Math.max(-1.6, Math.min(1.6, p.vy));
        const nx = p.x + p.vx;
        const ny = p.y + p.vy;
        const crossing = (p.x < WALL_X) !== (nx < WALL_X);
        const throughWindow = isOpen && ny > WIN_TOP && ny < WIN_BOTTOM;
        if (crossing && !throughWindow) p.vx *= -1;
        else p.x = nx;
        if (ny < 8 || ny > H - 12) p.vy *= -1;
        else p.y = ny;
        if (p.x < 4 || p.x > W - 4) p.vx *= -1;
      }
      // Fumes that drift far outside disperse.
      state.current = state.current.filter((p) => !(p.kind === 'fume' && p.x < 60));
      if (frame % 2 === 0) setParticles(state.current.map((p) => ({ ...p })));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [outdoorLevel]);

  const inside = particles.filter((p) => p.x > WALL_X);
  const smogInside = inside.filter((p) => p.kind === 'smog').length;
  const fumesInside = inside.filter((p) => p.kind === 'fume').length;

  return (
    <div class="window-viz">
      <div class="chips" role="group" aria-label={tr('window_toggle')}>
        <button type="button" class="chip" aria-pressed={!open} onClick={() => onToggle(false)}>
          {tr('windows_closed')}
        </button>
        <button type="button" class="chip" aria-pressed={open} onClick={() => onToggle(true)}>
          {tr('windows_open')}
        </button>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${caption} ${tr('outdoor')}: ${particles.length - inside.length}, ${tr('indoor')}: ${inside.length}.`}>
        <rect x="0" y="0" width={WALL_X} height={H} fill="#c7b28f" opacity={0.25 + outdoorLevel * 0.5} />
        <rect x={WALL_X} y="0" width={W - WALL_X} height={H} fill="var(--paper)" />
        {/* Wall with window */}
        <rect x={WALL_X - 6} y="0" width="12" height={WIN_TOP} fill="var(--ink)" />
        <rect x={WALL_X - 6} y={WIN_BOTTOM} width="12" height={H - WIN_BOTTOM} fill="var(--ink)" />
        <rect
          x={WALL_X - 4}
          y={WIN_TOP}
          width="8"
          height={WIN_BOTTOM - WIN_TOP}
          fill="#a9d4f0"
          style={{ transformOrigin: `${WALL_X}px ${WIN_TOP}px`, transform: open ? 'scaleY(0.08)' : 'scaleY(1)', transition: 'transform 0.5s ease' }}
        />
        {/* Stove */}
        <rect x="455" y="250" width="70" height="40" rx="4" fill="var(--ink-soft)" />
        <path d="M468 250 h44" stroke="var(--marigold)" stroke-width="4" stroke-linecap="round" />
        {particles.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={p.kind === 'smog' ? 3.4 : 2.8} fill={p.kind === 'smog' ? '#7a6a52' : '#6d8db0'} opacity="0.8" />
        ))}
        <text x="12" y="30" font-size="22" fill="var(--ink)" font-weight="600">{tr('outdoor')}</text>
        <text x={W - 12} y="30" font-size="22" fill="var(--ink)" font-weight="600" text-anchor="end">{tr('indoor')}</text>
      </svg>
      <div class="row small">
        <span class="cat" style={{ '--c': '#7a6a52' }}>{lang.value === 'hi' ? 'अंदर आया स्मॉग' : 'Smog indoors'}: {smogInside}</span>
        <span class="cat" style={{ '--c': '#6d8db0' }}>{lang.value === 'hi' ? 'अंदर खाना पकाने का धुआँ' : 'Cooking fumes indoors'}: {fumesInside}</span>
      </div>
      <p class="small muted">{caption}</p>
    </div>
  );
}
