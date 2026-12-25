/**
 * Text-to-speech for Sasha's voice.
 *
 * PRIMARY engine: Gemini TTS (model `gemini-2.5-flash-preview-tts`, env
 * GEMINI_TTS_MODEL) on the SAME server-side Gemini key as everything else,
 * using an officially supported prebuilt voice (GEMINI_TTS_VOICE, default
 * `Charon` — Google's "informative" voice: clear, professional, evenly
 * paced for explanations). Gemini returns raw PCM (24 kHz mono 16-bit);
 * it is wrapped into a WAV buffer here.
 *
 * FALLBACK: if Gemini TTS fails (quota blip, network), synthesis falls back
 * to the local Piper container so speaking never breaks mid-lesson. The
 * fallback is the OLD voice by design — an audible difference tells the
 * student something degraded, and the next successful call returns to the
 * configured Gemini voice automatically.
 *
 * The phrase-level LRU cache is kept: repeated greetings/errors/replies
 * never re-synthesize.
 */
import { GoogleGenAI, Modality } from '@google/genai';
import { config } from './config.js';

const GEMINI_TTS_MODEL = process.env.GEMINI_TTS_MODEL ?? 'gemini-2.5-flash-preview-tts';
export const GEMINI_TTS_VOICE = process.env.GEMINI_TTS_VOICE ?? 'Charon';
const PIPER_VOICE = process.env.PIPER_VOICE ?? 'en_US-lessac-high';

/** Google's officially supported prebuilt TTS voices (Gemini docs). */
export const GEMINI_TTS_VOICES = [
  'Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Leda', 'Orus', 'Aoede',
  'Callirrhoe', 'Autonoe', 'Enceladus', 'Iapetus', 'Umbriel', 'Algieba',
  'Despina', 'Erinome', 'Algenib', 'Rasalgethi', 'Laomedeia', 'Achernar',
  'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi',
  'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat',
] as const;

/** Wrap raw signed 16-bit little-endian mono PCM in a 44-byte WAV header. */
export function pcm16ToWav(pcm: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // audio format: PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/** Synthesize through Gemini TTS; throws with a clear reason on failure. */
async function synthesizeWithGemini(text: string): Promise<Buffer> {
  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
  const res = await ai.models.generateContent({
    model: GEMINI_TTS_MODEL,
    contents: { parts: [{ text }] },
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_TTS_VOICE } } },
    },
  });
  const part = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
  const b64 = part?.inlineData?.data;
  if (!b64) throw new Error('Gemini TTS returned no audio');
  const pcm = Buffer.from(b64, 'base64');
  if (pcm.length < 2) throw new Error('Gemini TTS returned empty audio');
  return pcm16ToWav(pcm);
}

/** The original local Piper path — kept as the failure fallback. */
async function synthesizeWithPiper(text: string): Promise<Buffer> {
  const res = await fetch(`${config.ttsUrl}/v1/audio/speech`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'piper',
      voice: PIPER_VOICE,
      input: text,
      response_format: 'wav',
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => `Piper error (${res.status})`);
    throw new Error(detail);
  }
  return Buffer.from(await res.arrayBuffer());
}

// Simple bounded LRU so repeated phrases (greetings, errors, common replies)
// don't re-synthesize. Keyed by the text; values are WAV buffers.
const CACHE_MAX = 128;
const cache = new Map<string, Buffer>();

/** Which engine produced the last clip (diagnostics/tests). */
export let lastEngine: 'gemini' | 'piper' | null = null;

/** Synthesize text to a WAV buffer: Gemini voice first, Piper fallback,
 *  LRU-cached by phrase. */
export async function synthesize(text: string): Promise<Buffer> {
  const key = text.slice(0, 500);
  const cached = cache.get(key);
  if (cached) {
    // Refresh recency (Map preserves insertion order).
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }

  let buf: Buffer;
  try {
    buf = await synthesizeWithGemini(text);
    lastEngine = 'gemini';
  } catch (err) {
    console.error('[tts] Gemini voice failed, using local fallback:', err);
    buf = await synthesizeWithPiper(text);
    lastEngine = 'piper';
  }

  if (cache.size >= CACHE_MAX) {
    // Evict oldest entry.
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  cache.set(key, buf);
  return buf;
}
