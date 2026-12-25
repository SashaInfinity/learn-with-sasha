/**
 * quizResults — records submitted quiz attempts per quiz (hash-keyed),
 * preserving history: completion = ≥1 attempt; retakes append; best/last.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
});

const { getQuizRecord, recordQuizAttempt, bestScore, isQuizCompleted, quizKey } =
  await import('../quizResults');
import type { QuizQuestion } from '../../types';

const QUIZ: QuizQuestion[] = [
  { question: 'q1', options: ['a', 'b'], answer: 1, explanation: 'e', concept: 'c' },
  { question: 'q2', options: ['True', 'False'], answer: 0 },
  { question: 'q3', options: ['x', 'y', 'z'], answer: 2 },
];

afterEach(() => store.clear());

describe('quizResults', () => {
  it('is not completed before any attempt', () => {
    const rec = getQuizRecord(QUIZ);
    expect(isQuizCompleted(rec)).toBe(false);
    expect(bestScore(rec)).toBe(0);
  });

  it('completes on the first submitted attempt', () => {
    const rec = recordQuizAttempt(QUIZ, 2, 3);
    expect(isQuizCompleted(rec)).toBe(true);
    expect(rec.attempts).toHaveLength(1);
    expect(rec.attempts[0]).toMatchObject({ score: 2, total: 3 });
  });

  it('keeps history across retakes — best and latest derive from the list', () => {
    recordQuizAttempt(QUIZ, 1, 3);
    const rec = recordQuizAttempt(QUIZ, 3, 3);
    expect(rec.attempts).toHaveLength(2);
    expect(bestScore(rec)).toBe(3);
    expect(rec.attempts.at(-1)).toMatchObject({ score: 3 });
    // Persisted: a fresh read sees the same history.
    expect(getQuizRecord(QUIZ).attempts).toHaveLength(2);
  });

  it('keys different quizzes independently', () => {
    recordQuizAttempt(QUIZ, 3, 3);
    const other: QuizQuestion[] = [
      { question: 'different', options: ['a', 'b'], answer: 0 },
    ];
    expect(isQuizCompleted(getQuizRecord(other))).toBe(false);
    // The same question set (same order, as stored/persisted) maps to one key.
    expect(quizKey(QUIZ)).toBe(quizKey([...QUIZ]));
  });
});
