/**
 * EquationMatch — pair linear equations with their solutions.
 *
 * A column of equations and a shuffled column of answers; the student taps
 * an equation, then its solution. A correct pair locks in green; a wrong
 * pair flashes red and both flip back. Difficulty scales from one-step
 * addition (x + 3 = 7) to two-step equations with negatives (2x − 5 = 9).
 * Two boards per run; score is pairs solved without a miss on first try.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from './types';
import { recentKeys, rememberQuestions } from '../lib/gameHistory';
import { GameDone, Hint, QuestionIn, RoundDots, ScoreChip } from './feedback';

const BOARDS = 2;

type Card = { id: number; text: string; pair: number; steps?: string[] };

interface Board {
  equations: Card[];
  answers: Card[];
}

const rand = (min: number, max: number) =>
  min + Math.floor(Math.random() * (max - min + 1));

/** One candidate equation at the difficulty's forms, with the step-by-step
 *  inverse-operation solution attached — the teaching payload shown when the
 *  pair is matched. */
function buildItem(d: number): { eq: string; x: number; steps: string[] } {
  let a: number, b: number, x: number, eq: string, steps: string[];
  if (d === 0) {
    b = rand(1, 9);
    x = rand(2, 12);
    eq = `x + ${b} = ${x + b}`;
    steps = [`− ${b} from both sides`, `x = ${x}`];
  } else if (d === 1) {
    // x − b = c  and  x + b = c
    if (Math.random() < 0.5) {
      b = rand(2, 15);
      x = rand(b + 1, 25);
      eq = `x − ${b} = ${x - b}`;
      steps = [`+ ${b} to both sides`, `x = ${x}`];
    } else {
      b = rand(2, 15);
      x = rand(1, 15);
      eq = `x + ${b} = ${x + b}`;
      steps = [`− ${b} from both sides`, `x = ${x}`];
    }
  } else if (d === 2) {
    // a·x = c
    a = rand(2, 9);
    x = rand(2, 12);
    eq = `${a}x = ${a * x}`;
    steps = [`÷ ${a} on both sides`, `x = ${x}`];
  } else {
    // a·x ± b = c (allow negative x)
    a = rand(2, 6);
    x = rand(-6, 12);
    b = rand(1, 15);
    if (Math.random() < 0.5) {
      eq = `${a}x + ${b} = ${a * x + b}`;
      steps = [
        `− ${b} from both sides → ${a}x = ${a * x}`,
        `÷ ${a} on both sides → x = ${x}`,
      ];
    } else {
      eq = `${a}x − ${b} = ${a * x - b}`;
      steps = [
        `+ ${b} to both sides → ${a}x = ${a * x}`,
        `÷ ${a} on both sides → x = ${x}`,
      ];
    }
  }
  return { eq, x, steps };
}

/** A board of unique-solution equations. `excludeXs` (solutions from the
 *  other board this session, or recent sessions) is skipped when possible. */
export function makeBoard(difficulty: number, excludeXs: Set<number> = new Set()): Board {
  const d = Math.max(0, Math.min(3, difficulty));
  const size = d === 0 ? 3 : d === 1 ? 4 : 5;
  const used = new Set<number>();
  const items: Array<{ eq: string; x: number; steps: string[] }> = [];
  // Bounded: a huge exclusion set could starve the loop. If exclusion left
  // us short, refill ignoring it — a repeat beats an empty board.
  const fill = (excluded: Set<number>) => {
    let attempts = 0;
    while (items.length < size && attempts++ < 300) {
      const item = buildItem(d);
      if (!excluded.has(item.x) && !used.has(item.x)) {
        used.add(item.x);
        items.push(item);
      }
    }
  };
  fill(excludeXs);
  if (items.length < size) fill(new Set());
  const equations: Card[] = items.map((it, i) => ({
    id: i,
    text: it.eq,
    pair: i,
    steps: it.steps,
  }));
  const answers: Card[] = items
    .map((it, i) => ({ id: 100 + i, text: String(it.x), pair: i }))
    .sort(() => Math.random() - 0.5);
  return { equations, answers };
}

