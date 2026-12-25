/**
 * The voice manager's playback defaults — the rate must land on a natural,
 * relaxed pace (raw Piper clips read slightly fast at 1.0).
 */
import { describe, expect, it } from 'vitest';
import { voice } from '../voice';

describe('voice manager rate', () => {
  it('defaults to a natural 0.9 pace', () => {
    expect(voice.getRate()).toBe(0.9);
  });

  it('clamps live adjustments to the 0.75–1.5 range', () => {
    voice.setRate(5);
    expect(voice.getRate()).toBe(1.5);
    voice.setRate(0);
    expect(voice.getRate()).toBe(0.75);
    voice.setRate(0.9); // restore the default for other tests
    expect(voice.getRate()).toBe(0.9);
  });
});
