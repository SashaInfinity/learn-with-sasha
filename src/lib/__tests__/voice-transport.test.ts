/**
 * Voice manager transport handling: a failed /api/tts request (e.g. 401 when
 * a speak() races logout) must settle cleanly — no lingering "generating"
 * state, no dangling speakingText.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const { voice } = await import('../voice');

afterEach(() => {
  fetchMock.mockReset();
  voice.stop();
});

describe('voice.speak transport failures', () => {
  it('settles quietly when /api/tts answers 401 (no session)', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"error":"unauthorized"}', { status: 401 }),
    );
    await voice.speak('Hello there');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(voice.isFetching()).toBe(false);
    expect(voice.isSpeaking()).toBe(false);
    expect(voice.getSpeakingText()).toBe('');
  });

  it('settles quietly on server errors too (voice is best-effort)', async () => {
    fetchMock.mockResolvedValue(new Response('{"error":"busy"}', { status: 503 }));
    await voice.speak('Hello there');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(voice.isFetching()).toBe(false);
    expect(voice.getSpeakingText()).toBe('');
  });

  it('aborts after the first chunk failure — no further chunk fetches', async () => {
    fetchMock.mockResolvedValue(new Response('{"error":"busy"}', { status: 503 }));
    await voice.speak('First sentence here. Second sentence follows. Third one.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.body).toBe(
      JSON.stringify({ text: 'First sentence here.' }),
    );
    expect(voice.isFetching()).toBe(false);
    expect(voice.isSpeaking()).toBe(false);
  });

  it('marks markdown-only text as nothing to say (no fetch)', async () => {
    await voice.speak('```\nconst x = 1;\n```');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(voice.isFetching()).toBe(false);
  });
});
