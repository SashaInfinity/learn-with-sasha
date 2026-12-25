/**
 * MathDecor — the educational visual layer behind the landing hero.
 *
 * A grid paper backdrop plus floating mathematical elements (formulas,
 * geometric shapes, a π token, an axis plot) drawn as inline SVG so they
 * inherit the brand palette and stay crisp at any DPI. Each element drifts
 * on its own slow float loop; the whole layer sits behind the copy, the
 * character and the CTA (z-index below content), is pointer-transparent,
 * and collapses to a static, dimmed backdrop under prefers-reduced-motion.
 *
 * Positioned elements avoid the hero's centre column — that space belongs to
 * the 3D Sasha stage (see .lws-landing-anchor) so nothing competes with her.
 */
import { useEffect, useRef, useState } from 'react';

/** One floating element: inline SVG + a home position + a drift phase. */
interface DecorItem {
  id: string;
  /** Position as % of the hero (left, top). */
  left: number;
  top: number;
  /** Base rotation in degrees. */
  rotate?: number;
  /** Float loop duration (s) — varies per item so nothing syncs. */
  period?: number;
  /** Positive drift amplitude in px. */
  drift?: number;
  /** Entrance delay (ms) for the fade-in stagger. */
  delay?: number;
  /** Hide below this breakpoint (px) so mobile stays clean. */
  minW?: number;
  svg: React.ReactNode;
}

/* Formula glyphs rendered as SVG <text> — strokeless, palette-tinted. */
const F = (t: string, size = 34) => (
  <text
    x="50%"
    y="50%"
    textAnchor="middle"
    dominantBaseline="central"
    fontFamily="'Manrope', sans-serif"
    fontSize={size}
    fontWeight={700}
    fill="currentColor"
  >
    {t}
  </text>
);

const ITEMS: DecorItem[] = [
  {
    id: 'pythagoras',
    left: 6,
    top: 16,
    rotate: -8,
    period: 11,
    delay: 200,
    minW: 1024,
    svg: (
      <svg viewBox="0 0 160 60" className="lws-decor-svg">
        {F('a² + b² = c²', 26)}
      </svg>
    ),
  },
  {
    id: 'pi',
    left: 14,
    top: 62,
    rotate: 10,
    period: 9,
    delay: 350,
    minW: 1024,
    svg: (
      <svg viewBox="0 0 60 60" className="lws-decor-svg">
        {F('π', 40)}
      </svg>
    ),
  },
  {
    id: 'triangle',
    left: 3,
    top: 38,
    rotate: -4,
    period: 13,
    delay: 500,
    minW: 1280,
    svg: (
      <svg viewBox="0 0 80 70" className="lws-decor-svg">
        <polygon
          points="12,58 68,58 12,12"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
          opacity="0.75"
        />
        <rect
          x="12"
          y="44"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          opacity="0.5"
        />
      </svg>
    ),
  },
  {
    id: 'sin',
    left: 88,
    top: 14,
    rotate: 6,
    period: 10,
    delay: 300,
    minW: 1024,
    svg: (
      <svg viewBox="0 0 170 60" className="lws-decor-svg">
        {F('sin θ = O / H', 24)}
      </svg>
    ),
  },
  {
    id: 'circle',
    left: 93,
    top: 42,
    rotate: 0,
    period: 14,
    delay: 450,
    minW: 1280,
    svg: (
      <svg viewBox="0 0 80 80" className="lws-decor-svg">
        <circle
          cx="40"
          cy="40"
          r="28"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          opacity="0.75"
        />
        <line
          x1="40"
          y1="40"
          x2="62"
          y2="26"
          stroke="currentColor"
          strokeWidth="2"
          opacity="0.6"
        />
        <circle cx="40" cy="40" r="2.5" fill="currentColor" opacity="0.6" />
      </svg>
    ),
  },
  {
    id: 'sine-wave',
    left: 82,
    top: 66,
    rotate: -3,
    period: 12,
    delay: 600,
    minW: 1280,
    svg: (
      <svg viewBox="0 0 140 50" className="lws-decor-svg">
        <path
          d="M8 25 Q 22 4, 36 25 T 64 25 T 92 25 T 120 25"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.75"
        />
      </svg>
    ),
  },
  {
    id: 'sum',
    left: 24,
    top: 8,
    rotate: -6,
    period: 15,
    delay: 700,
    minW: 1440,
    svg: (
      <svg viewBox="0 0 60 60" className="lws-decor-svg">
        {F('∑', 38)}
      </svg>
    ),
  },
  {
    id: 'formula-right',
    left: 72,
    top: 6,
    rotate: 4,
    period: 16,
    delay: 800,
    minW: 1440,
    svg: (
      <svg viewBox="0 0 150 56" className="lws-decor-svg">
        {F('x = (−b ± √Δ) / 2a', 20)}
      </svg>
    ),
  },
];

export default function MathDecor() {
  const [reduced, setReduced] = useState(false);
  const [wide, setWide] = useState(() =>
    typeof window === 'undefined' ? 1280 : window.innerWidth,
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    const onResize = () => setWide(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => {
      mq.removeEventListener('change', apply);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  const layerRef = useRef<HTMLDivElement | null>(null);

  // Gentle parallax: the layer shifts a few px opposite the pointer —
  // interactive without stealing clicks (pointer-events: none).
  useEffect(() => {
    if (reduced) return;
    const el = layerRef.current;
    if (!el) return;
    const onMove = (e: MouseEvent) => {
      const dx = (e.clientX / window.innerWidth - 0.5) * -10;
      const dy = (e.clientY / window.innerHeight - 0.5) * -6;
      el.style.setProperty('--lws-decor-px', `${dx}px`);
      el.style.setProperty('--lws-decor-py', `${dy}px`);
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [reduced]);

  const visible = ITEMS.filter((it) => !it.minW || wide >= it.minW);

  return (
    <div ref={layerRef} className="lws-mathdecor" aria-hidden>
      {/* Grid-paper backdrop: faint graph lines behind the whole hero. */}
      <div className="lws-mathdecor-grid" />
      {/* Floating educational elements. */}
      {visible.map((it) => (
        <span
          key={it.id}
          className={`lws-mathdecor-item${reduced ? ' is-static' : ''}`}
          style={
            {
              left: `${it.left}%`,
              top: `${it.top}%`,
              '--lws-decor-period': `${it.period ?? 12}s`,
              '--lws-decor-drift': `${it.drift ?? 10}px`,
              '--lws-decor-rot': `${it.rotate ?? 0}deg`,
              animationDelay: `${it.delay ?? 0}ms`,
            } as React.CSSProperties
          }
        >
          {it.svg}
        </span>
      ))}
    </div>
  );
}
