/** Animated city skyline whose haze, sky colour and sun reflect how polluted the air is. */
import { useEffect, useMemo, useState } from 'preact/hooks';

/** Linear blend between two hex colours. */
function mix(a: string, b: string, t: number): string {
  const pa = a.match(/\w\w/g)!.map((h) => parseInt(h, 16));
  const pb = b.match(/\w\w/g)!.map((h) => parseInt(h, 16));
  return `#${pa.map((v, i) => Math.round(v + (pb[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** Deterministic pseudo-random so the skyline is the same on every render. */
function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function buildingsPath(seed: number, base: number, minH: number, maxH: number, minW: number, maxW: number): string {
  const r = rand(seed);
  let x = -20;
  let d = `M-20 400 `;
  while (x < 1240) {
    const w = minW + r() * (maxW - minW);
    const h = minH + r() * (maxH - minH);
    const top = base - h;
    d += `L${x.toFixed(0)} ${top.toFixed(0)} `;
    // Occasional water tank or antenna, common on Indian rooftops.
    if (r() > 0.7) {
      const tx = x + w * 0.3;
      d += `L${tx.toFixed(0)} ${top.toFixed(0)} L${tx.toFixed(0)} ${(top - 10).toFixed(0)} L${(tx + 12).toFixed(0)} ${(top - 10).toFixed(0)} L${(tx + 12).toFixed(0)} ${top.toFixed(0)} `;
    }
    d += `L${(x + w).toFixed(0)} ${top.toFixed(0)} `;
    x += w + r() * 6;
    d += `L${x.toFixed(0)} ${top.toFixed(0)} L${x.toFixed(0)} ${(base - (minH + r() * (maxH - minH))).toFixed(0)} `;
  }
  return `${d}L1240 400 Z`;
}

interface Props {
  /** 0 = clear sky, 1 = severe smog. */
  haze: number;
}

export function Skyline({ haze }: Props) {
  // Start clear and let the smog settle in once, on first load.
  const [h, setH] = useState(0);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    // A timer (not rAF) so the haze still applies when the tab starts in the background.
    const id = setTimeout(() => setH(haze), 60);
    const done = setTimeout(() => setSettled(true), 1500);
    return () => {
      clearTimeout(id);
      clearTimeout(done);
    };
  }, [haze]);

  const far = useMemo(() => buildingsPath(7, 330, 60, 150, 26, 60), []);
  const mid = useMemo(() => buildingsPath(19, 360, 40, 120, 34, 80), []);
  const particles = useMemo(() => {
    const r = rand(42);
    return Array.from({ length: 36 }, (_, i) => ({ x: r() * 1200, y: 40 + r() * 300, rad: 1.5 + r() * 3.5, d: 6 + r() * 10, i }));
  }, []);

  const skyTop = mix('2f6fa6', '6e6253', h);
  const skyBottom = mix('a9d4f0', 'c7b28f', h);
  const sun = mix('ffd45c', 'e6a15a', h);
  const farFill = mix('7fa7c9', 'a89b84', h);
  const midFill = mix('41698f', '7d705e', h);
  const nearFill = mix('14233b', '2c2a2a', h * 0.6);
  const visible = Math.round(h * particles.length);
  // Slow on the first settle, quick afterwards so scrubbing feels direct.
  const dur = settled ? '0.35s' : '1.4s';
  const transition = `fill ${dur} ease, opacity ${dur} ease, stop-color ${dur} ease`;

  return (
    <svg viewBox="0 0 1200 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: skyTop, transition }} />
          <stop offset="1" style={{ stopColor: skyBottom, transition }} />
        </linearGradient>
        <filter id="sunblur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={2 + h * 14} />
        </filter>
        <linearGradient id="smog" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#b9a585" stop-opacity="0" />
          <stop offset="0.6" stop-color="#b9a585" stop-opacity="0.75" />
          <stop offset="1" stop-color="#b9a585" stop-opacity="0.95" />
        </linearGradient>
      </defs>

      <rect width="1200" height="400" fill="url(#sky)" />
      <circle cx="930" cy="110" r={44 + h * 10} style={{ fill: sun, opacity: 1 - h * 0.6, transition }} filter="url(#sunblur)" />

      <path d={far} style={{ fill: farFill, transition }} />
      <rect y="120" width="1200" height="280" fill="url(#smog)" style={{ opacity: h * 0.75, transition }} />

      <path d={mid} style={{ fill: midFill, transition }} />
      {/* Landmark silhouettes: a dome with minarets and a memorial arch. */}
      <g style={{ fill: midFill, transition }}>
        <path d="M250 360 V292 H262 V268 Q290 222 318 268 V292 H330 V360 Z" />
        <rect x="238" y="250" width="8" height="110" />
        <rect x="334" y="250" width="8" height="110" />
        <path d="M236 250 L242 236 L248 250 Z M332 250 L338 236 L344 250 Z" />
        <path d="M760 360 V286 H852 V360 H832 V318 Q806 292 780 318 V360 Z" />
        <rect x="752" y="276" width="108" height="10" />
      </g>
      <rect y="200" width="1200" height="200" fill="url(#smog)" style={{ opacity: h * 0.55, transition }} />

      {/* Metro viaduct with a train, the city's cleaner way to move. */}
      <g style={{ fill: nearFill, transition }}>
        <rect x="0" y="352" width="1200" height="8" />
        {Array.from({ length: 13 }, (_, i) => (
          <rect key={i} x={i * 96 + 20} y="360" width="10" height="40" />
        ))}
        <rect class="train" x="120" y="334" width="190" height="18" rx="6" />
      </g>
      <rect x="0" y="384" width="1200" height="16" style={{ fill: nearFill, transition }} />

      <g class="particles">
        {particles.map((p) => (
          <circle
            key={p.i}
            cx={p.x}
            cy={p.y}
            r={p.rad}
            fill="#e9dcc4"
            style={{ opacity: p.i < visible ? 0.55 : 0, transition: 'opacity 0.8s ease', animationDuration: `${p.d}s`, animationDelay: `${-p.i * 0.7}s` }}
          />
        ))}
      </g>
    </svg>
  );
}
