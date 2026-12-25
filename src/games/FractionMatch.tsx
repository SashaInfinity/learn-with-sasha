/**
 * FractionMatch — a visual→numeric fraction matching game.
 *
 * The student sees a pie-chart representation of a fraction and picks the
 * matching numeric fraction from four options. Five rounds; each pick gives
 * instant feedback (green/red); the score reports through onComplete.
 *
 * Two difficulty layers: the adaptive rating (0..3 from the gamification
 * engine) picks the fraction family, and rounds ramp within it — Gentle
 * stays on halves/thirds/quarters, Expert reaches twelfths and picks
 * near-miss distractors (same denominator, off-by-one numerator).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from './types';
import { recentKeys, rememberQuestions } from '../lib/gameHistory';
import {
  AnswerFeedback,
  GameDone,
  Hint,
  QuestionIn,
  RoundDots,
  ScoreChip,
} from './feedback';

interface Fraction {
  num: number;
  den: number;
}

/** Denominator families by adaptive difficulty — procedural generation means
 *  a near-unlimited question space instead of a fixed, quickly-exhausted
 *  list (the old five-fraction SIMPLE bank repeated constantly). */
const DENS: Record<number, number[]> = {
  0: [2, 3, 4, 6],
  1: [2, 3, 4, 5, 6, 8],
  2: [4, 5, 6, 7, 8, 9, 10, 12],
  3: [7, 9, 10, 11, 12, 14, 15, 16],
};

const ROUNDS = 5;

const fmt = (f: Fraction) => `${f.num}/${f.den}`;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Distinct fractions compare by VALUE (2/4 ≠ shown next to 1/2). */
const sameValue = (a: Fraction, b: Fraction) => a.num * b.den === b.num * a.den;

function randomFraction(dens: number[]): Fraction {
  const den = dens[Math.floor(Math.random() * dens.length)];
  const num = 1 + Math.floor(Math.random() * (den - 1));
  return { num, den };
}

/** A reduced (proper) fraction from the family — retries past unreduced picks. */
function randomReduced(dens: number[]): Fraction {
  for (let i = 0; i < 20; i++) {
    const f = randomFraction(dens);
    if (gcd(f.num, f.den) === 1) return f;
  }
  return { num: 1, den: dens[0] }; // 1/n is always reduced
}

/**
 * Pick one round: a fresh answer fraction plus three visually-plausible
 * distractors. `exclude` (already asked this session) is never reused;
 * `recent` (previous sessions, via gameHistory) is avoided when possible.
 */
export function pickRound(
  difficulty: number,
  exclude: Set<string> = new Set(),
  recent: Set<string> = new Set(),
): { answer: Fraction; options: Fraction[] } {
  const d = Math.max(0, Math.min(3, difficulty));
  const dens = DENS[d];

  let answer = randomReduced(dens);
  for (let i = 0; i < 30; i++) {
    const candidate = randomReduced(dens);
    const key = fmt(candidate);
    if (exclude.has(key)) continue;
    if (i < 20 && recent.has(key)) continue; // soft-avoid, not hard
    answer = candidate;
    break;
  }

  // Distractors: same-denominator near misses first (they LOOK right, so the
  // student must actually count slices), then any distinct-value fraction.
  const distractors: Fraction[] = [];
  const near = [answer.num - 1, answer.num + 1]
    .filter((n) => n >= 1 && n < answer.den)
    .map((n) => ({ num: n, den: answer.den }));
  for (const n of near.sort(() => Math.random() - 0.5)) {
    if (distractors.length >= 2) break;
    if (!sameValue(n, answer)) distractors.push(n);
  }
  for (let i = 0; i < 40 && distractors.length < 3; i++) {
    const f = i < 20 ? randomReduced(dens) : randomFraction(dens);
    if (sameValue(f, answer)) continue;
    if (distractors.some((x) => sameValue(x, f))) continue;
    distractors.push(f);
  }
  const options = [answer, ...distractors.slice(0, 3)].sort(() => Math.random() - 0.5);
  return { answer, options };
}

/** A bar of `den` equal cells with `num` filling in sequence — the visual
 *  proof of the fraction the pie shows, revealed after each answer. */
function FractionBar({ num, den }: Fraction) {
  return (
    <span className="lws-fracbar" aria-hidden="true">
      {Array.from({ length: den }, (_, i) => (
        <span
          key={i}
          className={`lws-fracbar-cell ${i < num ? 'on' : ''}`}
          style={{ '--d': `${i * 0.07}s` } as React.CSSProperties}
        />
      ))}
    </span>
  );
}

