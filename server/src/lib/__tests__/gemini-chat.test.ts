/**
 * chatReply resilience + efficiency: exactly ONE Gemini call per message
 * (the old implementation replayed every historical turn as its own call),
 * with the recent transcript embedded and a retry for transient errors.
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

const { chatReply } = await import('../gemini.js');

const CTX = { name: 'Demo', topic: 'Fractions', interests: 'football', language: 'English' };
const HISTORY = Array.from({ length: 12 }, (_, i) => ({
  role: (i % 2 === 0 ? 'user' : 'model') as 'user' | 'model',
  text: `turn ${i}`,
}));
const reset = (responses: Array<{ text?: string } | Error>) => {
  state.responses = [...responses];
  state.calls = [];
};

describe('chatReply', () => {
  it('makes exactly ONE Gemini call, with the recent transcript embedded', async () => {
    reset([{ text: 'Sure!' }]);
    const reply = await chatReply({ history: HISTORY, message: 'help me', context: CTX });
    expect(reply).toBe('Sure!');
    expect(state.calls).toHaveLength(1);
    // Only the LAST 8 turns ride along as context…
    expect(state.calls[0]).toContain('turn 4');
    expect(state.calls[0]).not.toContain('turn 3');
    // …and the new message is there.
    expect(state.calls[0]).toContain('help me');
  });

  it('handles a message with no history', async () => {
    reset([{ text: 'Hello!' }]);
    const reply = await chatReply({ history: [], message: 'hi', context: CTX });
    expect(reply).toBe('Hello!');
    expect(state.calls[0]).not.toContain('Recent conversation');
  });

  it('retries once on transient errors and succeeds', async () => {
    const err = new Error('Resource has been exhausted (quota)') as Error & { status: number };
    err.status = 429;
    reset([err, { text: 'Back online!' }]);
    const reply = await chatReply({ history: [], message: 'hi', context: CTX });
    expect(reply).toBe('Back online!');
    expect(state.calls).toHaveLength(2);
  });

  it('fails fast on hard errors without retrying', async () => {
    const err = new Error('API key not valid') as Error & { status: number };
    err.status = 401;
    reset([err, { text: 'nope' }]);
    await expect(chatReply({ history: [], message: 'hi', context: CTX })).rejects.toThrow(
      /API key/,
    );
    expect(state.calls).toHaveLength(1);
  });
});
