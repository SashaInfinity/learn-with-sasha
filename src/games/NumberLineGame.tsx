/**
 * NumberLineGame — tap the correct position on a number line.
 *
 * The student sees a number line (0–1 or 0–10) with a target fraction or
 * decimal, then clicks where that value sits. Visual feedback: a marker
 * snaps to the correct spot; the tap's distance from the truth determines
 * success. Five rounds; score reports through onComplete.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { recentKeys, rememberQuestions } from '../lib/gameHistory';
import {
  AnswerFeedback,
  GameDone,
  Hint,
  QuestionIn,
  RoundDots,
  ScoreChip,
} from './feedback';

interface Target {
  /** The value to place (0..1 for the fraction line). */
  value: number;
  /** Display label, e.g. "3/4" or "0.6". */
  label: string;
}

const ROUNDS = 5;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Denominator families per difficulty. The old bank was a FIXED list of 4–6
 *  targets — smaller than the round count at Gentle/Expert, so every session
 *  repeated the same values (with a guaranteed in-session duplicate). */
const DENS: Record<number, number[]> = {
  0: [2, 3, 4, 6],
  1: [2, 3, 4, 5, 6, 8, 10],
  2: [3, 4, 5, 6, 7, 8, 9, 10, 12],
  3: [8, 9, 10, 11, 12, 14, 15, 16, 18, 20],
};

/** Acceptance window by adaptive rating. */
function toleranceFor(difficulty: number): number {
  const d = Math.max(0, Math.min(3, difficulty));
  return [0.09, 0.06, 0.05, 0.035][d];
}

/** Distinct, reduced fraction targets for one session — no duplicates, and
 *  questions from recent sessions (via gameHistory) are avoided when the
 *  denominator family has room for alternatives. */
export function generateTargets(
  difficulty: number,
  count: number,
  recent: Set<string> = new Set(),
): Target[] {
  const d = Math.max(0, Math.min(3, difficulty));
  const dens = DENS[d];
  const out: Target[] = [];
  const values = new Set<number>();
  for (let i = 0; i < count * 30 && out.length < count; i++) {
    const den = dens[Math.floor(Math.random() * dens.length)];
    const num = 1 + Math.floor(Math.random() * (den - 1));
    const g = gcd(num, den);
    const label = `${num / g}/${den / g}`;
    const value = num / den;
    if (values.has(value)) continue;
    // Soft-avoid recent questions — only while there is still room to try.
    if (i < count * 20 && recent.has(label)) continue;
    values.add(value);
    out.push({ value, label });
  }
  return out;
}

/** SVG number line 0–1 with quarters marked; the student taps a point. */
function Line({
  target,
  onPick,
  picked,
  revealed,
  guides,
}: {
  target: Target;
  onPick: (frac: number) => void;
  picked: number | null;
  revealed: boolean;
  /** When set (hint open), faint guides split the line into this many equal
   *  parts — the visual method for placing fraction targets. */
  guides?: number | null;
}) {
  const ref = useRef<SVGSVGElement | null>(null);
  const W = 420;
  const H = 90;
  const x0 = 40;
  const x1 = W - 40;
  const y = 42;

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (picked !== null || revealed) return;
    const svg = ref.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * W;
    const frac = Math.min(1, Math.max(0, (cx - x0) / (x1 - x0)));
    onPick(frac);
  };

  const targetX = x0 + target.value * (x1 - x0);
  const pickedX = picked !== null ? x0 + picked * (x1 - x0) : null;

  // Hint guides: one dashed divider per equal part (excluding 0 and 1).
  const guideMarks =
    guides && guides >= 2 && picked === null && !revealed
      ? Array.from({ length: guides - 1 }, (_, i) => {
          const gx = x0 + ((i + 1) / guides) * (x1 - x0);
          return (
            <g key={`g${i}`} className="lws-nl-guide">
              <line
                x1={gx}
                y1={y - 11}
                x2={gx}
                y2={y + 11}
                stroke="#E86F00"
                strokeWidth="1.5"
                strokeDasharray="3,3"
                opacity="0.7"
              />
              <text
                x={gx}
                y={y - 16}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="800"
                fill="#E86F00"
              >
                {i + 1}/{guides}
              </text>
            </g>
          );
        })
      : null;

  // Tick marks at every 1/4.
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const x = x0 + t * (x1 - x0);
    return (
      <g key={t}>
        <line x1={x} y1={y - 7} x2={x} y2={y + 7} stroke="#252525" strokeWidth="2" />
        <text
          x={x}
          y={y + 24}
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill="#77839A"
        >
          {t === 0
            ? '0'
            : t === 1
              ? '1'
              : `${t * 100}/100`.replace('/100', '').length > 2
                ? `${t}`
                : `${t}`}
        </text>
      </g>
    );
  });

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      style={{
        maxWidth: W,
        cursor: picked === null && !revealed ? 'pointer' : 'default',
      }}
      onClick={handleClick}
      role="application"
      aria-label={`Number line from 0 to 1. Tap where ${target.label} sits.`}
    >
      {/* Hit zone across the whole line for easy tapping. */}
      <rect x={x0} y={y - 22} width={x1 - x0} height="44" fill="transparent" />
      <line
        x1={x0 - 12}
        y1={y}
        x2={x1 + 12}
        y2={y}
        stroke="#252525"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path d={`M ${x1 + 12} ${y} l -9 -5 v 10 z`} fill="#252525" />
      {ticks}
      {guideMarks}
      {/* Picked marker (blue). */}
      {pickedX !== null && (
        <g>
          <line
            x1={pickedX}
            y1={y - 20}
            x2={pickedX}
            y2={y + 20}
            stroke="#7FB5E8"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle
            cx={pickedX}
            cy={y}
            r="5"
            fill="#7FB5E8"
            stroke="#fff"
            strokeWidth="2"
          />
        </g>
      )}
      {/* Correct answer marker (orange), revealed after the pick — it GLIDES
          from the student's tap to the true position, showing the correction. */}
      {revealed && (
        <g
          className="lws-nl-fix"
          style={{ '--dx': `${(pickedX ?? targetX) - targetX}px` } as React.CSSProperties}
        >
          <line
            x1={targetX}
            y1={y - 26}
            x2={targetX}
            y2={y + 26}
            stroke="#FF8A00"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle
            cx={targetX}
            cy={y}
            r="6"
            fill="#FF8A00"
            stroke="#fff"
            strokeWidth="2"
          />
          <text
            x={targetX}
            y={y - 32}
            textAnchor="middle"
            fontSize="13"
            fontWeight="800"
            fill="#E86F00"
          >
            {target.label}
          </text>
        </g>
      )}
    </svg>
  );
}

