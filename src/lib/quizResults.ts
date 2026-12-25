/**
 * Quiz results store — records each submitted attempt for a specific quiz
 * (keyed by a hash of its questions), keeping the full attempt history.
 *
 * Completion rule: a quiz is COMPLETED once at least one attempt has been
 * submitted. Retakes are unlimited; earlier scores are never overwritten —
 * `best` and `last` are derived from the attempt list.
 *
 * localStorage-backed so the status survives reloads and session switches.
 */
import type { QuizQuestion } from '../types';

const KEY = 'lws:quizResults';

export interface QuizAttempt {
  score: number;
  total: number;
  /** ISO timestamp of the attempt. */
  at: string;
}

export interface QuizRecord {
  attempts: QuizAttempt[];
}

function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
  if (v && typeof v === 'object') {
    const keys = Object.keys(v as Record<string, unknown>).sort();
    return (
      '{' +
      keys
        .map(
          (k) =>
            `${JSON.stringify(k)}:${stableStringify((v as Record<string, unknown>)[k])}`,
        )
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(v);
}

/** Stable 32-bit hash of the question set (order-insensitive per object). */
export function quizKey(questions: QuizQuestion[]): string {
  const str = stableStringify(questions);
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return 'q' + (h >>> 0).toString(36);
}

function readAll(): Record<string, QuizRecord> {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, QuizRecord>) : {};
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, QuizRecord>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable — results stay session-only */
  }
}

export function getQuizRecord(questions: QuizQuestion[]): QuizRecord {
  return readAll()[quizKey(questions)] ?? { attempts: [] };
}

/** Append a submitted attempt and return the updated record. */
export function recordQuizAttempt(
  questions: QuizQuestion[],
  score: number,
  total: number,
): QuizRecord {
  const all = readAll();
  const key = quizKey(questions);
  const record = all[key] ?? { attempts: [] };
  const updated: QuizRecord = {
    attempts: [...record.attempts, { score, total, at: new Date().toISOString() }],
  };
  all[key] = updated;
  writeAll(all);
  return updated;
}

/** Derived helpers for display. */
export function bestScore(record: QuizRecord): number {
  return record.attempts.reduce((b, a) => Math.max(b, a.score), 0);
}
export function isQuizCompleted(record: QuizRecord): boolean {
  return record.attempts.length > 0;
}

// --- concept mastery (drives personalized recommendations) -------------------

const CONCEPTS_KEY = 'lws:conceptStats';

export interface ConceptTally {
  correct: number;
  total: number;
}

export function getConceptStats(): Record<string, ConceptTally> {
  try {
    const raw = localStorage.getItem(CONCEPTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ConceptTally>) : {};
  } catch {
    return {};
  }
}

/**
 * Fold one submitted quiz into the per-concept tallies. Questions without a
 * concept fall under 'general'.
 */
export function recordConceptResults(
  results: Array<{ concept?: string; correct: boolean }>,
): void {
  if (!results.length) return;
  const all = getConceptStats();
  for (const r of results) {
    const key = (r.concept ?? 'general').slice(0, 60);
    const cur = all[key] ?? { correct: 0, total: 0 };
    all[key] = { correct: cur.correct + (r.correct ? 1 : 0), total: cur.total + 1 };
  }
  try {
    localStorage.setItem(CONCEPTS_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable — recommendations fall back to generic */
  }
}
