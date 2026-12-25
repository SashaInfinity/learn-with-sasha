/**
 * formatLesson — assembles the generated lesson into the markdown message
 * dropped into the chat. Sections run in pedagogical order and the
 * interactive quiz rides as a ```quiz fence at the END of the text (the chat
 * splits it out and mounts the interactive component below the lesson).
 */
import { describe, expect, it } from 'vitest';
import { formatLesson } from '../../components/LessonModal';
import { splitQuiz } from '../quiz';
import type { LessonContent, QuizQuestion } from '../../types';

const lesson: LessonContent = {
  illustration: {
    url: '/api/images/' + 'a'.repeat(40) + '.png',
    alt: 'Playlist set',
    caption: 'Notice each song is an element.',
  },
  overview: 'Fractions name parts of a whole.',
  explanation: '### What a fraction is\nThe top counts the parts.',
  example:
    'You eat 1 of 5 slices, then 2 more.\n1. Slices: 1 + 2 = 3.\n\n**Answer:** 3/5',
  visualIdea: 'A chocolate bar snap-line.',
  summary: '- Bottom number = slice size.\n- Match bottoms, then add tops.',
  keyPoints: ['Bottoms must match.'],
};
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
    options: ['1/5', '2/3'],
    answer: 1,
    concept: 'Denominators',
  },
];

describe('formatLesson', () => {
  it('orders sections pedagogically with the quiz fence last', () => {
    const out = formatLesson({ lesson, quiz }, 'Fractions');
    const order = [
      out.indexOf('**Lesson — Fractions**'),
      out.indexOf('**Quick Introduction**'),
      out.indexOf('### What a fraction is'),
      out.indexOf('**Easy Example**'),
      out.indexOf('**Answer:** 3/5'),
      out.indexOf('**Quick Recap'),
      out.indexOf('**Key Points'),
      out.indexOf('```quiz'),
    ];
    expect(order.every((i) => i !== -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('renders the Easy Example with its Answer line', () => {
    const out = formatLesson({ lesson, quiz }, 'Fractions');
    expect(out).toContain('**Easy Example**');
    expect(out).toContain('**Answer:** 3/5');
  });

  it('falls back to Picture This only for legacy lessons without an example', () => {
    const withExample = formatLesson({ lesson, quiz: [] }, 'Fractions');
    expect(withExample).not.toContain('**Picture This**');
    const legacy = formatLesson(
      { lesson: { ...lesson, example: undefined }, quiz: [] },
      'Fractions',
    );
    expect(legacy).toContain('**Picture This**');
  });

  it('embeds the illustration fence below Core Concepts, before the example', () => {
    const out = formatLesson({ lesson, quiz }, 'Fractions');
    const order = [
      out.indexOf('### What a fraction is'),
      out.indexOf('```illustration'),
      out.indexOf('**Easy Example**'),
    ];
    expect(order.every((i) => i !== -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(out).toContain('Notice each song is an element.');
  });

  it('embeds the quiz so splitQuiz recovers exactly 3 questions', () => {
    const out = formatLesson({ lesson, quiz }, 'Fractions');
    const { quiz: parsed } = splitQuiz(out);
    expect(parsed).toHaveLength(3);
    expect(parsed?.[0].concept).toBe('Adding fractions');
    // The interactive quiz replaces the old static answer key — the lesson
    // body must not leak answers or raw JSON.
    const body = splitQuiz(out).body;
    expect(body).not.toContain('Answer Key');
    expect(body).not.toContain('Tops add.');
  });

  it('caps the quiz at 3 questions even if the model returns more', () => {
    const five = [
      ...quiz,
      { ...quiz[0], question: 'q4' },
      { ...quiz[0], question: 'q5' },
    ];
    const { quiz: parsed } = splitQuiz(formatLesson({ lesson, quiz: five }, 'Fractions'));
    expect(parsed).toHaveLength(3);
  });

  it('normalises messy summary bullets', () => {
    const out = formatLesson(
      { lesson: { ...lesson, summary: '*  one\n- two\n3) three' }, quiz: [] },
      'Fractions',
    );
    expect(out).toContain('- one\n- two\n- three');
  });
});