export default function NumberLineGame({
  onComplete,
  runToken,
  difficulty = 1,
}: {
  onComplete: (s: number, t: number) => void;
  runToken?: number | string;
  difficulty?: number;
}) {
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  // Whether the student opened the hint (equal-part guides) this round.
  const [hintOpen, setHintOpen] = useState(false);
  const tolerance = toleranceFor(difficulty);
  const recentRef = useRef<Set<string>>(new Set(recentKeys('number-line')));
  const [targets, setTargets] = useState<Target[]>(() =>
    generateTargets(difficulty, ROUNDS, recentRef.current),
  );
  // Difficulty change mid-session: regenerate for the new family.
  useEffect(() => {
    setTargets(generateTargets(difficulty, ROUNDS, recentRef.current));
  }, [difficulty]);
  // Shell restart: reset the run AND draw a fresh board (the old code only
  // reset the score, replaying the identical targets in the same order).
  useEffect(() => {
    setRound(0);
    setScore(0);
    setPicked(null);
    setHintOpen(false);
    setTargets(generateTargets(difficulty, ROUNDS, recentRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runToken]);
  const target = targets[Math.min(round, ROUNDS - 1)];
  const finished = round >= ROUNDS;
  const correct = picked !== null && Math.abs(picked - target.value) <= tolerance;

  const pick = useCallback(
    (frac: number) => {
      if (picked !== null) return;
      setPicked(frac);
      const hit = Math.abs(frac - target.value) <= tolerance;
      if (hit) setScore((s) => s + 1);
      window.setTimeout(() => {
        setPicked(null);
        const next = round + 1;
        setRound(next);
        if (next >= ROUNDS) {
          onComplete(score + (hit ? 1 : 0), ROUNDS);
          rememberQuestions(
            'number-line',
            targets.map((t) => t.label),
          );
        }
      }, 1200);
    },
    [picked, target, round, score, tolerance, onComplete, targets],
  );

  if (finished) {
    return (
      <GameDone
        score={score}
        total={ROUNDS}
        noun="values"
        line={
          score === ROUNDS
            ? 'Perfect aim — your number sense is sharp!'
            : score >= 3
              ? 'Solid — a few more rounds and you have it.'
              : 'Tip: quarters split the line into 4 equal parts. Start there.'
        }
      />
    );
  }

  // The denominator of the current target — drives the hint's equal-parts
  // guides and the "why" line ("3 of 4 equal steps from 0").
  const [tNum, tDen] = target.label.split('/').map(Number);

  return (
    <div className="lws-game">
      <div className="lws-game-head">
        <span className="lws-game-round">
          Round {round + 1} of {ROUNDS}
          <RoundDots total={ROUNDS} current={round} />
        </span>
        <ScoreChip score={score} />
      </div>
      <QuestionIn key={round}>
        <div className="lws-game-question">
          <p>
            Tap where <strong>{target.label}</strong> belongs on the number line:
          </p>
        </div>
      </QuestionIn>
      {picked === null && (
        <Hint onToggle={setHintOpen}>
          Split the line into <strong>{tDen}</strong> equal parts first — then count{' '}
          <strong>{tNum}</strong> of them from 0. The dashed guides show the parts.
        </Hint>
      )}
      <div className="lws-game-line">
        <Line
          target={target}
          onPick={pick}
          picked={picked}
          revealed={picked !== null}
          guides={hintOpen && picked === null ? tDen : null}
        />
      </div>
      {picked !== null && (
        <AnswerFeedback
          ok={correct}
          title={correct ? 'Great placement!' : `${target.label} is at the orange marker`}
          text={`${target.label} = ${target.value.toFixed(2)} — that's ${tNum} of ${tDen} equal steps from 0`}
        />
      )}
    </div>
  );
}
