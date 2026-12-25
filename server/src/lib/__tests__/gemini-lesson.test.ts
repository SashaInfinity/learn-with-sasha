/**
 * generateLesson resilience: transient upstream errors are retried, empty
 * (safety-blocked) responses fall back to the simplified prompt, and only
 * genuine failures throw. The Gemini SDK is mocked.
 */
import { describe, expect, it, vi } from 'vitest';

// Env must be set BEFORE gemini.ts (→ config.ts) evaluates; a static import
// would be hoisted above these lines, so import dynamically instead.
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.GEMINI_API_KEY ??= 'test-key';

const state = vi.hoisted(() => ({
  /** Queued responses: `{ text }` or an Error to throw. */
  responses: [] as Array<{ text?: string } | Error>,
  /** Captured system instructions, one per SDK call. */
  prompts: [] as string[],
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = {
      generateContent: async (req: { config: { systemInstruction: string } }) => {
        state.prompts.push(req.config.systemInstruction);
        const next = state.responses.shift();
        if (next instanceof Error) throw next;
        return next ?? { text: '' };
      },
    };
  },
  Modality: { TEXT: 'TEXT', IMAGE: 'IMAGE' },
}));

vi.mock('../images.js', () => ({
  generateConceptImage: async () => null,
}));

const { generateLesson } = await import('../gemini.js');

const ARGS = {
  name: 'Demo',
  interests: 'football, music',
  topic: 'Fractions',
  language: 'English',
  hasUploadedNote: false,
  level: 'intermediate' as const,
};
const GOOD = `{**Concept Overview:**\nParts of a whole.\n\n**Step-by-Step Lesson:**\n### What it is\nTop counts.\n\n**Illustration / Visual Idea:**\nPizza.\n\n**Summary:**\n- One line.\n\n**Key Points & Quiz:**\n- Key Points: Match bottoms.\n- Quiz:\n\`\`\`json\n[{"question":"1/2>1/4?","options":["True","False"],"answer":0,"explanation":"Yes."}]\n\`\`\`}`;
const reset = (responses: Array<{ text?: string } | Error>) => {
  state.responses = [...responses];
  state.prompts = [];
};

describe('generateLesson resilience', () => {
  it('returns the lesson when the first call succeeds', async () => {
    reset([{ text: GOOD }]);
    const { lesson } = await generateLesson(ARGS);
    expect(lesson.overview).toContain('Parts of a whole');
    expect(state.prompts).toHaveLength(1);
  });

  it('retries once on transient (rate-limit) errors and succeeds', async () => {
    const err = new Error('Resource has been exhausted (quota)') as Error & { status: number };
    err.status = 429;
    reset([err, { text: GOOD }]);
    const { lesson } = await generateLesson(ARGS);
    expect(lesson.overview).toContain('Parts of a whole');
    expect(state.prompts).toHaveLength(2);
  });

  it('falls back to the simplified prompt when the full one returns empty (safety block)', async () => {
    reset([{ text: '' }, { text: GOOD }]);
    const { lesson } = await generateLesson(ARGS);
    expect(lesson.overview).toContain('Parts of a whole');
    expect(state.prompts).toHaveLength(2);
    expect(state.prompts[0]).toContain('Tie examples to their interests');
    expect(state.prompts[1]).toContain('Do NOT reference the student');
  });

  it('fails fast on non-transient errors (e.g. invalid key) without retrying', async () => {
    const err = new Error('API key not valid') as Error & { status: number };
    err.status = 401;
    reset([err, { text: GOOD }]);
    await expect(generateLesson(ARGS)).rejects.toThrow(/API key/);
    expect(state.prompts).toHaveLength(1);
  });

  it('throws the upstream error when every attempt fails', async () => {
    const err = new Error('Resource has been exhausted (quota)') as Error & { status: number };
    err.status = 429;
    reset([err, err, err]);
    await expect(generateLesson(ARGS)).rejects.toThrow(/quota/);
  });
});
