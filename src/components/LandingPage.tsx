/**
 * Landing / hero screen — 3D Numerical Pixel-Dust Classroom Hero.
 *
 * Strict orange & white palette (#FF7A00, #FF9D42, #FFFFFF, #FFF8F0, #EAEAEA).
 * Preserves all existing routes, anchor IDs (#top, #how, #topics, #about),
 * props (onGetStarted), and authenticated voice greeting.
 */
import { useEffect, useRef, useState } from 'react';
import {
  MotionConfig,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import { useVoice } from '../context/VoiceContext';
import { useAuth } from '../context/AuthContext';
import { useSashaAnchor } from '../hooks/useSashaAnchor';
import HeroScene, { type NoticeBoardControlsHandle } from './hero/HeroScene';
import type { NoticeBoardState } from './hero/NoticeBoard';
import HeroSpeechBubble from './HeroSpeechBubble';
import SiteFooter from './SiteFooter';
import {
  ArchitecturalCornerBrackets,
  CLASSROOM_TYPOGRAPHY,
  ClassroomBlueprintBackdrop,
  MathematicalDivider,
} from './hero/ClassroomDesignSystem';
import {
  ArrowRightIcon,
  BookOpenIcon,
  CalculatorIcon,
  CheckIcon,
  GraduationCapIcon,
  SpeakerIcon,
} from './IconComponents';

interface LandingPageProps {
  onGetStarted: () => void;
}

const BENEFITS = [
  'Explore concepts your way',
  'Solve problems step by step',
  "Learn with Sasha's voice",
];

const HOW_CARDS = [
  {
    icon: BookOpenIcon,
    step: '01',
    formula: 'f(x) → intuition',
    title: 'Explore',
    body: 'Choose a math topic that matters to you — from arithmetic to calculus.',
    diagram: 'curve' as const,
  },
  {
    icon: CalculatorIcon,
    step: '02',
    formula: 'Δy / Δx → proof',
    title: 'Solve',
    body: 'Work through problems step by step with Sasha guiding every move.',
    diagram: 'slope' as const,
  },
  {
    icon: SpeakerIcon,
    step: '03',
    formula: '∑ clarity → mastery',
    title: 'Listen',
    body: 'Hear Sasha explain the solution out loud, in her own voice.',
    diagram: 'wave' as const,
  },
];

const TOPICS = [
  { name: 'Arithmetic', symbol: '+ − × ÷' },
  { name: 'Algebra', symbol: 'ax² + b' },
  { name: 'Geometry', symbol: '△ ∠ π' },
  { name: 'Trigonometry', symbol: 'sin θ' },
  { name: 'Calculus', symbol: '∫ f(x)dx' },
  { name: 'Statistics', symbol: 'μ , σ²' },
  { name: 'Fractions', symbol: 'a / b' },
  { name: 'Word Problems', symbol: 'x = ?' },
] as const;

function HowCardDiagram({ kind }: { kind: 'curve' | 'slope' | 'wave' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 44"
      className="h-8 w-20 sm:h-9 sm:w-24 shrink-0 text-[#FF7A00] opacity-70"
    >
      <line x1="6" y1="36" x2="114" y2="36" stroke="#D9D9D9" strokeWidth="1" />
      <line x1="14" y1="6" x2="14" y2="40" stroke="#D9D9D9" strokeWidth="1" />
      {kind === 'curve' && (
        <>
          <path
            d="M 14 34 Q 46 32 64 20 T 110 8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <circle cx="64" cy="20" r="2.5" fill="currentColor" />
        </>
      )}
      {kind === 'slope' && (
        <>
          <line
            x1="22"
            y1="34"
            x2="102"
            y2="10"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <polyline
            points="44,27 84,27 84,15"
            fill="none"
            stroke="#FFB15E"
            strokeWidth="1.4"
            strokeDasharray="3 2"
          />
          <circle cx="84" cy="15" r="2.3" fill="currentColor" />
        </>
      )}
      {kind === 'wave' && (
        <path
          d="M 14 22 Q 26 8 38 22 T 62 22 T 86 22 T 110 22"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
      )}
    </svg>
  );
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export default function LandingPage({ onGetStarted }: LandingPageProps) {
  const { setMood, speak, muted } = useVoice();
  const { user, loading: authLoading } = useAuth();
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const mainWrapRef = useRef<HTMLDivElement | null>(null);
  const topicsRef = useRef<HTMLElement | null>(null);
  const aboutRef = useRef<HTMLElement | null>(null);
  const noticeControlsRef = useRef<NoticeBoardControlsHandle | null>(null);
  const [noticeState, setNoticeState] = useState<NoticeBoardState | null>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroCanvasOpacity = useTransform(scrollYProgress, [0.68, 0.98], [1, 0.15]);
  const heroHudOpacity = useTransform(scrollYProgress, [0.55, 0.92], [1, 0]);
  const heroHudY = useTransform(scrollYProgress, [0.55, 0.95], [0, -24]);
  const sectionOpacity = useTransform(scrollYProgress, [0.35, 0.78], [0.25, 1]);
  const sectionY = useTransform(scrollYProgress, [0.35, 0.78], [24, 0]);

  const { scrollYProgress: mainScroll } = useScroll({
    target: mainWrapRef,
    offset: ['start end', 'end end'],
  });
  const { scrollYProgress: topicsScroll } = useScroll({
    target: topicsRef,
    offset: ['start end', 'start 0.65'],
  });
  const topicsOpacity = useTransform(topicsScroll, [0, 1], [0.2, 1]);
  const topicsY = useTransform(topicsScroll, [0, 1], [22, 0]);

  const { scrollYProgress: aboutScroll } = useScroll({
    target: aboutRef,
    offset: ['start end', 'start 0.72'],
  });
  const aboutOpacity = useTransform(aboutScroll, [0, 1], [0.2, 1]);
  const aboutY = useTransform(aboutScroll, [0, 1], [20, 0]);

  // Place the existing GLB Sasha model (SashaStage) in the center focal zone
  // right in front of the EducationalBoard.
  useSashaAnchor(anchorRef, 'landing', { fillY: 0.92, fillX: 0.8, max: 1.55 });

  useEffect(() => {
    setMood('wave');
    const t = setTimeout(() => {
      if (!muted && !authLoading && user) {
        speak("Hi! I'm Sasha. Let's learn together.");
      }
    }, 900);
    const t2 = setTimeout(() => setMood('idle'), 4100);
    return () => {
      clearTimeout(t);
      clearTimeout(t2);
    };
  }, [setMood, speak, muted, user, authLoading]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="lws-landing-classroom relative min-h-screen bg-[#FFF8F0] text-[#3D2E22] overflow-x-clip"
        id="top"
      >
        {/* ---- Hero: 3D Numerical Pixel-Dust Classroom + Non-overlapping HUD ---- */}
        <div
          ref={heroRef as React.RefObject<HTMLDivElement>}
          className={
            prefersReducedMotion
              ? 'relative h-[100svh]'
              : 'relative h-[128svh] sm:h-[142svh]'
          }
        >
          <section className="sticky top-0 h-[100svh] flex flex-col justify-between pt-[calc(var(--lws-header-h)+1.25rem)] pb-5 sm:pb-7 px-6 overflow-hidden">
            {/* Full-bleed procedural 3D classroom canvas with smooth exit blend */}
            <motion.div
              style={prefersReducedMotion ? undefined : { opacity: heroCanvasOpacity }}
              className="absolute inset-0 pointer-events-none"
            >
              <HeroScene
                heroRef={heroRef}
                noticeControlsRef={noticeControlsRef}
                onNoticeStateChange={setNoticeState}
              />
            </motion.div>

            {/* Seamless bottom horizon feather into lower #FFF8F0 sections */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-16 bg-gradient-to-t from-[#FFF8F0] to-transparent"
            />

            {/* Top HUD badge — pointer-events-none wrapper */}
            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : { opacity: heroHudOpacity, y: heroHudY }
              }
              className="relative z-10 mx-auto w-full max-w-[1200px] pointer-events-none flex items-center justify-between"
            >
              <motion.span
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                className="inline-flex items-center gap-2 rounded-full bg-[#FFFFFF]/95 border border-[#FFB15E]/65 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#FF7A00] shadow-[0_4px_14px_-6px_rgba(255,122,0,0.22)]"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full bg-[#FF7A00]"
                  aria-hidden="true"
                />
                AI Math Tutor · 3D Classroom
              </motion.span>

              {noticeState && (
                <div
                  role="region"
                  aria-label="Noticeboard concept controls"
                  className="hidden [@media(min-width:640px)_and_(min-aspect-ratio:19/20)]:inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF]/95 border border-[#FFB15E]/65 px-2.5 py-1 text-[11px] font-bold text-[#3D2E22] shadow-[0_4px_14px_-6px_rgba(255,122,0,0.22)] pointer-events-auto"
                >
                  <span className="px-1.5 text-[#E86500] tabular-nums">
                    {String(noticeState.index + 1).padStart(2, '0')}/
                    {String(noticeState.total).padStart(2, '0')} ·{' '}
                    {noticeState.shortTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => noticeControlsRef.current?.prev()}
                    aria-label="Previous math concept"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#FFB15E]/60 text-[#E86500] hover:bg-[#FFF8F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00] transition-colors"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() => noticeControlsRef.current?.togglePause()}
                    aria-label={
                      noticeState.paused
                        ? 'Resume noticeboard animation'
                        : 'Pause noticeboard animation'
                    }
                    aria-pressed={noticeState.paused}
                    className="inline-flex h-6 px-2 items-center justify-center rounded-full bg-[#FF7A00] text-[#FFFFFF] hover:bg-[#E86500] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00] focus-visible:ring-offset-1 transition-colors"
                  >
                    {noticeState.paused ? 'Play' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() => noticeControlsRef.current?.next()}
                    aria-label="Next math concept"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#FFB15E]/60 text-[#E86500] hover:bg-[#FFF8F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00] transition-colors"
                  >
                    ›
                  </button>
                </div>
              )}
            </motion.div>

            {/* Central 3D focal space — SashaStage renders the original GLB Sasha here */}
            <motion.div
              style={prefersReducedMotion ? undefined : { opacity: heroHudOpacity }}
              className="relative z-10 flex-1 min-h-[170px] sm:min-h-[240px] flex flex-col items-center justify-end pb-4 sm:pb-0 pointer-events-none"
            >
              <HeroSpeechBubble />
              <div
                ref={anchorRef}
                className="w-[205px] sm:w-[270px] h-[175px] sm:h-[245px] lg:h-[270px]"
                aria-hidden="true"
              />
            </motion.div>

            {/* Bottom HUD bar + mathematical scroll cue */}
            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : { opacity: heroHudOpacity, y: heroHudY }
              }
              className="relative z-10 mx-auto w-full max-w-[1200px] pointer-events-none flex flex-col gap-3"
            >
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.15, ease: EASE_OUT_EXPO }}
                className="w-full lg:max-w-[780px] lg:mr-auto rounded-2xl bg-[#FFFFFF]/95 border border-[#D9D9D9] p-3.5 sm:p-5 shadow-[0_14px_36px_-18px_rgba(255,122,0,0.24)] flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-5"
              >
                <div className="max-w-[460px]">
                  <h1 className="text-[1.35rem] sm:text-[1.85rem] lg:text-[2rem] font-extrabold tracking-[-0.035em] leading-[1.12] text-[#FF7A00]">
                    LEARN WITH SASHA
                  </h1>
                  <p className="mt-1.5 sm:mt-2 text-[12.5px] sm:text-[14.5px] leading-[1.45] sm:leading-[1.55] text-[#4A382B]">
                    Personalized math learning that feels like having a tutor beside you —
                    patient, clear, and available whenever you need help.
                  </p>
                  <ul className="mt-2 sm:mt-3 flex flex-wrap gap-x-4 sm:gap-x-5 gap-y-1.5 sm:gap-y-2">
                    {BENEFITS.map((label) => (
                      <li
                        key={label}
                        className="inline-flex items-center gap-1.5 sm:gap-2 text-[11.5px] sm:text-[13.5px] font-semibold text-[#3D2E22]"
                      >
                        <span
                          className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#FFF8F0] border border-[#FFB15E] text-[#FF7A00]"
                          aria-hidden="true"
                        >
                          <CheckIcon width={10} height={10} />
                        </span>
                        <span>{label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pointer-events-auto flex flex-row items-center gap-2.5 sm:gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={onGetStarted}
                    className="group flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-full bg-[#FF7A00] px-5 sm:px-7 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold tracking-[0.01em] text-[#FFFFFF] shadow-[0_10px_24px_-8px_rgba(255,122,0,0.52),inset_0_1px_0_rgba(255,255,255,0.28)] transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-[#E86500] hover:shadow-[0_14px_28px_-8px_rgba(232,101,0,0.55)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFFFF]"
                  >
                    <span>Get Started</span>
                    <ArrowRightIcon
                      width={16}
                      height={16}
                      className="transition-transform duration-200 group-hover:translate-x-0.5"
                    />
                  </button>

                  <a
                    href="#how"
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center rounded-full bg-[#FFFFFF] border border-[#FFB15E] px-4 sm:px-6 py-2.5 sm:py-3.5 text-xs sm:text-sm font-semibold tracking-[0.01em] text-[#FF7A00] shadow-[0_4px_12px_-6px_rgba(255,122,0,0.18)] transition-[transform,background-color,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-[#FFF8F0] hover:border-[#FF7A00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFFFF]"
                  >
                    How It Works
                  </a>
                </div>
              </motion.div>

              {/* Subtle mathematical scroll cue */}
              <div className="flex justify-center">
                <a
                  href="#how"
                  aria-label="Scroll to How It Works"
                  className="pointer-events-auto group inline-flex items-center gap-2.5 rounded-full bg-[#FFFFFF]/90 border border-[#D9D9D9] px-3.5 py-1 text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#4A382B] transition-colors duration-200 hover:border-[#FFB15E] hover:text-[#FF7A00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00]"
                >
                  <span>Scroll · Δy</span>
                  <span
                    aria-hidden="true"
                    className="relative inline-flex h-4 w-2.5 items-start justify-center overflow-hidden"
                  >
                    <span className="h-full w-px bg-[#FFB15E]/60" />
                    <motion.span
                      animate={prefersReducedMotion ? undefined : { y: [0, 10, 0] }}
                      transition={
                        prefersReducedMotion
                          ? undefined
                          : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
                      }
                      className="absolute top-0 h-1.5 w-1.5 rounded-full bg-[#FF7A00]"
                    />
                  </span>
                </a>
              </div>
            </motion.div>
          </section>
        </div>

        {/* ---- Lower Editorial Sections (Continuous Scroll-Driven Environment) ---- */}
        <div ref={mainWrapRef} className="relative bg-[#FFF8F0]">
          <ClassroomBlueprintBackdrop
            scrollProgress={mainScroll}
            reducedMotion={prefersReducedMotion}
          />
          <motion.main
            style={
              prefersReducedMotion ? undefined : { opacity: sectionOpacity, y: sectionY }
            }
            className="relative z-10 mx-auto w-full max-w-[1200px] px-6 py-14 sm:py-20 space-y-16 sm:space-y-20"
          >
            {/* How It Works */}
            <section id="how">
              <MathematicalDivider
                index="01"
                coordinate="f(x)"
                progress={scrollYProgress}
                reducedMotion={prefersReducedMotion}
              />
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
                <div>
                  <p className={`${CLASSROOM_TYPOGRAPHY.eyebrow} mb-2`}>
                    01 / How It Works
                  </p>
                  <h2 className={CLASSROOM_TYPOGRAPHY.sectionHeading}>
                    How Sasha helps you learn
                  </h2>
                </div>
                <p className={`max-w-[380px] ${CLASSROOM_TYPOGRAPHY.body}`}>
                  Three steps, repeated every session — until the idea finally clicks.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {HOW_CARDS.map(
                  ({ icon: Icon, step, formula, title, body, diagram }, i) => (
                    <motion.article
                      key={title}
                      initial={{ opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{
                        duration: 0.48,
                        delay: i * 0.05,
                        ease: EASE_OUT_EXPO,
                      }}
                      className="group relative h-full rounded-2xl bg-gradient-to-b from-[#FFFFFF] to-[#FFFDF9] border border-[#D9D9D9] ring-1 ring-inset ring-[#FFF8F0] p-6 sm:p-7 shadow-[0_12px_28px_-20px_rgba(232,101,0,0.28)] flex flex-col justify-between transition-[border-color,box-shadow] duration-200 hover:border-[#FF7A00] hover:shadow-[0_16px_32px_-18px_rgba(255,122,0,0.32)]"
                    >
                      <ArchitecturalCornerBrackets
                        size={8}
                        colorClass="border-[#FFB15E]/70 group-hover:border-[#FF7A00]"
                      />
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-6">
                          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#FFB15E]/70 bg-[#FFF8F0] text-[#FF7A00] transition-colors duration-200 group-hover:bg-[#FF7A00] group-hover:text-[#FFFFFF] group-hover:border-[#FF7A00]">
                            <Icon width={20} height={20} />
                          </span>
                          <HowCardDiagram kind={diagram} />
                          <span className="font-mono text-xs font-bold tracking-[0.14em] text-[#E86500]">
                            {step}
                          </span>
                        </div>
                        <h3 className={`${CLASSROOM_TYPOGRAPHY.cardHeading} mb-2`}>
                          {title}
                        </h3>
                        <p className={CLASSROOM_TYPOGRAPHY.cardBody}>{body}</p>
                      </div>
                      <div className="mt-7 pt-4 border-t border-[#D9D9D9]/80 font-mono text-[11px] font-semibold tracking-[0.08em] text-[#FF7A00]">
                        {formula}
                      </div>
                    </motion.article>
                  ),
                )}
              </div>
            </section>

            {/* Topics */}
            <motion.section
              ref={topicsRef}
              id="topics"
              style={
                prefersReducedMotion ? undefined : { opacity: topicsOpacity, y: topicsY }
              }
            >
              <MathematicalDivider
                index="02"
                coordinate="x ∈ ℝ"
                progress={topicsScroll}
                reducedMotion={prefersReducedMotion}
              />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                <div className="lg:col-span-5">
                  <p className={`${CLASSROOM_TYPOGRAPHY.eyebrow} mb-2`}>
                    02 / Curriculum
                  </p>
                  <h2 className={CLASSROOM_TYPOGRAPHY.sectionHeading}>
                    Topics Sasha covers
                  </h2>
                  <p className={`mt-3 ${CLASSROOM_TYPOGRAPHY.body} max-w-[400px]`}>
                    Pick one and she&apos;ll tailor every example, derivation, and quiz to
                    it.
                  </p>
                </div>

                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {TOPICS.map(({ name, symbol }, i) => (
                    <motion.button
                      key={name}
                      type="button"
                      onClick={onGetStarted}
                      initial={{ opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{
                        duration: 0.36,
                        delay: i * 0.03,
                        ease: EASE_OUT_EXPO,
                      }}
                      className="group relative h-full flex flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-b from-[#FFFFFF] to-[#FFFDF9] border border-[#D9D9D9] ring-1 ring-inset ring-[#FFF8F0] px-3.5 sm:px-4 py-3.5 sm:py-4 text-left text-sm font-bold text-[#3D2E22] shadow-[0_8px_20px_-16px_rgba(232,101,0,0.22)] transition-[border-color,color,box-shadow] duration-200 hover:border-[#FF7A00] hover:text-[#FF7A00] hover:shadow-[0_12px_24px_-14px_rgba(255,122,0,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFF8F0]"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-[2px] bg-[#FF7A00] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                      />
                      <span className="flex w-full items-center justify-between gap-2 font-mono text-[10px] font-bold tracking-[0.1em] text-[#FFB15E] group-hover:text-[#FF7A00] mb-1.5">
                        <span>0{i + 1}</span>
                        <span className="text-[#E86500]/75 group-hover:text-[#FF7A00]">
                          {symbol}
                        </span>
                      </span>
                      {name}
                    </motion.button>
                  ))}
                </div>
              </div>
            </motion.section>

            {/* About + Closing CTA */}
            <motion.section
              ref={aboutRef}
              id="about"
              style={
                prefersReducedMotion ? undefined : { opacity: aboutOpacity, y: aboutY }
              }
            >
              <MathematicalDivider
                index="03"
                coordinate="φ ≈ 1.618"
                progress={aboutScroll}
                reducedMotion={prefersReducedMotion}
              />
              <div className="relative rounded-3xl bg-[#FFFFFF] border border-[#FFB15E]/80 p-8 sm:p-14 shadow-[0_18px_42px_-24px_rgba(255,122,0,0.32)] flex flex-col items-center text-center overflow-hidden">
                <ArchitecturalCornerBrackets size={14} colorClass="border-[#FF7A00]/65" />
                {/* Subtle golden-ratio concentric rings echoing classroom circular diagrams */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 400 220"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.16]"
                >
                  <circle
                    cx="200"
                    cy="110"
                    r="58"
                    fill="none"
                    stroke="#FFB15E"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />
                  <circle
                    cx="200"
                    cy="110"
                    r="94"
                    fill="none"
                    stroke="#D9D9D9"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx="200"
                    cy="110"
                    r="152"
                    fill="none"
                    stroke="#FFB15E"
                    strokeWidth="1"
                  />
                </svg>
                <span
                  className="relative z-10 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#FFB15E]/70 bg-[#FFF8F0] text-[#FF7A00] mb-6"
                  aria-hidden="true"
                >
                  <GraduationCapIcon width={22} height={22} />
                </span>
                <h2 className={`${CLASSROOM_TYPOGRAPHY.sectionHeading} max-w-[600px]`}>
                  A tutor that remembers you
                </h2>
                <p className={`mt-4 max-w-[520px] ${CLASSROOM_TYPOGRAPHY.body}`}>
                  Sasha keeps your progress, your favourite topics, and your pace — so
                  every lesson picks up exactly where the last one left off.
                </p>
                <div className="mt-8 relative z-10">
                  <button
                    type="button"
                    onClick={onGetStarted}
                    className={CLASSROOM_TYPOGRAPHY.primaryBtn}
                  >
                    <span>Start Learning Now</span>
                    <ArrowRightIcon
                      width={16}
                      height={16}
                      className="transition-transform duration-200 group-hover:translate-x-0.5"
                    />
                  </button>
                </div>
                <p
                  aria-hidden="true"
                  className="mt-8 font-mono text-[10px] tracking-[0.22em] text-[#E86500]/65"
                >
                  1 · 1 · 2 · 3 · 5 · 8 · 13 · 21
                </p>
              </div>
            </motion.section>
          </motion.main>
        </div>

        {/* ---- Footer ------------------------------------------------------ */}
        <SiteFooter onExplorePlatform={onGetStarted} />
      </div>
    </MotionConfig>
  );
}
