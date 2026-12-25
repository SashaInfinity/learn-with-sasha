/**
 * splitQuiz / quizFence — lessons embed their interactive quiz as a ```quiz
 * fence inside the message text. Round-trips through the session store.
 */
import { describe, expect, it } from 'vitest';
import { quizFence, splitQuiz } from '../quiz';
import type { QuizQuestion } from '../../types';

const quiz: QuizQuestion[] = [
  {
    question: '1/4 + 2/4 = ?',
    options: ['3/8', '3/4'],
    answer: 1,
    explanation: 'Tops add.',
    concept: 'Adding fractions',
  },
  {
    question: 'A fraction names parts of a whole.',
    options: ['True', 'False'],
    answer: 0,
    concept: 'Fraction meaning',
  },
  {
    question: 'Which bottom matches 1/3?',
    options: ['1/5', '2/3', '3/1'],
    answer: 1,
    concept: 'Denominators',
  },
];

describe('splitQuiz', () => {
  it('round-trips a fenced quiz and strips it from the body', () => {
    const text = `**Lesson — Fractions**\n\nBody text.\n\n${quizFence(quiz)}`;
    const { body, quiz: parsed } = splitQuiz(text);
    expect(parsed).toEqual(quiz);
    expect(body).toContain('Body text.');
    expect(body).not.toContain('quiz');
    expect(body).not.toContain('Adding fractions');
  });

  it('returns null quiz for plain messages', () => {
    const { body, quiz: parsed } = splitQuiz('Just a normal chat reply.');
    expect(parsed).toBeNull();
    expect(body).toBe('Just a normal chat reply.');
  });

  it('treats malformed fence JSON as no quiz (keeps the text)', () => {
    const { quiz: parsed } = splitQuiz('body\n\n```quiz\n{not json\n```');
    expect(parsed).toBeNull();
  });

  it('rejects structurally invalid quizzes', () => {
    const bad =
      '```quiz\n' +
      JSON.stringify([{ question: 'q', options: ['a'], answer: 5 }]) +
      '\n```';
    expect(splitQuiz(bad).quiz).toBeNull();
  });

  it('uses the last fence when several appear', () => {
    const two = `${quizFence([quiz[0]])}\n\nmiddle\n\n${quizFence(quiz)}`;
    expect(splitQuiz(two).quiz).toEqual(quiz);
  });
});
