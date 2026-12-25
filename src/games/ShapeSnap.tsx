/**
 * ShapeSnap — geometry challenge.
 *
 * A shape is drawn to scale (SVG) with its dimensions; the student computes
 * the asked quantity (area, perimeter, or a missing side) and picks from
 * four options. Difficulty scales from rectangles with whole numbers to
 * triangles, circles, and compound figures. Instant feedback with the
 * formula used — the explanation IS the teaching moment.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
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

const ROUNDS = 5;

const rand = (min: number, max: number) =>
  min + Math.floor(Math.random() * (max - min + 1));

interface Round {
  shape: 'rect' | 'tri' | 'circle' | 'lshape';
  w: number;
  h: number;
  /** What the student must compute. */
  ask: 'area' | 'perimeter' | 'side';
  answer: number;
  unit: string;
  formula: string;
  options: number[];
}

/** Stable identity of a round — same shape, same ask, same dimensions. */
const roundKey = (r: Round) => `${r.shape}:${r.ask}:${r.w}x${r.h}`;

function buildRound(d: number): Round {
  const shapes: Round['shape'][] =
    d === 0
      ? ['rect']
      : d === 1
        ? ['rect', 'rect', 'tri']
        : d === 2
          ? ['rect', 'tri', 'circle']
          : ['tri', 'circle', 'lshape', 'rect'];
  const shape = shapes[rand(0, shapes.length - 1)];
  const asks: Round['ask'][] =
    d <= 1
      ? shape === 'rect'
        ? ['area', 'perimeter']
        : ['area']
      : ['area', 'perimeter', 'side'];
  const ask = asks[rand(0, asks.length - 1)];

  let r: Round;
  if (shape === 'rect') {
    const w = d === 0 ? rand(2, 9) : rand(3, 15);
    const h = d === 0 ? rand(2, 9) : rand(3, 12);
    const area = w * h;
    const per = 2 * (w + h);
    r = {
      shape,
      w,
      h,
      ask,
      answer: ask === 'area' ? area : per,
      unit: ask === 'area' ? 'cm²' : 'cm',
      formula:
        ask === 'area'
          ? `Area = ${w} × ${h} = ${area} cm²`
          : `Perimeter = 2 × (${w} + ${h}) = ${per} cm`,
      options: [],
    };
  } else if (shape === 'tri') {
    // Right triangle — legs drawn, area = ½·b·h.
    const b = rand(3, d >= 2 ? 14 : 9);
    const h = rand(3, d >= 2 ? 14 : 9);
    const area = (b * h) / 2;
    r = {
      shape,
      w: b,
      h,
      ask: 'area',
      answer: area,
      unit: 'cm²',
      formula: `Area = ½ × ${b} × ${h} = ${area} cm²`,
      options: [],
    };
  } else if (shape === 'circle') {
    const rad = rand(2, d >= 3 ? 12 : 8);
    if (ask === 'perimeter' || d < 3) {
      // Circumference kept to whole numbers for gentle rounds.
      const r6 = Math.round(2 * Math.PI * rad);
      r = {
        shape,
        w: rad,
        h: rad,
        ask: 'perimeter',
        answer: r6,
        unit: 'cm',
        formula: `Circumference ≈ 2 × π × ${rad} ≈ ${r6} cm`,
        options: [],
      };
    } else {
      const a = Math.round(Math.PI * rad * rad);
      r = {
        shape,
        w: rad,
        h: rad,
        ask: 'area',
        answer: a,
        unit: 'cm²',
        formula: `Area ≈ π × ${rad}² ≈ ${a} cm²`,
        options: [],
      };
    }
  } else {
    // L-shape: area = big rect − missing corner.
    const W = rand(6, 12);
    const H = rand(6, 12);
    const cw = rand(2, W - 2);
    const ch = rand(2, H - 2);
    const area = W * H - cw * ch;
    r = {
      shape,
      w: W,
      h: H,
      ask: 'area',
      answer: area,
      unit: 'cm²',
      formula: `Area = ${W}×${H} − ${cw}×${ch} = ${area} cm²`,
      options: [],
    };
    (r as Round & { cut?: [number, number] }).cut = [cw, ch];
  }

  // Distractors: plausible near-misses (off-by sign errors, doubled values).
  const opts = new Set<number>([r.answer]);
  const base = r.answer;
  const cands = [
    base + r.w,
    base - r.h,
    Math.round(base / 2),
    base * 2,
    base + 10,
    Math.max(1, base - 10),
  ];
  for (const c of cands.sort(() => Math.random() - 0.5)) {
    if (opts.size >= 4) break;
    if (c > 0 && c !== base) opts.add(c);
  }
  r.options = [...opts].sort(() => Math.random() - 0.5);
  return r;
}