/** SVG pie chart showing num/den filled. */
function PieSlice({ num, den }: Fraction) {
  const R = 52;
  const CX = 60;
  const CY = 60;
  const sweep = (num / den) * Math.PI * 2;
  const startX = CX + R;
  const startY = CY;
  const endX = CX + R * Math.cos(sweep);
  const endY = CY + R * Math.sin(sweep);
  const largeArc = sweep > Math.PI ? 1 : 0;
  const d =
    num === den
      ? `M ${CX} ${CY - R} A ${R} ${R} 0 1 1 ${CX - 0.01} ${CY - R} Z`
      : `M ${CX} ${CY} L ${startX} ${startY} A ${R} ${R} 0 ${largeArc} 1 ${endX} ${endY} Z`;
  // Dotted guide lines for each denominator slice.
  const guides = Array.from({ length: den }, (_, i) => {
    const a = (i / den) * Math.PI * 2;
    return (
      <line
        key={i}
        x1={CX}
        y1={CY}
        x2={CX + R * Math.cos(a)}
        y2={CY + R * Math.sin(a)}
        stroke="#E3D2BF"
        strokeWidth="1"
        strokeDasharray="2,3"
      />
    );
  });
  return (
    <svg
      viewBox="0 0 120 120"
      width="120"
      height="120"
      role="img"
      aria-label={`Fraction pie: ${fmt({ num, den })}`}
    >
      <circle cx={CX} cy={CY} r={R} fill="#fff" stroke="#E3D2BF" strokeWidth="2" />
      {guides}
      <path d={d} fill="#FF8A00" opacity="0.85" stroke="#E86F00" strokeWidth="1.5" />
    </svg>
  );
}

export default function FractionMatch({
  onComplete,
  runToken,
  difficulty = 1,
}: GameProps) {
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  // Fractions already asked THIS session (drives in-session dedupe).
  const [used, setUsed] = useState<string[]>([]);
  // Previous sessions' questions (read once per mount) — soft-avoided.
  const recentRef = useRef<Set<string>>(new Set(recentKeys('fraction-match')));

  // THE FIX: the round data must regenerate EVERY round. The old memo
  // depended on [difficulty] only, so one pick served all five rounds (and
  // restarts when not remounted). Round, difficulty, runToken and the used
  // list all participate now.
  const data = useMemo(
    () => pickRound(difficulty, new Set(used), recentRef.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [round, difficulty, runToken, used],
  );
  const finished = round >= ROUNDS;

  // Shell restart: reset the run AND the exclusion list.
  useEffect(() => {
    setRound(0);
    setScore(0);
    setPicked(null);
    setUsed([]);
  }, [runToken]);

  const pick = useCallback(
    (f: Fraction) => {
      if (picked !== null) return;
      const correct = fmt(f) === fmt(data.answer);
      setPicked(fmt(f));
      if (correct) setScore((s) => s + 1);
      window.setTimeout(() => {
        setPicked(null);
        // Record the answered question, then advance — both updates land in
        // the same render, so the next memo run sees the new round AND the
        // updated exclusion list.
        setUsed((u) => [...u, fmt(data.answer)]);
        const next = round + 1;
        setRound(next);
        if (next >= ROUNDS) {
          onComplete(score + (correct ? 1 : 0), ROUNDS);
          rememberQuestions('fraction-match', [...used, fmt(data.answer)]);
        }
      }, 850);
    },
    [picked, data, round, score, used, onComplete],
  );

  if (finished) {
    return (
      <GameDone
        score={score}
        total={ROUNDS}
        noun="fractions"
        line={
          score === ROUNDS
            ? 'Perfect — you read pie charts like a pro!'
            : score >= 3
              ? 'Nice work — try again to beat your score.'
              : 'Keep practising — every round builds fraction sense.'
        }
      />
    );
  }

  const wasCorrect = picked !== null && picked === fmt(data.answer);

  return (
    <div className="lws-game">
      <div className="lws-game-head">
        <span className="lws-game-round">
          Round {round + 1} of {ROUNDS}
          <RoundDots total={ROUNDS} current={round} />
        </span>
        <ScoreChip score={score} />
      </div>
      {/* key={round} replays the entrance as each new question arrives. */}
      <QuestionIn key={round}>
        <div className="lws-game-question">
          <p>Which fraction matches this shaded pie?</p>
          <PieSlice num={data.answer.num} den={data.answer.den} />
        </div>
      </QuestionIn>
      {!picked && (
        <Hint>
          Count the <strong>shaded</strong> slices — that is the numerator. The total
          number of slices is the denominator.
        </Hint>
      )}
      <div className="lws-game-options">
        {data.options.map((opt) => {
          const isPicked = picked === fmt(opt);
          const isAnswer = fmt(opt) === fmt(data.answer);
          // Right pick: celebrate. Wrong pick: mark the miss AND calmly
          // reveal where the truth was — different motion, different lesson.
          const state =
            picked === null
              ? ''
              : isAnswer
                ? wasCorrect
                  ? 'correct'
                  : 'reveal'
                : isPicked
                  ? 'wrong'
                  : '';
          return (
            <button
              key={fmt(opt)}
              type="button"
              className={`lws-game-opt ${state}`}
              onClick={() => pick(opt)}
              disabled={picked !== null}
            >
              {fmt(opt)}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <>
          <AnswerFeedback
            ok={wasCorrect}
            title={wasCorrect ? 'Correct!' : `It's ${fmt(data.answer)}`}
            text={`${data.answer.num} of ${data.answer.den} equal slices are shaded`}
          />
          <FractionBar num={data.answer.num} den={data.answer.den} />
        </>
      )}
    </div>
  );
}
