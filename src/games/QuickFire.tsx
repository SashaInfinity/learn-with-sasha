/**
 * QuickFire — a timed mental-math sprint.
 *
 * The student answers as many arithmetic questions as possible in 60
 * seconds. Difficulty scales the number range and operations (Gentle is
 * addition within 20; Expert mixes × and ÷ within 100). Instant feedback
 * after every answer; the score is correct-first-try answers out of the
 * questions attempted.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from './types';
import { recentKeys, rememberQuestions } from '../lib/gameHistory';
import { AnswerFeedback, GameDone, QuestionIn, ScoreChip } from './feedback';

const DURATION_S = 60;

type Op = '+' | '−' | '×' | '÷';

interface Question {
  a: number;
  b: number;
  op: Op;
  answer: number;
  options: number[];
}

const rand = (min: number, max: number) =>
  min + Math.floor(Math.random() * (max - min + 1));

const qKey = (q: { a: number; b: number; op: Op }) => `${q.a}${q.op}${q.b}`;

/** One raw expression at the difficulty's number ranges (answer included). */
function buildRaw(d: number): { a: number; b: number; op: Op; answer: number } {
  let a: number, b: number, op: Op, answer: number;
  if (d === 0) {
    op = '+';
    a = rand(2, 10);
    b = rand(2, 10);
    answer = a + b;
  } else if (d === 1) {
    op = Math.random() < 0.6 ? '+' : '−';
    if (op === '+') {
      a = rand(5, 30);
      b = rand(5, 30);
      answer = a + b;
    } else {
      a = rand(10, 40);
      b = rand(2, a - 1);
      answer = a - b;
    }
  } else if (d === 2) {
    op = (['+', '−', '×'] as Op[])[rand(0, 2)];
    if (op === '+') {
      a = rand(10, 60);
      b = rand(10, 60);
      answer = a + b;
    } else if (op === '−') {
      a = rand(20, 90);
      b = rand(5, a - 1);
      answer = a - b;
    } else {
      a = rand(2, 12);
      b = rand(2, 12);
      answer = a * b;
    }
  } else {
    op = (['+', '−', '×', '÷'] as Op[])[rand(0, 3)];
    if (op === '+') {
      a = rand(20, 120);
      b = rand(20, 120);
      answer = a + b;
    } else if (op === '−') {
      a = rand(40, 150);
      b = rand(10, a - 1);
      answer = a - b;
    } else if (op === '×') {
      a = rand(3, 15);
      b = rand(3, 12);
      answer = a * b;
    } else {
      b = rand(2, 12);
      answer = rand(2, 12);
      a = b * answer;
    }
  }
  return { a, b, op, answer };
}

/** Distractors: near misses, never negative, never duplicates. */
function buildOptions(answer: number): number[] {
  const opts = new Set<number>([answer]);
  while (opts.size < 4) {
    const delta = [1, -1, 2, -2, 10, -10, 3, -3][rand(0, 7)];
    const v = answer + delta;
    if (v > 0 && !opts.has(v)) opts.add(v);
  }
  return [...opts].sort(() => Math.random() - 0.5);
}

export function makeQuestion(
  difficulty: number,
  /** Asked this session — HARD-avoided (never repeat within a run). */
  seen?: Set<string>,
  /** From previous sessions — soft-avoided while alternatives exist. */
  recent?: Set<string>,
): Question {
  const d = Math.max(0, Math.min(3, difficulty));
  for (let attempt = 0; attempt < 60; attempt++) {
    const raw = buildRaw(d);
    const key = qKey(raw);
    // Same expression back-to-back (or within the run) is the classic
    // "repeated question" feel — keep trying while the space allows.
    if (seen?.has(key)) continue;
    if (attempt < 8 && recent?.has(key)) continue;
    return { ...raw, options: buildOptions(raw.answer) };
  }
  const raw = buildRaw(d);
  return { ...raw, options: buildOptions(raw.answer) };
}

