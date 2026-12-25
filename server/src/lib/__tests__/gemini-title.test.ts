/**
 * generateChatTitle: one small Gemini call per session (first exchange only),
 * cleaned output, transient-error retry, hard errors thrown for the caller's
 * deterministic fallback.
 */
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.GEMINI_API_KEY ??= 'test-key';

import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  responses: [] as Array<{ text?: string } | Error>,
  calls: [] as string[], // captured prompt text per SDK call
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = {
      generateContent: async (req: { contents: { parts: Array<{ text: string }> } }) => {
        state.calls.push(req.contents.parts[0].text);
        const next = state.responses.shift();
        if (next instanceof Error) throw next;
        return next ?? { text: '' };
      },
    };
  },
}));

const { generateChatTitle } = await import('../gemini.js');

const reset = (responses: Array<{ text?: string } | Error>) => {
  state.responses = [...responses];
  state.calls = [];
};

describe('generateChatTitle', () => {
  it('returns a cleaned title from the model output', async () => {
    reset([{ text: '  "Adding Fractions"\n' }]);
    await expect(
      generateChatTitle({ kind: 'chat', firstMessage: 'can you explain adding fractions?' }),
    ).resolves.toBe('Adding Fractions');
    expect(state.calls).toHaveLength(1);
    expect(state.calls[0]).toContain('adding fractions');
  });

  it('retries once on transient errors', async () => {
    const err = new Error('Resource has been exhausted (quota)') as Error & { status: number };
    err.status = 429;
    reset([err, { text: 'Quadratic Equations' }]);
    await expect(
      generateChatTitle({ kind: 'solver', firstMessage: 'Solve 2x² + 5x - 3 = 0' }),
    ).resolves.toBe('Quadratic Equations');
    expect(state.calls).toHaveLength(2);
  });

  it('fails fast on hard errors (caller uses its fallback)', async () => {
    const err = new Error('API key not valid') as Error & { status: number };
    err.status = 401;
    reset([err, { text: 'never reached' }]);
    await expect(
      generateChatTitle({ kind: 'chat', firstMessage: 'hi' }),
    ).rejects.toThrow(/API key/);
    expect(state.calls).toHaveLength(1);
  });

  it('treats an empty/blocked model reply as a failure after retry', async () => {
    reset([{ text: '' }, { text: '   ' }]);
    await expect(generateChatTitle({ kind: 'chat', firstMessage: 'hi' })).rejects.toThrow();
    expect(state.calls).toHaveLength(2);
  });
});
