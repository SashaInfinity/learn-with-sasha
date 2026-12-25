/**
 * ClassroomDesignSystem — Reusable visual design system extending the
 * 3D Mathematical Classroom identity (#FF7A00, #E86500, #FFB15E, #FFFFFF,
 * #FFF8F0, #D9D9D9) across the lower homepage sections.
 *
 * Uses Cartesian grids, coordinate markings, Fibonacci graduations,
 * architectural corner brackets, and consistent elevation tokens.
 */
import type { ReactNode } from 'react';
import { motion, type MotionValue, useTransform } from 'motion/react';

export const CLASSROOM_COLORS = {
  primary: '#FF7A00',
  deep: '#E86500',
  highlight: '#FFB15E',
  white: '#FFFFFF',
  warmWhite: '#FFF8F0',
  neutral: '#D9D9D9',
  ink: '#3D2E22',
  inkMuted: '#4A382B',
} as const;

export const CLASSROOM_TYPOGRAPHY = {
  eyebrow: 'text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-[#FF7A00]',
  sectionHeading:
    'text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] leading-[1.12] text-[#3D2E22]',
  cardHeading: 'text-xl font-bold tracking-[-0.02em] leading-[1.25] text-[#3D2E22]',
  body: 'text-sm sm:text-base leading-[1.6] text-[#4A382B]',
  cardBody: 'text-sm leading-[1.6] text-[#4A382B]',
  primaryBtn:
    'group inline-flex items-center justify-center gap-2.5 rounded-full bg-[#FF7A00] px-8 py-4 text-sm font-bold tracking-[0.01em] text-[#FFFFFF] shadow-[0_10px_24px_-8px_rgba(255,122,0,0.52),inset_0_1px_0_rgba(255,255,255,0.28)] transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-[#E86500] hover:shadow-[0_14px_28px_-8px_rgba(232,101,0,0.55)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFFFF]',
} as const;

/**
 * Subtle Cartesian millimeter grid, architectural wall pilasters,
 * trigonometric/Fibonacci SVG curves, and deterministic numerical
 * particle formations matching the 3D classroom walls and floor.
 * Density tapers gently toward the lower sections for calm readability.
 */
const DETERMINISTIC_GLYPHS = [
  { x: '4.5%', y: '10%', text: '1', kind: 'num' },
  { x: '7.5%', y: '18%', text: 'π', kind: 'sym' },
  { x: '91%', y: '12%', text: '2', kind: 'num' },
  { x: '94%', y: '22%', text: '∑', kind: 'sym' },
  { x: '4%', y: '36%', text: '▪', kind: 'px' },
  { x: '6.5%', y: '44%', text: '3', kind: 'num' },
  { x: '93%', y: '42%', text: '5', kind: 'num' },
  { x: '95%', y: '50%', text: '+', kind: 'op' },
  { x: '5%', y: '62%', text: '8', kind: 'num' },
  { x: '92%', y: '68%', text: 'φ', kind: 'sym' },
  { x: '6%', y: '84%', text: '0', kind: 'num' },
  { x: '93%', y: '88%', text: '13', kind: 'num' },
] as const;

export function ClassroomBlueprintBackdrop({
  scrollProgress,
  reducedMotion = false,
}: {
  scrollProgress?: MotionValue<number>;
  reducedMotion?: boolean;
}) {
  const fallback = useTransform(() => 0);
  const curvesY = useTransform(scrollProgress ?? fallback, [0, 1], [16, -16]);
  const glyphsY = useTransform(scrollProgress ?? fallback, [0, 1], [24, -24]);
  const glyphsX = useTransform(scrollProgress ?? fallback, [0, 0.5, 1], [0, 8, 0]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Fine 32px Cartesian grid */}
      <div
        className="absolute inset-0 opacity-[0.42]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #D9D9D9 1px, transparent 1px), linear-gradient(to bottom, #D9D9D9 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          maskImage:
            'linear-gradient(to bottom, transparent 0%, black 10%, black 88%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, black 10%, black 88%, transparent 100%)',
        }}
      />
      {/* Major 160px golden-interval coordinate overlay (hidden on small mobile) */}
      <div
        className="hidden sm:block absolute inset-0 opacity-[0.22]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #FFB15E 1px, transparent 1px), linear-gradient(to bottom, #FFB15E 1px, transparent 1px)',
          backgroundSize: '160px 160px',
        }}
      />

      {/* Continuous architectural side pilaster rails echoing the 3D classroom walls */}
      <div className="mx-auto relative h-full w-full max-w-[1264px]">
        <div className="hidden lg:block absolute top-0 bottom-0 left-0 w-px bg-gradient-to-b from-transparent via-[#FFB15E]/45 to-transparent" />
        <div className="hidden lg:block absolute top-0 bottom-0 right-0 w-px bg-gradient-to-b from-transparent via-[#FFB15E]/45 to-transparent" />
      </div>

      {/* Background trigonometric & Fibonacci wall-inspired curves (reduced density on mobile) */}
      <motion.svg
        style={reducedMotion || !scrollProgress ? undefined : { y: curvesY }}
        viewBox="0 0 1200 1200"
        preserveAspectRatio="none"
        className="hidden sm:block absolute inset-0 h-full w-full opacity-[0.26]"
      >
        <path
          d="M 0 180 Q 300 90 600 180 T 1200 180"
          fill="none"
          stroke="#FFB15E"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />
        <path
          d="M 0 560 Q 300 650 600 560 T 1200 560"
          fill="none"
          stroke="#D9D9D9"
          strokeWidth="1.5"
        />
      </motion.svg>

      {/* Subtle deterministic numerical particle formations */}
      <motion.div
        style={reducedMotion || !scrollProgress ? undefined : { y: glyphsY, x: glyphsX }}
        className="hidden md:block absolute inset-0"
      >
        {DETERMINISTIC_GLYPHS.map((g) => (
          <span
            key={`${g.x}-${g.y}`}
            style={{ left: g.x, top: g.y }}
            className={`absolute font-mono text-[11px] font-bold select-none ${
              g.kind === 'px'
                ? 'text-[#FFB15E]/55'
                : g.kind === 'sym'
                  ? 'text-[#E86500]/40'
                  : 'text-[#FF7A00]/35'
            }`}
          >
            {g.text}
          </span>
        ))}
      </motion.div>
    </div>
  );
}

