/**
 * Concept-image provider — disk-cached Gemini image generation. Failures
 * return null (the lesson ships without an image; the SVG diagram remains
 * the visual fallback). Keys stay server-side; the client only sees URLs.
 */
import os from 'node:os';
import path from 'node:path';

const TEST_IMAGE_DIR = path.join(os.tmpdir(), 'lws-test-images');
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.GEMINI_API_KEY ??= 'test-key';
process.env.IMAGE_STORE_DIR ??= TEST_IMAGE_DIR;

import { rm } from 'node:fs/promises';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  responses: [] as Array<{ ok: true; base64: string } | { ok: false } | Error>,
  calls: [] as string[],
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = {
      generateContent: async (req: { contents: { parts: Array<{ text: string }> } }) => {
        state.calls.push(req.contents.parts[0].text);
        const next = state.responses.shift();
        if (next instanceof Error) throw next;
        if (!next || next.ok === false) return { candidates: [] };
        return {
          candidates: [
            { content: { parts: [{ inlineData: { data: next.base64, mimeType: 'image/png' } }] } },
          ],
        };
      },
    };
  },
  Modality: { TEXT: 'TEXT', IMAGE: 'IMAGE' },
}));

const { generateConceptImage, loadImageFile } = await import('../images.js');

const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4,
]).toString('base64');

beforeEach(async () => {
  await rm(TEST_IMAGE_DIR, { recursive: true, force: true });
  state.responses = [];
  state.calls = [];
});

describe('generateConceptImage', () => {
  it('generates, stores, and serves an image with a stable URL', async () => {
    state.responses = [{ ok: true, base64: PNG }];
    const img = await generateConceptImage('Labeled right triangle', 'SOH-CAH-TOA triangle');
    expect(img).not.toBeNull();
    expect(img!.url).toMatch(/^\/api\/images\/[a-f0-9]{40}\.png$/);
    expect(img!.alt).toBe('SOH-CAH-TOA triangle');
    const stored = await loadImageFile(path.basename(img!.url));
    expect(stored).not.toBeNull();
  });

  it('dedupes: the same prompt never calls the API twice', async () => {
    state.responses = [{ ok: true, base64: PNG }];
    const first = await generateConceptImage('Playlist set diagram', 'alt');
    const second = await generateConceptImage('Playlist set diagram', 'alt');
    expect(second!.url).toBe(first!.url);
    expect(state.calls).toHaveLength(1);
  });

  it('returns null on provider errors (lesson continues without image)', async () => {
    state.responses = [new Error('model not found')];
    expect(await generateConceptImage('x', 'x')).toBeNull();
    state.responses = [{ ok: false }];
    expect(await generateConceptImage('y', 'y')).toBeNull();
  });

  it('refuses non-PNG payloads (safety)', async () => {
    state.responses = [{ ok: true, base64: Buffer.from('<html>not an image').toString('base64') }];
    expect(await generateConceptImage('x', 'x')).toBeNull();
  });
});