/** One round at the difficulty. Questions already asked this session
 *  (`seen`) are HARD-avoided; previous sessions' (`recent`) softly. */
export function makeRound(
  difficulty: number,
  seen: Set<string> = new Set(),
  recent: Set<string> = new Set(),
): Round {
  const d = Math.max(0, Math.min(3, difficulty));
  for (let attempt = 0; attempt < 60; attempt++) {
    const r = buildRound(d);
    const key = roundKey(r);
    if (seen.has(key)) continue; // never repeat within a session
    if (attempt < 20 && recent.has(key)) continue; // prefer fresh across sessions
    return r;
  }
  return buildRound(d); // space exhausted — a repeat beats a hang
}

function ShapeSvg({ round, revealed }: { round: Round; revealed: boolean }) {
  const scale = 14; // px per cm
  const W = round.shape === 'circle' ? round.w * 2 * scale : round.w * scale;
  const H = round.h * scale;
  const pad = 12;
  const vb = `${-pad} ${-pad} ${W + pad * 2} ${H + pad * 2}`;
  const stroke = 'var(--lws-primary-strong, #e86f00)';
  const fill = 'var(--lws-primary-soft, #fff1de)';
  const dim = (
    x: number,
    y: number,
    text: string,
    anchor: 'start' | 'middle' | 'end' = 'middle',
  ) => (
    <text x={x} y={y} textAnchor={anchor} fontSize="11" fontWeight="700" fill="#75695f">
      {text}
    </text>
  );
  const cut = (round as Round & { cut?: [number, number] }).cut;
  // Animation classes: the outline draws itself in on arrival; after the
  // answer, area questions fill in and perimeter questions trace the edge —
  // the effect matches what the question asked for.
  const anim = revealed
    ? round.ask === 'area'
      ? 'lws-anim-fill'
      : 'lws-anim-walk'
    : 'lws-anim-shape';

  return (
    <svg
      viewBox={vb}
      width="100%"
      style={{ maxWidth: Math.min(320, W + 24) }}
      role="img"
      aria-label="The shape for this round"
    >
      {round.shape === 'rect' && (
        <>
          <rect
            x={0}
            y={0}
            width={W}
            height={H}
            rx={3}
            className={anim}
            pathLength={100}
            fill={fill}
            stroke={stroke}
            strokeWidth={2.5}
          />
          {dim(W / 2, -3, `${round.w} cm`)}
          {dim(W + 4, H / 2 + 4, `${round.h} cm`, 'start')}
        </>
      )}
      {round.shape === 'tri' && (
        <>
          <path
            d={`M 0 ${H} L ${W} ${H} L 0 0 Z`}
            className={anim}
            pathLength={100}
            fill={fill}
            stroke={stroke}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          {dim(W / 2, H + 13, `${round.w} cm`)}
          {dim(-4, H / 2, `${round.h} cm`, 'end')}
        </>
      )}
      {round.shape === 'circle' && (
        <>
          <circle
            cx={W / 2}
            cy={H / 2}
            r={W / 2 - 0}
            className={anim}
            pathLength={100}
            fill={fill}
            stroke={stroke}
            strokeWidth={2.5}
          />
          <line
            x1={W / 2}
            y1={H / 2}
            x2={W}
            y2={H / 2}
            stroke={stroke}
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
          {dim(W * 0.75, H / 2 - 5, `r = ${round.w} cm`)}
        </>
      )}
      {round.shape === 'lshape' && cut && (
        <>
          <path
            d={`M 0 0 L ${W - cut[0] * scale} 0 L ${W - cut[0] * scale} ${H - cut[1] * scale} L ${W} ${H - cut[1] * scale} L ${W} ${H} L 0 ${H} Z`}
            className={anim}
            pathLength={100}
            fill={fill}
            stroke={stroke}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          {dim(W / 2, H + 13, `${round.w} cm`)}
          {dim(-4, H / 2, `${round.h} cm`, 'end')}
          {dim(W - (cut[0] * scale) / 2, H - cut[1] * scale + 13, `${cut[0]} cm`)}
          {dim(W - cut[0] * scale - 4, H - (cut[1] * scale) / 2, `${cut[1]} cm`, 'end')}
        </>
      )}
    </svg>
  );
}

