/**
 * Visual explainer tests: the educational prompt builder (style selection,
 * context binding, clamping, determinism) and the API failure classifier
 * that powers the modal's error messages.
 */
import { describe, expect, it, vi } from 'vitest';

// images.ts pulls the Gemini key from config at import time — mock it (the
// established pattern in this suite) instead of relying on env ordering.
vi.mock('../config.js', () => ({
  config: { geminiApiKey: 'test-key', geminiModel: 'gemini-2.5-flash' },
}));

import { autoStyle, buildVisualPrompt, visualAlt, VISUAL_STYLES } from '../visuals.js';
import { classifyError, extractRetrySeconds, QUOTA_EXHAUSTED_MESSAGE } from '../images.js';

describe('buildVisualPrompt', () => {
  it('includes the topic and the educational rules', () => {
    const p = buildVisualPrompt({ topic: 'photosynthesis' });
    expect(p).toContain('Topic: photosynthesis');
    expect(p).toContain('simple and uncluttered');
    expect(p).toContain('readable labels');
  });

  it('binds the prompt to the lesson context when provided', () => {
    const p = buildVisualPrompt({
      topic: 'Human Heart',
      context: 'The lesson covers the four chambers and the valves.',
    });
    expect(p).toContain('four chambers and the valves');
    expect(p).toContain('match this lesson content');
  });

  it('applies the chosen style directive', () => {
    const p = buildVisualPrompt({ topic: 'water cycle', style: 'process' });
    expect(p).toContain('process flow');
    expect(p).toContain('numbered stages connected by arrows');
  });

  it('auto-detects a sensible style from the topic wording', () => {
    expect(autoStyle('network topology diagram').id).toBe('diagram');
    expect(autoStyle('the water cycle process').id).toBe('process');
    expect(autoStyle('compare TCP vs UDP').id).toBe('comparison');
    expect(autoStyle('solving quadratic equations').id).toBe('math');
    // Anything unmatched falls back to a concept illustration.
    expect(autoStyle('something completely unrelated').id).toBe('concept');
  });

  it('is deterministic for identical input (disk cache safety)', () => {
    const a = buildVisualPrompt({ topic: 'solar system', style: 'auto' });
    const b = buildVisualPrompt({ topic: 'solar system', style: 'auto' });
    expect(a).toBe(b);
  });

  it('clamps oversized topics and contexts', () => {
    const p = buildVisualPrompt({ topic: 'x'.repeat(5000), context: 'y'.repeat(9000) });
    // 300 (topic) + 1500 (context) + fixed framing/directive text ≈ 2.3k max.
    expect(p.length).toBeLessThan(2400);
    // The un-clamped remainder must not have leaked through.
    expect(p.length).toBeGreaterThan(1800);
  });

  it('normalises whitespace so cache keys stay stable', () => {
    const a = buildVisualPrompt({ topic: '  black   holes  ' });
    const b = buildVisualPrompt({ topic: 'black holes' });
    expect(a).toBe(b);
  });

  it('exposes a full, distinct style catalogue', () => {
    const ids = VISUAL_STYLES.map((s) => s.id);
    expect(new Set(ids).size).toBe(VISUAL_STYLES.length);
    expect(ids).toContain('auto');
    expect(VISUAL_STYLES.length).toBeGreaterThanOrEqual(9);
  });

  it('builds a concise alt text', () => {
    expect(visualAlt('Photosynthesis', 'Labelled diagram')).toBe(
      'AI-generated labelled diagram about Photosynthesis',
    );
  });
});

describe('classifyError', () => {
  const withStatus = (msg: string, status?: number) =>
    Object.assign(new Error(msg), status ? { status } : {});

  it('maps quota/rate failures to rate_limited', () => {
    expect(classifyError(withStatus('Resource has been exhausted', 429)).code).toBe('rate_limited');
    expect(classifyError(withStatus('user rate limit reached')).code).toBe('rate_limited');
  });

  it('distinguishes a DAILY quota with the exact product message + real reset hint', () => {
    const e = classifyError(
      withStatus(
        '...per day limit exceeded on Free Tier...Please retry in 19h54m18s...{"retryDelay":"71658s"}',
        429,
      ),
    );
    expect(e.code).toBe('rate_limited');
    if (e.code !== 'rate_limited') return;
    expect(e.daily).toBe(true);
    expect(e.message).toContain(
      'Image generation has temporarily reached its usage limit. Your lessons and learning progress are safe. Please try again after the quota resets.',
    );
    // Reset hint comes from Google's own retry delay — never a guess.
    expect(e.message).toContain('resets in about 20 hours');
    expect(e.retryInMinutes).toBeGreaterThan(1100);
  });

  it('a daily quota WITHOUT retry info shows no reset time (never misleading)', () => {
    const e = classifyError(withStatus('quota exceeded per day', 429));
    if (e.code !== 'rate_limited') return;
    expect(e.daily).toBe(true);
    expect(e.message).not.toMatch(/resets in about/);
    expect(e.message).toContain('temporarily reached its usage limit');
  });

  it('short blips keep the friendly try-again message', () => {
    const e = classifyError(withStatus('rate limited {"retryDelay":"42s"}', 429));
    if (e.code !== 'rate_limited') return;
    expect(e.daily).toBe(false);
    expect(e.message).toContain('try again in a minute');
    expect(e.message).not.toContain('usage limit');
  });

  it('maps unknown models to unsupported_model', () => {
    expect(classifyError(withStatus('models/xyz is not found', 404)).code).toBe(
      'unsupported_model',
    );
  });

  it('maps deadline problems to timeout', () => {
    expect(classifyError(withStatus('deadline exceeded')).code).toBe('timeout');
  });

  it('everything else is a generic api_error with a friendly message', () => {
    const e = classifyError(new Error('socket hang up'));
    expect(e.code).toBe('api_error');
    expect(e.message).not.toContain('socket');
  });
});

describe('extractRetrySeconds', () => {
  it('parses the RetryInfo JSON form', () => {
    expect(extractRetrySeconds('{"retryDelay":"71658s"}')).toBe(71658);
  });
  it('parses the human form', () => {
    expect(extractRetrySeconds('Please retry in 19h54m18s.')).toBe(19 * 3600 + 54 * 60 + 18);
    expect(extractRetrySeconds('Please retry in 5m30s.')).toBe(330);
  });
  it('returns null when Google supplied nothing', () => {
    expect(extractRetrySeconds('plain failure')).toBeNull();
  });
});

describe('QUOTA_EXHAUSTED_MESSAGE (product copy)', () => {
  it('matches the required wording exactly', () => {
    expect(QUOTA_EXHAUSTED_MESSAGE).toBe(
      'Image generation has temporarily reached its usage limit. Your lessons and learning progress are safe. Please try again after the quota resets.',
    );
  });
});
