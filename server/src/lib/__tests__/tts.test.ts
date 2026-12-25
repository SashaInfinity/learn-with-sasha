/**
 * Voice pipeline tests: WAV wrapping correctness, the official voice list,
 * and the engine chain — Gemini voice first, Piper fallback only on Gemini
 * failure, phrase cache preventing re-synthesis.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../config.js', () => ({
  config: { geminiApiKey: 'test-key', geminiModel: 'gemini-2.5-flash', ttsUrl: 'http://piper.test' },
}));

const state = vi.hoisted(() => ({ geminiCalls: 0, geminiFails: false, piperCalls: 0 }));

vi.mock('@google/genai', () => ({
  Modality: { TEXT: 'TEXT', IMAGE: 'IMAGE', AUDIO: 'AUDIO' },
  GoogleGenAI: class {
    models = {
      generateContent: async () => {
        state.geminiCalls += 1;
        if (state.geminiFails) throw new Error('429 quota');
        // 4800 samples of silence ≈ 0.2 s of 24 kHz PCM16.
        return {
          candidates: [
            { content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: Buffer.alloc(9600).toString('base64') } }] } },
          ],
        };
      },
    };
  },
}));

const piperMock = vi.hoisted(() =>
  vi.fn(async () => ({
    ok: true,
    arrayBuffer: async () => {
      const h = Buffer.alloc(44);
      h.write('RIFF', 0, 'ascii');
      return new Uint8Array(h).buffer;
    },
  })),
);
vi.stubGlobal('fetch', piperMock);

const { pcm16ToWav, synthesize, GEMINI_TTS_VOICE, GEMINI_TTS_VOICES } = await import('../tts.js');

function header(buf: Buffer) {
  return {
    riff: buf.toString('ascii', 0, 4),
    wave: buf.toString('ascii', 8, 12),
    format: buf.toString('ascii', 12, 16),
    channels: buf.readUInt16LE(22),
    rate: buf.readUInt32LE(24),
    bits: buf.readUInt16LE(34),
    dataSize: buf.readUInt32LE(40),
  };
}

describe('pcm16ToWav', () => {
  it('builds a correct 44-byte PCM WAV header', () => {
    const pcm = Buffer.alloc(4800); // 2400 samples
    const wav = pcm16ToWav(pcm);
    expect(wav.length).toBe(44 + 4800);
    const h = header(wav);
    expect(h.riff).toBe('RIFF');
    expect(h.wave).toBe('WAVE');
    expect(h.format).toBe('fmt ');
    expect(h.channels).toBe(1);
    expect(h.rate).toBe(24000);
    expect(h.bits).toBe(16);
    expect(h.dataSize).toBe(4800);
  });
});

describe('voice configuration', () => {
  it('the selected voice is an official Gemini prebuilt voice', () => {
    expect(GEMINI_TTS_VOICES).toContain('Charon');
    expect(GEMINI_TTS_VOICES).toContain(GEMINI_TTS_VOICE as (typeof GEMINI_TTS_VOICES)[number]);
  });
  it('exposes the full official catalogue', () => {
    expect(GEMINI_TTS_VOICES.length).toBe(30);
  });
});

describe('synthesize engine chain', () => {
  afterEach(() => {
    state.geminiFails = false;
  });

  it('uses the Gemini voice by default (Piper untouched)', async () => {
    state.geminiCalls = 0;
    state.piperCalls = 0;
    const wav = await synthesize('engine check one');
    expect(wav.length).toBeGreaterThan(44);
    expect(state.geminiCalls).toBe(1);
    expect(piperMock.mock.calls.length).toBe(0);
  });

  it('returns a valid WAV from the Gemini path', async () => {
    const wav = await synthesize('engine check two');
    expect(header(wav).wave).toBe('WAVE');
    expect(header(wav).rate).toBe(24000);
  });

  it('falls back to Piper when Gemini fails, and keeps working', async () => {
    state.geminiFails = true;
    const wav = await synthesize('fallback check');
    expect(wav.length).toBeGreaterThanOrEqual(44);
    expect(piperMock.mock.calls.length).toBeGreaterThanOrEqual(1);
    state.geminiFails = false;
    const wav2 = await synthesize('recovery check');
    expect(header(wav2).rate).toBe(24000);
  });

  it('cache prevents re-synthesis of the same phrase', async () => {
    state.geminiCalls = 0;
    await synthesize('cached phrase');
    const after = state.geminiCalls;
    await synthesize('cached phrase');
    expect(state.geminiCalls).toBe(after);
  });
});
