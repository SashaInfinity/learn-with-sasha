/**
 * Game question-generation tests: the fixes for "same questions repeatedly
 * displayed" — per-round regeneration, in-session uniqueness, cross-session
 * variance, and answer/option validity for every game's generator.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { clearGameHistory, recentKeys, rememberQuestions } from '../../lib/gameHistory';
import { pickRound } from '../FractionMatch';
import { generateTargets } from '../NumberLineGame';
import { makeQuestion } from '../QuickFire';
import { makeBoard } from '../EquationMatch';
import { makeRound } from '../ShapeSnap';

afterEach(() => clearGameHistory());

describe('gameHistory', () => {
  it('stores and returns recent question keys', () => {
    rememberQuestions('g', ['a', 'b']);
    expect(recentKeys('g')).toEqual(['a', 'b']);
  });

  it('keeps newest keys when the ring overflows', () => {
    rememberQuestions(
      'g',
      Array.from({ length: 60 }, (_, i) => `q${i}`),
    );
    rememberQuestions('g', ['new1', 'new2']);
    const keys = recentKeys('g');
    expect(keys).toHaveLength(60);
    expect(keys.slice(-2)).toEqual(['new1', 'new2']);
    expect(keys).not.toContain('q0');
  });
});

describe('FractionMatch pickRound', () => {
  it('returns 4 options with distinct values, one being the answer', () => {
    for (let i = 0; i < 100; i++) {
      const { answer, options } = pickRound(2);
      expect(options).toHaveLength(4);
      const labels = options.map((o) => `${o.num}/${o.den}`);
      expect(new Set(labels).size).toBe(4);
      // Distinct by VALUE too (no 1/2 next to 2/4).
      const values = options.map((o) => o.num / o.den);
      expect(new Set(values).size).toBe(4);
      expect(values).toContain(answer.num / answer.den);
    }
  });

  it('never reuses an excluded (already-asked) fraction', () => {
    const exclude = new Set(['1/2', '1/3', '1/4', '2/3', '3/4']);
    for (let i = 0; i < 50; i++) {
      const { answer } = pickRound(1, exclude);
      expect(exclude.has(`${answer.num}/${answer.den}`)).toBe(false);
    }
  });

  it('produces many distinct answers across sessions (no fixed bank)', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++)
      seen.add(`${pickRound(2).answer.num}/${pickRound(2).answer.den}`);
    // The old fixed bank had 8 expert fractions; procedural space is far larger.
    expect(seen.size).toBeGreaterThan(15);
  });
});

describe('NumberLineGame generateTargets', () => {
  it('returns the requested count with distinct values and labels', () => {
    for (let d = 0; d <= 3; d++) {
      const targets = generateTargets(d, 5);
      expect(targets).toHaveLength(5); // the old Gentle pool had only 4!
      expect(new Set(targets.map((t) => t.value)).size).toBe(5);
      expect(new Set(targets.map((t) => t.label)).size).toBe(5);
      for (const t of targets) {
        expect(t.value).toBeGreaterThan(0);
        expect(t.value).toBeLessThan(1);
      }
    }
  });

  it('avoids recent labels when the family has room', () => {
    // At difficulty 1 the family includes many fractions; excluding 5 still
    // leaves plenty — none of the session's targets should be recent.
    const recent = new Set(['1/2', '1/3', '1/4', '2/3', '3/4']);
    for (let i = 0; i < 20; i++) {
      const targets = generateTargets(1, 5, recent);
      for (const t of targets) expect(recent.has(t.label)).toBe(false);
    }
  });

  it('labels are reduced fractions', () => {
    for (let i = 0; i < 50; i++) {
      for (const t of generateTargets(2, 5)) {
        const [n, d] = t.label.split('/').map(Number);
        expect(n).toBeLessThan(d);
        // reduced: gcd(n, d) === 1
        const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
        expect(g(n, d)).toBe(1);
      }
    }
  });
});

describe('QuickFire makeQuestion', () => {
  const answerOf = (q: { a: number; b: number; op: string; answer: number }) => {
    if (q.op === '+') return q.a + q.b;
    if (q.op === '−') return q.a - q.b;
    if (q.op === '×') return q.a * q.b;
    return q.a / q.b;
  };

  it('answers are mathematically correct at every difficulty', () => {
    for (let d = 0; d <= 3; d++) {
      for (let i = 0; i < 100; i++) {
        const q = makeQuestion(d);
        expect(q.answer).toBe(answerOf(q));
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.options).toContain(q.answer);
        for (const v of q.options) expect(v).toBeGreaterThan(0);
      }
    }
  });

  it('never repeats a question already asked this session (hard avoid)', () => {
    // A realistic session's worth of blocked expressions at Gentle.
    const seen = new Set<string>();
    for (let a = 2; a <= 10 && seen.size < 30; a++)
      for (let b = 2; b <= 10 && seen.size < 30; b++) seen.add(`${a}+${b}`);
    for (let i = 0; i < 100; i++) {
      const q = makeQuestion(0, seen);
      expect(seen.has(`${q.a}${q.op}${q.b}`)).toBe(false);
    }
  });

  it('still returns a valid question when the space is fully blocked', () => {
    const seen = new Set<string>();
    for (let a = 2; a <= 10; a++)
      for (let b = 2; b <= 10; b++)
        for (const op of ['+', '−', '×', '÷']) seen.add(`${a}${op}${b}`);
    const q = makeQuestion(0, seen);
    expect(q.answer).toBe(answerOf(q));
    expect(q.options).toContain(q.answer);
  });
});

describe('EquationMatch makeBoard', () => {
  it('builds a full board with unique solutions', () => {
    for (let d = 0; d <= 3; d++) {
      const board = makeBoard(d);
      const expectedSize = d === 0 ? 3 : d === 1 ? 4 : 5;
      expect(board.equations).toHaveLength(expectedSize);
      const xs = board.answers.map((c) => Number(c.text));
      expect(new Set(xs).size).toBe(xs.length);
      // Every answer card pairs with exactly one equation card.
      const pairs = new Set([...board.equations, ...board.answers].map((c) => c.pair));
      expect(pairs.size).toBe(expectedSize);
    }
  });

  it('excludes prior solutions when the space allows', () => {
    // Board 1 at Gentle: x ∈ 2..12, size 3 → 8 values remain for board 2.
    const board1 = makeBoard(0);
    const xs1 = new Set(board1.answers.map((c) => Number(c.text)));
    const board2 = makeBoard(0, xs1);
    for (const c of board2.answers) expect(xs1.has(Number(c.text))).toBe(false);
  });

  it('falls back (no empty board) when exclusion covers everything', () => {
    const all = new Set<number>();
    for (let x = -20; x <= 40; x++) all.add(x);
    const board = makeBoard(3, all);
    expect(board.equations.length).toBe(5); // refilled ignoring exclusion
  });
});

describe('ShapeSnap makeRound', () => {
  it('answers match the shape formulas; options valid', () => {
    for (let d = 0; d <= 3; d++) {
      for (let i = 0; i < 100; i++) {
        const r = makeRound(d);
        if (r.shape === 'rect' && r.ask === 'area') expect(r.answer).toBe(r.w * r.h);
        if (r.shape === 'rect' && r.ask === 'perimeter')
          expect(r.answer).toBe(2 * (r.w + r.h));
        if (r.shape === 'tri') expect(r.answer).toBe((r.w * r.h) / 2);
        expect(r.options).toHaveLength(4);
        expect(new Set(r.options).size).toBe(4);
        expect(r.options).toContain(r.answer);
        for (const v of r.options) expect(v).toBeGreaterThan(0);
      }
    }
  });

  it('never repeats a question already asked this session (hard avoid)', () => {
    // A realistic session's worth of blocked rects at Gentle (w,h ∈ 2..9).
    const seen = new Set<string>();
    for (let w = 2; w <= 9 && seen.size < 40; w++)
      for (let h = 2; h <= 9 && seen.size < 40; h++)
        for (const ask of ['area', 'perimeter']) seen.add(`rect:${ask}:${w}x${h}`);
    for (let i = 0; i < 50; i++) {
      const r = makeRound(0, seen);
      expect(seen.has(`${r.shape}:${r.ask}:${r.w}x${r.h}`)).toBe(false);
    }
  });
});

describe('cross-session behaviour (history integration)', () => {
  it('remembered questions show up in recentKeys for the next session', () => {
    rememberQuestions('fraction-match', ['3/7', '5/9']);
    expect(recentKeys('fraction-match')).toEqual(['3/7', '5/9']);
    // Generators prefer to avoid them:
    const recent = new Set(recentKeys('fraction-match'));
    for (let i = 0; i < 20; i++) {
      const { answer } = pickRound(3, new Set(), recent);
      expect(recent.has(`${answer.num}/${answer.den}`)).toBe(false);
    }
  });
});
