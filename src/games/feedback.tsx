/**
 * Shared in-game feedback + animation kit for the math games.
 *
 * Small, dependency-free pieces every game reuses so feedback feels the
 * same across activities: question entrances, answer pop/shake with an
 * animated check/cross, post-answer explanations, hints, round-progress
 * dots, a pulsing score chip, and the animated completion card (count-up
 * score + staggered stars). All motion is CSS and is neutralised globally
 * by the app's prefers-reduced-motion rule; the count-up additionally
 * checks the media query and jumps straight to the value.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

/** True when the student asked the system to reduce motion. Missing
 *  matchMedia (old embedders/tests) simply means "no". */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Wraps a round's question content so it slides/fades in once per round.
 *  Callers pass `key={round}` so each new round replays the entrance. */
export function QuestionIn({ children }: { children: ReactNode }) {
  return <div className="lws-qin">{children}</div>;
}

/** Animated tick — SVG stroke draws itself once. */
export function CheckMark({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`lws-anim-check ${className}`}
      viewBox="0 0 24 24"
      width="15"
      height="15"
      aria-hidden="true"
    >
      <path
        d="M4 12.5 L10 18 L20 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={100}
      />
    </svg>
  );
}

/** Animated cross — draws in with a soft shake. */
export function CrossMark({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`lws-anim-cross ${className}`}
      viewBox="0 0 24 24"
      width="15"
      height="15"
      aria-hidden="true"
    >
      <path
        d="M6 6 L18 18 M18 6 L6 18"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
        pathLength={100}
      />
    </svg>
  );
}

/**
 * Post-answer explanation: the ✓/✗ mark plus one teaching line, sliding in
 * under the options. `text` is the WHY (formula, slice count, position…).
 */
export function AnswerFeedback({
  ok,
  title,
  text,
}: {
  ok: boolean;
  title: string;
  text?: string;
}) {
  return (
    <p
      className={`lws-game-feedback ${ok ? 'ok' : 'no'} lws-anim-feedback`}
      role="status"
    >
      {ok ? <CheckMark /> : <CrossMark />} {title}
      {text && <span className="lws-feedback-why">{text}</span>}
    </p>
  );
}

/** Collapsible in-question hint — a quiet toggle so students opt in. */
export function Hint({
  children,
  onToggle,
}: {
  children: ReactNode;
  /** Lets the game attach visual scaffolding (e.g. guides) that appears
   *  only while the hint is open. */
  onToggle?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lws-hint">
      <button
        type="button"
        className="lws-hint-toggle"
        onClick={() => {
          // Compute outside the updater — calling onToggle (the parent's
          // setState) inside it would run during render and warn.
          const next = !open;
          setOpen(next);
          onToggle?.(next);
        }}
        aria-expanded={open}
      >
        💡 Hint
      </button>
      {open && <span className="lws-hint-body lws-anim-feedback">{children}</span>}
    </div>
  );
}

/** Round progress: dots fill as rounds complete, the current one breathes. */
export function RoundDots({ total, current }: { total: number; current: number }) {
  return (
    <span className="lws-round-dots" aria-label={`Round ${current + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`lws-dot ${i < current ? 'done' : ''} ${i === current ? 'now' : ''}`}
        />
      ))}
    </span>
  );
}

/** The score chip — pulses once whenever the score changes. */
export function ScoreChip({ score, label = 'Score' }: { score: number; label?: string }) {
  return (
    <span className="lws-game-score-chip" key={score}>
      <span className="lws-score-value">{label}</span> {score}
    </span>
  );
}

/** Animated number — counts up over ~700ms (instant under reduced motion). */
export function CountUp({ to, durationMs = 700 }: { to: number; durationMs?: number }) {
  const reduced = useReducedMotion();
  const [n, setN] = useState(reduced ? to : 0);
  const rafRef = useRef(0);
  useEffect(() => {
    if (reduced || typeof requestAnimationFrame !== 'function') {
      setN(to);
      return;
    }
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / durationMs);
      // ease-out for a satisfying settle
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [to, durationMs, reduced]);
  return <>{n}</>;
}

/**
 * Shared completion card: stars pop in one by one (score of total), the
 * score counts up, and the game's own encouraging line shows below.
 */
export function GameDone({
  score,
  total,
  line,
  noun,
}: {
  score: number;
  total: number;
  /** The game's encouraging hint line. */
  line: ReactNode;
  /** What one round is called in this game's copy ("fractions", "values"…). */
  noun: string;
}) {
  return (
    <div className="lws-game-done lws-anim-done">
      <div className="lws-done-stars" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={`lws-star ${i < score ? 'on' : ''}`}
            style={{ animationDelay: `${i * 0.12}s` }}
          >
            ★
          </span>
        ))}
      </div>
      <p className="lws-game-done-score">
        You scored{' '}
        <strong>
          <CountUp to={score} />
        </strong>{' '}
        of {total} {noun}
      </p>
      <p className="lws-game-done-hint">{line}</p>
    </div>
  );
}
