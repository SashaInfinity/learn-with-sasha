/**
 * generateQuiz — writes a 3-question comprehension quiz for an already
 * stored lesson (used when the lesson predates the quiz feature).
 * Covers prompt shape, quiz normalisation (exactly 3 valid questions), and
 * the retry-on-empty path.
 */
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.GEMINI_API_KEY ??= 'test-key';

import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  responses: [] as Array<{ text?: string } | Error>,
  prompts: [] as string[],
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = {
      generateContent: async (req: { contents: { parts: Array<{ text: string }> } }) => {
        state.prompts.push(req.contents.parts[0].text);
        const next = state.responses.shift();
        if (next instanceof Error) throw next;
        return next ?? { text: '' };
      },
    };
  },
}));

const { generateQuiz } = await import('../gemini.js');

const GOOD = '```json\n' + JSON.stringify([
  { question: 'q1', concept: 'c1', options: ['a', 'b', 'c'], answer: 1, explanation: 'e1' },
  { question: 'q2', concept: 'c2', options: ['True', 'False'], answer: 0, explanation: 'e2' },
  { question: 'q3', concept: 'c3', options: ['x', 'y'], answer: 1, explanation: 'e3' },
  { question: 'q4 (extra — must be dropped)', concept: 'c4', options: ['x', 'y'], answer: 0 },
]) + '\n```';
const reset = (responses: Array<{ text?: string } | Error>) => {
  state.responses = [...responses];
  state.prompts = [];
};

describe('generateQuiz', () => {
  it('sends the stored lesson text with the topic and returns exactly 3 questions', async () => {
    reset([{ text: GOOD }]);
    const quiz = await generateQuiz({ topic: 'Decimals', lessonText: 'Tenths: one digit after the point.' });
    expect(quiz).toHaveLength(3);
    expect(quiz[0].concept).toBe('c1');
    expect(state.prompts[0]).toContain('Decimals');
    expect(state.prompts[0]).toContain('Tenths');
  });

  it('drops malformed entries and keeps valid ones', async () => {
    const mixed = '```json\n' + JSON.stringify([
      { question: 'ok', options: ['a', 'b'], answer: 0 },
      { question: 'bad-options', options: ['only'], answer: 0 },
      { question: 'bad-answer', options: ['a', 'b'], answer: 9 },
      'not an object',
    ]) + '\n```';
    reset([{ text: mixed }]);
    const quiz = await generateQuiz({ topic: 'T', lessonText: 'x' });
    expect(quiz).toHaveLength(1);
    expect(quiz[0].question).toBe('ok');
  });

  it('retries once when the first response has no valid JSON', async () => {
    reset([{ text: 'no json here' }, { text: GOOD }]);
    const quiz = await generateQuiz({ topic: 'T', lessonText: 'x' });
    expect(quiz).toHaveLength(3);
    expect(state.prompts).toHaveLength(2);
  });

  it('throws the upstream error when every attempt fails', async () => {
    const err = new Error('Resource has been exhausted (quota)') as Error & { status: number };
    err.status = 429;
    reset([err, err]);
    await expect(generateQuiz({ topic: 'T', lessonText: 'x' })).rejects.toThrow(/quota/);
  });
});