const ASK_LABEL: Record<Round['ask'], string> = {
  area: 'area',
  perimeter: 'perimeter',
  side: 'missing side',
};

export default function ShapeSnap({ onComplete, runToken, difficulty = 1 }: GameProps) {
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [data, setData] = useState<Round>(() => makeRound(difficulty));
  const [picked, setPicked] = useState<number | null>(null);
  const doneRef = useRef(false);
  // Questions asked this session — fed back into generation so no round
  // repeats within a run.
  const seenRef = useRef<Set<string>>(new Set([roundKey(data)]));
  const recentRef = useRef<Set<string>>(new Set(recentKeys('shape-snap')));

  const genRound = useCallback(() => {
    // This session's questions are hard-avoided; last sessions' softly.
    const r = makeRound(difficulty, seenRef.current, recentRef.current);
    seenRef.current.add(roundKey(r));
    return r;
  }, [difficulty]);

  useEffect(() => {
    setRound(0);
    setScore(0);
    setPicked(null);
    doneRef.current = false;
    seenRef.current = new Set();
    setData(genRound());
  }, [runToken, difficulty, genRound]);

  const pick = useCallback(
    (v: number) => {
      if (picked !== null) return;
      setPicked(v);
      const hit = v === data.answer;
      if (hit) setScore((s) => s + 1);
      window.setTimeout(
        () => {
          setPicked(null);
          const next = round + 1;
          setRound(next);
          if (next >= ROUNDS) {
            if (!doneRef.current) {
              doneRef.current = true;
              onComplete(score + (hit ? 1 : 0), ROUNDS);
              rememberQuestions('shape-snap', [...seenRef.current]);
            }
          } else {
            setData(genRound());
          }
        },
        hit ? 950 : 1600,
      );
    },
    [picked, data, round, score, onComplete, genRound],
  );

  const finished = round >= ROUNDS;
  if (finished) {
    return (
      <GameDone
        score={score}
        total={ROUNDS}
        noun="challenges"
        line={
          score === ROUNDS
            ? 'Perfect — you know your formulas cold!'
            : 'Remember: area covers the inside, perimeter walks the edge.'
        }
      />
    );
  }

  const correct = picked !== null && picked === data.answer;

  // Formula-only hint per shape — the METHOD, never the numeric answer.
  const formulaHint =
    data.shape === 'circle'
      ? data.ask === 'area'
        ? 'Circle area = π × r × r (r is the radius).'
        : 'Circumference = 2 × π × r — that is the perimeter of a circle.'
      : data.shape === 'tri'
        ? 'Triangle area = ½ × base × height.'
        : data.ask === 'area'
          ? 'Rectangle area = width × height.'
          : 'Perimeter = walk all the sides and add: 2 × (width + height).';

  return (
    <div className="lws-game" data-testid="shape-snap">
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
            Find the <strong>{ASK_LABEL[data.ask]}</strong> of this shape:
          </p>
        </div>
        <div className="lws-game-shape">
          <ShapeSvg round={data} revealed={picked !== null} />
        </div>
      </QuestionIn>
      {picked === null && <Hint>{formulaHint}</Hint>}
      <div className="lws-game-options">
        {data.options.map((v) => {
          const state =
            picked === null
              ? ''
              : v === data.answer
                ? correct
                  ? 'correct'
                  : 'reveal'
                : v === picked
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
              {v} {data.unit}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <AnswerFeedback
          ok={correct}
          title={correct ? 'Correct!' : 'Not quite'}
          text={data.formula}
        />
      )}
    </div>
  );
}
