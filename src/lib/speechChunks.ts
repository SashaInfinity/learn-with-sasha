/**
 * Speech chunking: turning a chat reply into speakable pieces.
 *
 * The TTS backend (Piper) synthesizes on the CPU — a full 500-character reply
 * can take several seconds before ANY audio exists. Speaking in sentence-sized
 * chunks lets playback start after the FIRST chunk synthesizes (~a fraction of
 * a second) while the rest is generated during playback.
 *
 * Two steps:
 *   1. stripMarkdown — replies are markdown; synthesizing "**bold**" or a
 *      heading hash aloud is noise, so the markup is reduced to plain prose
 *      first. Fenced code blocks are dropped entirely.
 *   2. splitIntoSpeechChunks — the first chunk is kept short (fast audio
 *      start); later chunks bundle a few sentences (fewer requests).
 */

/** Reduce a markdown message to plain, speakable prose. */
export function stripMarkdown(text: string): string {
  return (
    text
      // Fenced code blocks — reading code aloud is noise.
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/~~~[\s\S]*?~~~/g, ' ')
      // Images ![alt](url) -> alt, links [text](url) -> text.
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      // Inline code markers.
      .replace(/`([^`]*)`/g, '$1')
      // Heading markers and setext underlines.
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^\s*=+\s*$/gm, '')
      .replace(/^\s*-+\s*$/gm, '')
      // Blockquotes and list bullets (leading -, *, +, or digits).
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/^\s*\d+[.)]\s+/gm, '')
      // Emphasis markers — strip paired markers, never underscores inside words.
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/(^|\W)\*(?=\S)([^*]*?\S)\*(?=\W|$)/g, '$1$2')
      .replace(/(^|\W)_(?=\S)([^_]*?\S)_(?=\W|$)/g, '$1$2')
      // Horizontal rules.
      .replace(/^\s*([-*_]\s*){3,}$/gm, ' ')
      // Tables: drop separator rows (|---|---|), unwrap the edge pipes of the
      // remaining rows, and read inner pipes as pauses.
      .replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, (m) => (m.includes('-') ? ' ' : m))
      .replace(/^\s*\|/gm, '')
      .replace(/\|\s*$/gm, '')
      .replace(/\s*\|\s*/g, ', ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

export interface SpeechChunkOptions {
  /** Target max length of the first chunk — small so audio starts fast. */
  firstChunkMax?: number;
  /** Target max length of every later chunk. */
  chunkMax?: number;
}

const DEFAULTS = { firstChunkMax: 120, chunkMax: 220 };

/** Split one (possibly huge) sentence on commas / words into <= max pieces. */
function hardSplit(sentence: string, max: number): string[] {
  if (sentence.length <= max) return [sentence];
  // Prefer comma boundaries (a natural pause), fall back to word boundaries.
  const pieces = sentence
    .split(/(?<=,)\s+/)
    .flatMap((clause) => (clause.length > max ? clause.split(' ') : [clause]));
  const out: string[] = [];
  let cur = '';
  for (const piece of pieces) {
    const candidate = cur ? `${cur} ${piece}` : piece;
    if (candidate.length > max && cur) {
      out.push(cur);
      cur = piece;
    } else {
      cur = candidate;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Split plain text into speech chunks. Chunk 0 is the FIRST SENTENCE alone
 * (hard-split only if it exceeds `firstChunkMax`) so time-to-first-audio stays
 * as low as possible; later chunks bundle sentences up to `chunkMax`. Sentence
 * ends are `.`, `!`, `?`, `…` followed by whitespace — decimals like 3.14 never
 * split.
 */
export function splitIntoSpeechChunks(
  text: string,
  opts: SpeechChunkOptions = {},
): string[] {
  const { firstChunkMax, chunkMax } = { ...DEFAULTS, ...opts };
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const sentences = clean.split(/(?<=[.!?…])\s+/).filter(Boolean);
  if (sentences.length === 0) return [];

  // Fast start: the first sentence plays while the rest is still synthesizing.
  const head = hardSplit(sentences[0], firstChunkMax);
  const chunks: string[] = [head[0]];
  let cur = head.slice(1).join(' ');

  for (const sentence of sentences.slice(1)) {
    for (const piece of hardSplit(sentence, chunkMax)) {
      const candidate = cur ? `${cur} ${piece}` : piece;
      if (candidate.length > chunkMax && cur) {
        chunks.push(cur);
        cur = piece;
      } else {
        cur = candidate;
      }
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}
