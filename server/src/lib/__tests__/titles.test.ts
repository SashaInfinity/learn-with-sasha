/**
 * Title helpers: the deterministic fallback + sanitiser that guarantee every
 * session gets a short, clean, non-generic title even without the model.
 */
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.GEMINI_API_KEY ??= 'test-key';

import { describe, expect, it } from 'vitest';
import {
  cleanGeneratedTitle,
  fallbackTitle,
  isDefaultTitle,
  DEFAULT_SESSION_TITLE,
} from '../titles.js';

describe('isDefaultTitle', () => {
  it('treats null/empty/placeholder as untitled', () => {
    expect(isDefaultTitle(null)).toBe(true);
    expect(isDefaultTitle('')).toBe(true);
    expect(isDefaultTitle('   ')).toBe(true);
    expect(isDefaultTitle(DEFAULT_SESSION_TITLE)).toBe(true);
    expect(isDefaultTitle('Adding Fractions')).toBe(false);
  });
});

describe('cleanGeneratedTitle', () => {
  it('strips quotes, markdown and wrapping whitespace', () => {
    expect(cleanGeneratedTitle('  "Adding Fractions"  ')).toBe('Adding Fractions');
    expect(cleanGeneratedTitle('`Solving **Quadratic Equations**`')).toBe(
      'Solving Quadratic Equations',
    );
  });

  it('collapses newlines and drops trailing punctuation', () => {
    expect(cleanGeneratedTitle('Prime\nNumbers.')).toBe('Prime Numbers');
  });

  it('caps length without splitting a word', () => {
    const long = 'A Very Long Conversational Title About The Intricacies Of Fraction Addition';
    const out = cleanGeneratedTitle(long)!;
    expect(out.length).toBeLessThanOrEqual(60);
    expect(out.endsWith(' ')).toBe(false);
  });

  it('returns null for unusable output', () => {
    expect(cleanGeneratedTitle('')).toBeNull();
    expect(cleanGeneratedTitle('   ```   ')).toBeNull();
    expect(cleanGeneratedTitle(null)).toBeNull();
  });
});

describe('fallbackTitle', () => {
  it('strips stacked filler phrases down to the topic', () => {
    expect(fallbackTitle('chat', 'Hey Sasha, can you explain the Pythagorean theorem?')).toBe(
      'The Pythagorean theorem',
    );
  });

  it('uses the first clause only', () => {
    expect(fallbackTitle('chat', 'What are prime numbers? Also what about factors?')).toBe(
      'Prime numbers',
    );
  });

  it('capitalises and caps length', () => {
    expect(fallbackTitle('chat', 'please help me understand least common multiples')).toBe(
      'Understand least common multiples',
    );
    const long = fallbackTitle('chat', 'x'.repeat(200));
    expect(long.length).toBeLessThanOrEqual(48);
  });

  it('falls back per kind when the text is empty', () => {
    expect(fallbackTitle('solver', '')).toBe('Math problem');
    expect(fallbackTitle('lesson', null)).toBe('Lesson');
    expect(fallbackTitle('chat', undefined)).toBe('New chat');
  });

  it('keeps problem statements readable', () => {
    expect(fallbackTitle('solver', 'Solve 2x² + 5x - 3 = 0')).toBe('2x² + 5x - 3 = 0');
  });
});