export default function EquationMatch({
  onComplete,
  runToken,
  difficulty = 1,
}: GameProps) {
  const [boardIdx, setBoardIdx] = useState(0);
  const [board, setBoard] = useState<Board>(() => makeBoard(difficulty));
  const [selEq, setSelEq] = useState<number | null>(null);
  const [selAn, setSelAn] = useState<number | null>(null);
  const [wrongPair, setWrongPair] = useState<[number, number] | null>(null);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [score, setScore] = useState(0);
  const [misses, setMisses] = useState<Set<number>>(new Set());
  // The equation whose solve-through is on show (set on each correct match).
  const [solved, setSolved] = useState<{
    text: string;
    steps: string[];
    pair: number;
    x: number;
  } | null>(null);
  const total = BOARDS * board.equations.length;
  const finished = boardIdx >= BOARDS;
  const doneRef = useRef(false);
  // Solutions already used this run (across BOTH boards) — board 2 excludes
  // them so the same equation can't come back within one session.
  const solvedXsRef = useRef<Set<number>>(new Set());
  // Solutions from recent sessions (stored as x values) — soft-avoided.
  const recentXsRef = useRef<Set<number>>(
    new Set(recentKeys('equation-match').map(Number)),
  );

  // Restart.
  useEffect(() => {
    setBoardIdx(0);
    setBoard(makeBoard(difficulty, recentXsRef.current));
    setSelEq(null);
    setSelAn(null);
    setWrongPair(null);
    setMatched(new Set());
    setScore(0);
    setMisses(new Set());
    setSolved(null);
    doneRef.current = false;
    solvedXsRef.current = new Set();
  }, [runToken, difficulty]);

  const boardTotal = board.equations.length;

  const tryMatch = useCallback(
    (eqId: number | null, anId: number | null) => {
      // Strict null checks: card ids start at 0, which is falsy — `!eqId`
      // used to swallow every click on the first equation card.
      if (eqId === null || anId === null || wrongPair) return;
      const eq = board.equations.find((c) => c.id === eqId)!;
      const an = board.answers.find((c) => c.id === anId)!;
      if (eq.pair === an.pair) {
        const nextMatched = new Set(matched).add(eq.pair);
        setMatched(nextMatched);
        solvedXsRef.current.add(Number(an.text));
        // Replay the step-by-step solve for the equation just matched.
        setSolved({
          text: eq.text,
          steps: eq.steps ?? [],
          pair: eq.pair,
          x: Number(an.text),
        });
        if (!misses.has(eq.pair)) setScore((s) => s + 1);
        setSelEq(null);
        setSelAn(null);
        if (nextMatched.size === boardTotal) {
          window.setTimeout(() => {
            const next = boardIdx + 1;
            setBoardIdx(next);
            if (next < BOARDS) {
              // Fresh board that skips every x solved on board 1 (and,
              // like board 1, recent sessions' x values).
              setBoard(
                makeBoard(
                  difficulty,
                  new Set([...solvedXsRef.current, ...recentXsRef.current]),
                ),
              );
              setMatched(new Set());
              setMisses(new Set());
            } else {
              // Run complete — remember the solved x values so future
              // sessions prefer fresh equations.
              rememberQuestions('equation-match', [...solvedXsRef.current].map(String));
            }
          }, 700);
        }
      } else {
        setMisses((m) => new Set(m).add(eq.pair));
        setWrongPair([eqId, anId]);
        window.setTimeout(() => {
          setWrongPair(null);
          setSelEq(null);
          setSelAn(null);
        }, 700);
      }
    },
    [board, matched, misses, boardTotal, boardIdx, difficulty, wrongPair],
  );

  // Both sides selected → attempt the match.
  useEffect(() => {
    if (selEq !== null && selAn !== null) tryMatch(selEq, selAn);
  }, [selEq, selAn, tryMatch]);

  useEffect(() => {
    if (finished && !doneRef.current) {
      doneRef.current = true;
      onComplete(score, total);
    }
  }, [finished, score, total, onComplete]);

  if (finished) {
    return (
      <GameDone
        score={score}
        total={total}
        noun="pairs first-try"
        line={
          score === total
            ? 'Perfect pairing — your algebra instincts are sharp!'
            : score >= total * 0.6
              ? 'Solid! Undo equations by doing the inverse operation on both sides.'
              : 'Tip: whatever happens to x, undo it — and do it to BOTH sides.'
        }
      />
    );
  }

  const stateOf = (card: Card, side: 'eq' | 'an') => {
    if (matched.has(card.pair)) return 'correct';
    if (wrongPair) {
      const [weq, wan] = wrongPair;
      if (side === 'eq' && card.id === weq) return 'wrong';
      if (side === 'an' && card.id === wan) return 'wrong';
    }
    if (side === 'eq' && selEq === card.id) return 'chosen';
    if (side === 'an' && selAn === card.id) return 'chosen';
    return '';
  };

  return (
    <div className="lws-game" data-testid="equation-match">
      <div className="lws-game-head">
        <span className="lws-game-round">
          Board {boardIdx + 1} of {BOARDS}
          <RoundDots total={BOARDS} current={boardIdx} />
        </span>
        <ScoreChip score={score} label="First-try" />
      </div>
      <QuestionIn key={boardIdx}>
        <div className="lws-game-question">
          <p>
            Tap an equation, then tap <strong>its solution</strong> (the value of x):
          </p>
        </div>
      </QuestionIn>
      <Hint>
        Ask: what is being done to <strong>x</strong>? Undo it — with the inverse
        operation — on <strong>both</strong> sides.
      </Hint>
      <div className="lws-eqmatch-grid">
        <div className="lws-eqmatch-col">
          {board.equations.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`lws-eqmatch-card eq ${stateOf(c, 'eq')}`}
              disabled={matched.has(c.pair)}
              onClick={() => setSelEq(c.id)}
            >
              {c.text}
            </button>
          ))}
        </div>
        <div className="lws-eqmatch-col">
          {board.answers.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`lws-eqmatch-card an ${stateOf(c, 'an')}`}
              disabled={matched.has(c.pair)}
              onClick={() => setSelAn(c.id)}
            >
              x = {c.text}
            </button>
          ))}
        </div>
      </div>
      {/* Step-by-step solve-through of the equation just matched — each
          inverse operation slides in, ending on the solution. */}
      {solved && solved.steps.length > 0 && (
        <div className="lws-eqsteps" key={`${boardIdx}-${solved.pair}`}>
          <span className="lws-eqstep" style={{ animationDelay: '0s' }}>
            {solved.text}
          </span>
          {solved.steps.map((s, i) => (
            <span
              key={i}
              className={`lws-eqstep ${i === solved.steps.length - 1 ? 'result' : ''}`}
              style={{ animationDelay: `${(i + 1) * 0.35}s` }}
            >
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
