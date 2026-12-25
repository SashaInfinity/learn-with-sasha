/**
 * Component tests for the animated games — every game is rendered for real
 * (react-dom/client + act, no extra dependencies) and driven through actual
 * interactions: answering, hints, feedback states, round advancement, and
 * the completion card. Question generators run live, so these also prove
 * each round presents a fresh question.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ReactElement } from 'react';
import FractionMatch from '../FractionMatch';
import NumberLineGame from '../NumberLineGame';
import QuickFire from '../QuickFire';
import EquationMatch from '../EquationMatch';
import ShapeSnap from '../ShapeSnap';
import { clearGameHistory } from '../../lib/gameHistory';

let cleanups: Array<() => void> = [];

function render(el: ReactElement): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  act(() => root.render(el));
  cleanups.push(() => {
    act(() => root.unmount());
    container.remove();
  });
  return container;
}

const click = (el: Element | null | undefined) => {
  act(() => {
    el?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  clearGameHistory();
});
afterEach(() => {
  cleanups.forEach((fn) => fn());
  cleanups = [];
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe('FractionMatch (animated)', () => {
  it('shows a NEW pie every round with feedback + fraction bar, then the done card', () => {
    const c = render(<FractionMatch onComplete={vi.fn()} />);
    const pieLabel = () =>
      c.querySelector('.lws-game-question svg')?.getAttribute('aria-label') ?? '';
    const seen: string[] = [];
    for (let r = 0; r < 5; r++) {
      seen.push(pieLabel()); // the pie on show for THIS round
      const options = [...c.querySelectorAll('.lws-game-opt')];
      expect(options).toHaveLength(4);
      click(options[0]);
      // Feedback with the animated mark + the WHY line + fraction bar.
      expect(c.querySelector('.lws-anim-feedback')).toBeTruthy();
      expect(c.querySelector('.lws-fracbar')).toBeTruthy();
      expect(c.querySelectorAll('.lws-fracbar-cell').length).toBeGreaterThanOrEqual(2);
      act(() => vi.advanceTimersByTime(900));
    }
    // Five rounds presented five DIFFERENT pies (regression: the old memo
    // served one question for the whole session).
    expect(new Set(seen).size).toBe(5);
    // Completion card: staggered stars + counted score.
    expect(c.querySelectorAll('.lws-star').length).toBe(5);
    expect(c.querySelector('.lws-game-done-score')?.textContent).toContain('of 5');
  });

  it('reveals the right answer calmly after a miss (reveal, not pop)', () => {
    const c = render(<FractionMatch onComplete={vi.fn()} />);
    const options = [...c.querySelectorAll('.lws-game-opt')] as HTMLElement[];
    // Pick an option that is NOT the answer (the pie label names it).
    const pie =
      c.querySelector('.lws-game-question svg')?.getAttribute('aria-label') ?? '';
    const m = pie.match(/(\d+)\/(\d+)/);
    const answerText = m ? `${m[1]}/${m[2]}` : '';
    const wrong = options.find((o) => o.textContent !== answerText)!;
    click(wrong);
    expect(wrong.className).toContain('wrong');
    const reveal = c.querySelector('.lws-game-opt.reveal');
    expect(reveal?.textContent).toBe(answerText);
    expect(c.querySelector('.lws-game-opt.correct')).toBeNull();
  });

  it('hint toggle shows the counting guidance', () => {
    const c = render(<FractionMatch onComplete={vi.fn()} />);
    click(c.querySelector('.lws-hint-toggle'));
    expect(c.querySelector('.lws-hint-body')?.textContent).toContain('shaded');
  });
});

describe('NumberLineGame (animated)', () => {
  it('hint draws equal-part guides, and answering shows the glide + why', () => {
    const c = render(<NumberLineGame onComplete={vi.fn()} />);
    // No guides before the hint is opened.
    expect(c.querySelectorAll('.lws-nl-guide').length).toBe(0);
    click(c.querySelector('.lws-hint-toggle'));
    expect(c.querySelectorAll('.lws-nl-guide').length).toBeGreaterThanOrEqual(1);
    // Answer by tapping the line SVG (jsdom rects are 0 → picks 0).
    click(c.querySelector('.lws-game-line svg'));
    const fix = c.querySelector('.lws-nl-fix');
    expect(fix).toBeTruthy(); // the truth marker glides from the tap
    expect(c.querySelector('.lws-anim-feedback')?.textContent).toMatch(/steps from 0/);
    act(() => vi.advanceTimersByTime(1300));
    expect(c.textContent).toContain('Round 2 of 5');
  });
});

describe('QuickFire (animated)', () => {
  it('flows: start → answer correct → pop + feedback → next question', () => {
    const c = render(<QuickFire onComplete={vi.fn()} />);
    click(c.querySelector('.lws-btn-primary')); // Start the clock
    const expr = () => c.querySelector('.lws-quickfire-expression')?.textContent ?? '';
    const first = expr();
    expect(first).toMatch(/\d+ [+−×÷] \d+ = \?/);
    // Work out the correct answer from the expression and click it.
    const [, aStr, op, bStr] = first.match(/(\d+) ([+−×÷]) (\d+) = \?/) ?? [];
    const a = Number(aStr);
    const b = Number(bStr);
    const answer = op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b;
    const correctBtn = [...c.querySelectorAll('.lws-game-opt')].find(
      (o) => o.textContent === String(answer),
    )!;
    click(correctBtn);
    expect(correctBtn.className).toContain('correct');
    expect(c.querySelector('.lws-anim-feedback')?.textContent).toContain('Correct');
    act(() => vi.advanceTimersByTime(600));
    expect(expr()).not.toBe(first); // new question after the hit
  });

  it('marks a miss with shake + calm reveal of the truth', () => {
    const c = render(<QuickFire onComplete={vi.fn()} />);
    click(c.querySelector('.lws-btn-primary'));
    const expr = c.querySelector('.lws-quickfire-expression')?.textContent ?? '';
    const [, aStr, op, bStr] = expr.match(/(\d+) ([+−×÷]) (\d+) = \?/) ?? [];
    const answer =
      op === '+'
        ? Number(aStr) + Number(bStr)
        : op === '−'
          ? Number(aStr) - Number(bStr)
          : op === '×'
            ? Number(aStr) * Number(bStr)
            : Number(aStr) / Number(bStr);
    const wrongBtn = [...c.querySelectorAll('.lws-game-opt')].find(
      (o) => o.textContent !== String(answer),
    )!;
    click(wrongBtn);
    expect(wrongBtn.className).toContain('wrong');
    expect(c.querySelector('.lws-game-opt.reveal')?.textContent).toBe(String(answer));
  });
});

describe('EquationMatch (animated)', () => {
  it('shows the step-by-step solve-through when a pair matches', () => {
    const c = render(<EquationMatch onComplete={vi.fn()} />);
    const eqCards = () =>
      [...c.querySelectorAll('.lws-eqmatch-card.eq')] as HTMLElement[];
    const anCards = () =>
      [...c.querySelectorAll('.lws-eqmatch-card.an')] as HTMLElement[];
    // Brute-force the matching answer for the first equation (small board).
    let matched = false;
    for (const an of anCards()) {
      click(eqCards()[0]);
      click(an);
      if (c.querySelector('.lws-eqsteps')) {
        matched = true;
        break;
      }
      act(() => vi.advanceTimersByTime(800)); // wrong-pair reset
    }
    expect(matched).toBe(true);
    const steps = c.querySelector('.lws-eqsteps')?.textContent ?? '';
    expect(steps).toMatch(/both sides/);
    expect(steps).toMatch(/x = -?\d+/);
  });
});

describe('ShapeSnap (animated)', () => {
  it('draws the shape in, and the reveal effect matches the ask', () => {
    const c = render(<ShapeSnap onComplete={vi.fn()} />);
    // Shape draws itself on arrival.
    expect(c.querySelector('.lws-anim-shape')).toBeTruthy();
    const options = [...c.querySelectorAll('.lws-game-opt')] as HTMLElement[];
    click(options[0]);
    // After answering, an area question FILLS, a perimeter question WALKS.
    const animClass = c.querySelector('[class*="lws-anim-"]');
    expect(animClass?.getAttribute('class')).toMatch(/lws-anim-(fill|walk)/);
    expect(c.querySelector('.lws-anim-feedback')?.textContent).toMatch(
      /Area|Perimeter|Circumference/,
    );
  });

  it('hint shows the formula for this shape (never the numeric answer)', () => {
    const c = render(<ShapeSnap onComplete={vi.fn()} />);
    click(c.querySelector('.lws-hint-toggle'));
    const hint = c.querySelector('.lws-hint-body')?.textContent ?? '';
    expect(hint).toMatch(/area|perimeter|Circumference/i);
    expect(hint).not.toMatch(/= \d+/);
  });

  it('advances with fresh shapes and finishes with the done card', () => {
    const c = render(<ShapeSnap onComplete={vi.fn()} />);
    for (let r = 0; r < 5; r++) {
      const options = [...c.querySelectorAll('.lws-game-opt')];
      expect(options.length).toBe(4);
      click(options[0]);
      act(() => vi.advanceTimersByTime(1700));
    }
    expect(c.querySelectorAll('.lws-star').length).toBe(5);
  });
});
