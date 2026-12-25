/**
 * Circuit breaker + usage tracking, exercised through generateImage with a
 * mocked Gemini SDK: after Google reports a DAILY quota failure, further
 * requests must fail fast WITHOUT another API call, carry the exact product
 * message, and be counted in the persisted usage file.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';

// Store must be redirected BEFORE images.js initialises (module-level const).
const TMP_STORE = vi.hoisted(() => {
  const os = require('node:os') as typeof import('node:os');
  const path = require('node:path') as typeof import('node:path');
  const dir = path.join(os.tmpdir(), `lws-img-test-${Date.now()}`);
  process.env.IMAGE_STORE_DIR = dir;
  return dir;
});

vi.mock('../config.js', () => ({
  config: { geminiApiKey: 'test-key', geminiModel: 'gemini-2.5-flash' },
}));

const state = vi.hoisted(() => ({ sdkCalls: 0, failures: 0 }));

vi.mock('@google/genai', () => ({
  Modality: { TEXT: 'TEXT', IMAGE: 'IMAGE' },
  GoogleGenAI: class {
    models = {
      generateContent: async () => {
        state.sdkCalls += 1;
        const err = new Error(
          'quota exceeded: per day limit exceeded on Free Tier. Please retry in 19h54m18s. {"retryDelay":"71658s"}',
        ) as Error & { status: number };
        err.status = 429;
        throw err;
      },
    };
  },
}));

import { generateImage, getUsage, getQuotaStatus, usageFlushed } from '../images.js';
import { rmSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

afterAll(() => {
  rmSync(TMP_STORE, { recursive: true, force: true });
});

describe('quota circuit breaker', () => {
  it('first call hits Google and trips the breaker (daily)', async () => {
    const r1 = await generateImage('educational test prompt alpha', { userId: 7 });
    expect(r1.ok).toBe(false);
    if (!r1.ok) {
      expect(r1.error.code).toBe('rate_limited');
      if (r1.error.code === 'rate_limited') {
        expect(r1.error.daily).toBe(true);
        expect(r1.error.message).toContain('temporarily reached its usage limit');
        expect(r1.error.retryInMinutes).toBeGreaterThan(1100);
      }
    }
    expect(state.sdkCalls).toBe(1);
    expect(getQuotaStatus().available).toBe(false);
    expect(getQuotaStatus().dailyExhausted).toBe(true);
  });

  it('subsequent calls fail FAST without touching the API', async () => {
    const t0 = Date.now();
    const r2 = await generateImage('educational test prompt beta', { userId: 7 });
    const elapsed = Date.now() - t0;
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error.code).toBe('rate_limited');
    // No new SDK call — the breaker short-circuited.
    expect(state.sdkCalls).toBe(1);
    expect(elapsed).toBeLessThan(500);
  });

  it('blocked requests are counted in the persisted usage file', async () => {
    await usageFlushed(); // counters are write-behind — wait for the writes
    const usage = await getUsage();
    expect(usage.blockedQuota).toBeGreaterThanOrEqual(2);
    expect(existsSync(join(TMP_STORE, 'usage.json'))).toBe(true);
    const raw = JSON.parse(readFileSync(join(TMP_STORE, 'usage.json'), 'utf8'));
    expect(raw.blockedQuota).toBeGreaterThanOrEqual(2);
  });

  it('quota status exposes the real retry window from Google', () => {
    const q = getQuotaStatus();
    expect(q.available).toBe(false);
    expect(q.retryInMinutes).toBeGreaterThan(1100); // ~19.9h as Google reported
  });
});
