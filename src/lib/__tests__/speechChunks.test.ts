/**
 * Speech chunking: markdown stripping + sentence splitting. The first chunk
 * must stay small (fast audio start) and decimals must never split.
 */
import { describe, expect, it } from 'vitest';
import { splitIntoSpeechChunks, stripMarkdown } from '../speechChunks';

describe('stripMarkdown', () => {
  it('strips bold/italic markers but keeps the words', () => {
    expect(stripMarkdown('**Lesson — Fractions** and *parts* of a whole')).toBe(
      'Lesson — Fractions and parts of a whole',
    );
  });

  it('drops fenced code blocks entirely', () => {
    const md = 'Here is the idea.\n\n```js\nconst x = 1;\n```\n\nThat is it.';
    expect(stripMarkdown(md)).toBe('Here is the idea. That is it.');
  });

  it('unwraps links and images to their text', () => {
    expect(stripMarkdown('See [Khan Academy](https://khan.org) now')).toBe(
      'See Khan Academy now',
    );
    expect(stripMarkdown('![a pie chart](pie.png) shows it')).toBe(
      'a pie chart shows it',
    );
  });

  it('removes heading markers, bullets and blockquotes', () => {
    const md = '### Steps\n\n> First do this.\n\n- Add one\n- Then two';
    expect(stripMarkdown(md)).toBe('Steps First do this. Add one Then two');
  });

  it('drops table separators and reads cells as pauses', () => {
    const md = '| Term | Meaning |\n| --- | --- |\n| Pie | 3.14 |';
    expect(stripMarkdown(md)).toBe('Term, Meaning Pie, 3.14');
  });

  it('keeps snake_case words intact', () => {
    expect(stripMarkdown('the total_sum variable matters')).toBe(
      'the total_sum variable matters',
    );
  });
});

describe('splitIntoSpeechChunks', () => {
  it('returns a single chunk for short text', () => {
    expect(splitIntoSpeechChunks('Hello there!')).toEqual(['Hello there!']);
  });

  it('returns nothing for blank text', () => {
    expect(splitIntoSpeechChunks('   ')).toEqual([]);
  });

  it('splits on sentence ends but never inside decimals', () => {
    const text = 'Pi is 3.14 roughly. It is used in circles!';
    expect(splitIntoSpeechChunks(text)).toEqual([
      'Pi is 3.14 roughly.',
      'It is used in circles!',
    ]);
  });

  it('keeps the first chunk under the fast-start budget', () => {
    const sentences = Array.from(
      { length: 8 },
      (_, i) => `Sentence number ${i} is a reasonably short one.`,
    ).join(' ');
    const chunks = splitIntoSpeechChunks(sentences);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].length).toBeLessThanOrEqual(120);
  });

  it('breaks a single endless sentence on commas and words', () => {
    const endless =
      'To solve it you first group the terms, then factor the common part, ' +
      'after that you apply the zero product property, and finally you check ' +
      'both roots back in the original equation to be sure they are valid.';
    const chunks = splitIntoSpeechChunks(endless, { chunkMax: 120 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      // Word-boundary splits can overshoot by one word; allow modest slack.
      expect(chunk.length).toBeLessThanOrEqual(120 + 12);
    }
  });

  it('respects an explicit override of the chunk budgets', () => {
    const text = 'One sentence here. Another one follows. A third appears.';
    const tight = splitIntoSpeechChunks(text, { firstChunkMax: 15, chunkMax: 200 });
    expect(tight[0]).toBe('One sentence');
    expect(tight).toHaveLength(2);
  });
});