/**
 * Precision 4-corner L-brackets mirroring the 3D EducationalBoard
 * and NoticeBoard corner hardware.
 */
export function ArchitecturalCornerBrackets({
  size = 10,
  colorClass = 'border-[#FF7A00]/60',
}: {
  size?: number;
  colorClass?: string;
}) {
  const s = `${size}px`;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-2.5">
      <span
        style={{ width: s, height: s }}
        className={`absolute top-0 left-0 border-t-2 border-l-2 ${colorClass}`}
      />
      <span
        style={{ width: s, height: s }}
        className={`absolute top-0 right-0 border-t-2 border-r-2 ${colorClass}`}
      />
      <span
        style={{ width: s, height: s }}
        className={`absolute bottom-0 left-0 border-b-2 border-l-2 ${colorClass}`}
      />
      <span
        style={{ width: s, height: s }}
        className={`absolute bottom-0 right-0 border-b-2 border-r-2 ${colorClass}`}
      />
    </span>
  );
}

/**
 * Architectural section divider with coordinate axis ticks and
 * Fibonacci index marker.
 */
export function MathematicalDivider({
  index,
  coordinate,
  progress,
  reducedMotion = false,
}: {
  index: string;
  coordinate: string;
  progress?: MotionValue<number>;
  reducedMotion?: boolean;
}) {
  const fallback = useTransform(() => 1);
  const lineScaleX = useTransform(progress ?? fallback, [0, 1], [0.25, 1]);

  return (
    <div
      aria-hidden="true"
      className="relative flex items-center justify-between pt-8 pb-6"
    >
      <div className="flex items-center gap-3 w-full">
        <span className="inline-flex h-2.5 w-2.5 rotate-45 bg-[#FF7A00] shrink-0" />
        <motion.div
          style={
            reducedMotion || !progress
              ? undefined
              : { scaleX: lineScaleX, transformOrigin: 'left' }
          }
          className="relative h-px flex-1 bg-[#D9D9D9]"
        >
          <span className="absolute left-[13%] -top-1 h-2 w-px bg-[#FFB15E]" />
          <span className="absolute left-[21%] -top-1 h-2 w-px bg-[#FFB15E]" />
          <span className="absolute left-[34%] -top-1.5 h-3 w-px bg-[#FF7A00]/70" />
          <span className="absolute left-[55%] -top-1 h-2 w-px bg-[#FFB15E]" />
          <span className="absolute left-[89%] -top-1.5 h-3 w-px bg-[#FF7A00]/70" />
        </motion.div>
        <span className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#E86500] bg-[#FFFFFF] border border-[#D9D9D9] rounded-full px-2.5 py-0.5 shrink-0">
          {index} · {coordinate}
        </span>
      </div>
    </div>
  );
}

/**
 * Reusable elevated mathematical panel with subtle inner inlay border,
 * corner hardware, and soft orange-tinted shadow.
 */
export function ClassroomPanel({
  children,
  className = '',
  brackets = false,
}: {
  children: ReactNode;
  className?: string;
  brackets?: boolean;
}) {
  return (
    <div
      className={`relative rounded-2xl bg-[#FFFFFF] border border-[#D9D9D9] shadow-[0_12px_32px_-20px_rgba(232,101,0,0.28)] ${className}`}
    >
      {brackets && <ArchitecturalCornerBrackets />}
      {children}
    </div>
  );
}
