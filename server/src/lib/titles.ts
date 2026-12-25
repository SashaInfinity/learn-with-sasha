/**
 * Session-title helpers.
 *
 * Titles are generated once, from the session's FIRST exchange, and then
 * left alone (the sidebar must stay stable — no retitling on every turn).
 * `generateChatTitle` (gemini.ts) produces the smart title; everything here
 * is the deterministic fallback + sanitising so a title is ALWAYS short,
 * clean and non-empty, even when Gemini is unavailable.
 */

/** Placeholder shown until the session has enough content to title. */
export const DEFAULT_SESSION_TITLE = 'New chat';

/** Sidebar titles render in one truncated line — keep them short. */
export const MAX_TITLE_LENGTH = 60;

/** Trim to at most `max` chars without cutting a word in half. */
function trimToLength(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  // No space at all (one long word/token) — hard cut is the only option.
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd();
}

function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** True when a session title is still the placeholder → safe to auto-title. */
export function isDefaultTitle(title: string | null | undefined): boolean {
  return !title || title.trim() === '' || title === DEFAULT_SESSION_TITLE;
}

/**
 * Clean a model-produced (or any raw) title: strip quotes/backticks/newlines,
 * collapse whitespace, cap the length, ensure non-empty. Returns null when
 * nothing usable remains (caller falls back to `fallbackTitle`).
 */
export function cleanGeneratedTitle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, ' ') // stray code fences
    .replace(/["'`*#_]+/g, ' ') // markdown emphasis / quotes
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?:;,\-–—]+$/, '')
    .trim();
  if (!cleaned) return null;
  return capitalizeFirst(trimToLength(cleaned, MAX_TITLE_LENGTH));
}

/** Leading fillers that carry no topic — stripped before using a message as
 *  the fallback title ("hey sasha can you explain fractions" → "Fractions"). */
const FILLER_PREFIX =
  /^(?:hey|hi|hello|yo|please|pls|can\s+you|could\s+you|will\s+you|would\s+you|i\s+want\s+to|i\s+need\s+to|i\s+would\s+like\s+to|help\s+me\s+(?:with|to)?|sasha,?|explain|teach\s+me|tell\s+me\s+about|what\s+is|what\s+are|what's|whats|how\s+do\s+i|how\s+to|solve|simplify)\b[\s,.-]*/i;

/**
 * Deterministic fallback title from the user's first message, used when the
 * title model call fails. Kind-specific when the text yields nothing.
 */
export function fallbackTitle(kind: string, text: string | null | undefined): string {
  let base = (text ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Fillers stack ("hey sasha, can you explain…") — strip until stable.
  for (let i = 0; i < 4; i++) {
    const stripped = base.replace(FILLER_PREFIX, '').trim();
    if (stripped === base) break;
    base = stripped;
  }
  if (!base) {
    return kind === 'solver' ? 'Math problem' : kind === 'lesson' ? 'Lesson' : 'New chat';
  }
  // First sentence/line only — a pasted multi-question blob is not a title.
  const firstClause = base.split(/[.!?;]/)[0] || base;
  return capitalizeFirst(trimToLength(firstClause, 48));
}