export default function QuickFire({ onComplete, runToken, difficulty = 1 }: GameProps) {
  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState(DURATION_S);
  const [q, setQ] = useState<Question | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [attempted, setAttempted] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [streak, setStreak] = useState(0);
  const finished = !running && attempted > 0;
  const scoreRef = useRef({ correct: 0, attempted: 0 });
  const doneRef = useRef(false);
  // Expressions asked this run (in-session dedupe) + previous runs (soft).
  const seenRef = useRef<Set<string>>(new Set());
  const recentRef = useRef<Set<string>>(new Set(recentKeys('quick-fire')));

  const nextQuestion = useCallback(() => {
    // This run's expressions are hard-avoided; last sessions' softly.
    const q = makeQuestion(difficulty, seenRef.current, recentRef.current);
    seenRef.current.add(qKey(q));
    return q;
  }, [difficulty]);

  // Reset when the shell restarts the game.
  useEffect(() => {
    setRunning(false);
    setLeft(DURATION_S);
    setQ(null);
    setPicked(null);
    setAttempted(0);
    setCorrect(0);
    setStreak(0);
    scoreRef.current = { correct: 0, attempted: 0 };
    doneRef.current = false;
    seenRef.current = new Set();
  }, [runToken]);

  // Countdown.
  useEffect(() => {
    if (!running) return;
    if (left <= 0) {
      setRunning(false);
      return;
    }
    const t = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [running, left]);

  // Finish → report once.
  useEffect(() => {
    if (!running && attempted > 0 && !doneRef.current) {
      doneRef.current = true;
      onComplete(scoreRef.current.correct, Math.max(scoreRef.current.attempted, 1));
      rememberQuestions('quick-fire', [...seenRef.current]);
    }
  }, [running, attempted, onComplete]);

  const start = () => {
    setRunning(true);
    setLeft(DURATION_S);
    setQ(nextQuestion());
  };

  const pick = useCallback(
    (v: number) => {
      if (!running || picked !== null || !q) return;
      setPicked(v);
      const hit = v === q.answer;
      setAttempted((n) => {
        const next = n + 1;
        scoreRef.current.attempted = next;
        return next;
      });
      if (hit) {
        setCorrect((n) => {
          const next = n + 1;
          scoreRef.current.correct = next;
          return next;
        });
        setStreak((s) => s + 1);
      } else {
        setStreak(0);
      }
      window.setTimeout(
        () => {
          setPicked(null);
          setQ((cur) => (cur ? nextQuestion() : cur));
        },
        hit ? 450 : 900,
      );
    },
    [running, picked, q, nextQuestion],
  );

  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

  if (!running && attempted === 0) {
    return (
      <div className="lws-game">
        <div className="lws-game-question">
          <p>
            Solve as many as you can in <strong>60 seconds</strong>. Speed and accuracy
            both count — build a streak for bragging rights.
          </p>
        </div>
        <button
          type="button"
          className="lws-btn lws-btn-primary lws-btn-block"
          onClick={start}
        >
          ⚡ Start the clock
        </button>
      </div>
    );
  }

  if (finished) {
    return (
      <GameDone
        score={correct}
        total={Math.max(attempted, 1)}
        noun="answered"
        line={
          accuracy >= 90
            ? `${accuracy}% accuracy — lightning fast AND precise!`
            : accuracy >= 70
              ? `${accuracy}% accuracy — great pace. Aim for precision next.`
              : `${accuracy}% accuracy — slow down a touch and aim carefully.`
        }
      />
    );
  }

  return (
    <div className="lws-game lws-game-quickfire" data-testid="quick-fire">
      <div className="lws-game-head">
        <span
          className={`lws-game-timer ${left <= 10 ? 'low' : ''}`}
          role="timer"
          aria-live="off"
        >
          ⏱ {left}s
        </span>
        <ScoreChip score={correct} />
        {streak >= 3 && (
          <span className="lws-game-streakchip" key={streak}>
            🔥{streak}
          </span>
        )}
      </div>
      <div className="lws-quickfire-timerbar" aria-hidden>
        <span style={{ width: `${(left / DURATION_S) * 100}%` }} />
      </div>
      {q && (
        <div className="lws-quickfire-card" key={`${q.a}${q.op}${q.b}`}>
          <QuestionIn>
            <p className="lws-quickfire-expression" key={`${q.a}${q.op}${q.b}`}>
              {q.a} {q.op} {q.b} = ?
            </p>
          </QuestionIn>
          <div className="lws-game-options quickfire">
            {q.options.map((v) => {
              const isPicked = picked === v;
              const isAnswer = v === q.answer;
              // After a miss the right option pulses calmly — in a speed
              // game the reveal must be readable at a glance.
              const state =
                picked === null
                  ? ''
                  : isAnswer
                    ? isPicked
                      ? 'correct'
                      : 'reveal'
                    : isPicked
                      ? 'wrong'
                      : 'dim';
              return (
                <button
                  key={v}
                  type="button"
                  className={`lws-game-opt ${state}`}
                  onClick={() => pick(v)}
                  disabled={picked !== null}
                >
                  {v}
                </button>
              );
            })}
          </div>
          {picked !== null && (
            <AnswerFeedback
              ok={picked === q.answer}
              title={picked === q.answer ? 'Correct!' : `It's ${q.answer}`}
              text={`${q.a} ${q.op} ${q.b} = ${q.answer}`}
            />
          )}
        </div>
      )}
    </div>
  );
}
