/**
 * Recent-question memory for the math games — a tiny per-game ring of the
 * last question keys a student saw, kept in localStorage so NEW sessions can
 * prefer questions they haven't just answered. Soft preference only: when a
 * game's question space is small (or storage is unavailable), generators
 * fall back to anything valid — a repeat beats a broken game.
 *
 * Keys are opaque short strings each game derives from its own questions
 * (e.g. "3/4" for a fraction round, "7×8" for a QuickFire expression).
 */

const STORE_KEY = 'lws:game-recent:v1';
/** Enough for several sessions per game without growing unbounded. */
const CAP_PER_GAME = 60;

interface Store {
  [gameId: string]: string[];
}

function readStore(): Store {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Store) : {};
  } catch {
    return {}; // private mode / corrupted — degrade to no history
  }
}

function writeStore(store: Store): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    /* storage full or disabled — history is best-effort */
  }
}

/** Question keys the student saw recently in this game (oldest → newest). */
export function recentKeys(gameId: string): string[] {
  return readStore()[gameId] ?? [];
}

/** Append a finished session's question keys to the game's history. */
export function rememberQuestions(gameId: string, keys: string[]): void {
  if (keys.length === 0) return;
  const store = readStore();
  const merged = [...(store[gameId] ?? []), ...keys];
  // Newest last; drop older duplicates, then trim to the ring size.
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const k of [...merged].reverse()) {
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(k);
    if (deduped.length >= CAP_PER_GAME) break;
  }
  store[gameId] = deduped.reverse();
  writeStore(store);
}

/** Test helper — wipe history. */
export function clearGameHistory(): void {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    /* ignore */
  }
}
