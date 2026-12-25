/**
 * One-time backfill: meaningful titles for EXISTING sessions.
 *
 * The auto-titling in routes/api.ts fires on a session's first exchange —
 * sessions created before that feature keep their old titles. This script
 * re-titles MACHINE-titled sessions only: known placeholders ("New chat",
 * bare "Lesson") and the old raw truncations (title == first 60 chars of
 * the first user message). Titles that don't match either pattern were
 * intentional and are never touched (rename-safe).
 *
 * Source of the new title: the first user message; for lessons that landed
 * as model-only turns, the "**Lesson — <topic>**" header in that message;
 * for contentless openers, the opener + the tutor's first reply. Gemini
 * when available, the deterministic fallbackTitle otherwise.
 *
 * Usage:  npx tsx src/db/backfill-titles.ts [--apply]
 *   (no flag = dry run: prints the planned changes, writes nothing)
 */
import 'dotenv/config';
import { pool } from './pool.js';
import { generateChatTitle } from '../lib/gemini.js';
import {
  fallbackTitle,
  cleanGeneratedTitle,
  DEFAULT_SESSION_TITLE,
  MAX_TITLE_LENGTH,
} from '../lib/titles.js';

/** Only these exact placeholders are re-titled — anything else was
 *  intentional (old auto-truncations included) and must be preserved. */
const RETITLE_EXACTLY = new Set([DEFAULT_SESSION_TITLE, 'Lesson']);

/** Legacy lessons land as a model-only turn whose markdown starts with
 *  "**Lesson — <topic>**" — the topic is already written; no API call needed. */
const LESSON_HEADER = /\*\*Lesson\s*[-—:]\s*(.+?)\*\*/;

/** True when the title is a machine artifact: one of the known placeholders,
 *  or exactly the old raw truncation (first 60 chars) of ANY user message —
 *  the pre-feature code re-titled from the latest turn each time, so the
 *  match may be against any message, not just the first. User-chosen titles
 *  never match (and no rename UI exists). */
function isMachineTitle(s: { title: string; user_msgs: string[] }): boolean {
  if (RETITLE_EXACTLY.has(s.title)) return true;
  return s.user_msgs.some((m) => s.title === m.slice(0, 60));
}

async function fetchLegacySessions() {
  const { rows } = await pool.query(
    `SELECT s.id, s.kind, s.title,
            (SELECT h.text FROM learn_chat_history h
              WHERE h.session_id = s.id AND h.role = 'user'
              ORDER BY h.created_at ASC LIMIT 1) AS first_user_msg,
            (SELECT h.text FROM learn_chat_history h
              WHERE h.session_id = s.id AND h.role = 'model'
              ORDER BY h.created_at ASC LIMIT 1) AS first_model_msg,
            (SELECT array_agg(left(h.text, 500) ORDER BY h.created_at)
               FROM learn_chat_history h
              WHERE h.session_id = s.id AND h.role = 'user') AS user_msgs
       FROM learn_sessions s
      ORDER BY s.updated_at DESC`,
  );
  return (rows as Array<{
    id: number;
    kind: string;
    title: string;
    first_user_msg: string | null;
    first_model_msg: string | null;
    user_msgs: string[] | null;
  }>)
    .map((r) => ({ ...r, user_msgs: r.user_msgs ?? [] }))
    .filter(isMachineTitle);
}

/** The text a session's title should be derived from, plus an optional
 *  pre-exacted title (lesson header). Null when the session has no content.
 *  When the user's opener is contentless meta-talk ("show me the lesson…"),
 *  the first model reply rides along so the topic is identifiable. */
function contentOf(s: {
  title: string;
  first_user_msg: string | null;
  first_model_msg: string | null;
}): { text: string; preTitle?: string } | null {
  const user = (s.first_user_msg ?? '').trim();
  const model = (s.first_model_msg ?? '').trim();
  const header = model.match(LESSON_HEADER);
  if (!user) {
    if (!model) return null;
    if (header?.[1]) return { text: model, preTitle: `Lesson: ${header[1].trim()}` };
    return { text: model };
  }
  // Old-truncation titles came from openers like "show me the lesson" — the
  // model's reply (the actual lesson) is where the topic lives.
  if (s.title === user.slice(0, 60) && model && user.length < 60) {
    return {
      text: `${user}\n\n${model.slice(0, 800)}`,
      preTitle: header?.[1] ? `Lesson: ${header[1].trim()}` : undefined,
    };
  }
  return { text: user };
}

async function main() {
  const apply = process.argv.includes('--apply');
  const legacy = await fetchLegacySessions();
  const withContent = legacy
    .map((s) => ({ session: s, content: contentOf(s) }))
    .filter((r) => r.content !== null);
  console.log(
    `[backfill-titles] ${legacy.length} placeholder-titled session(s), ` +
      `${withContent.length} have content to title from — mode: ${apply ? 'APPLY' : 'dry run'}`,
  );

  for (const { session: s, content } of withContent) {
    const fallback = fallbackTitle(s.kind, content!.text);
    let title: string | null = content!.preTitle ?? null;
    if (!title) {
      try {
        title = await generateChatTitle({
          kind: (s.kind as 'chat' | 'solver' | 'lesson') ?? 'chat',
          firstMessage: content!.text,
        });
      } catch {
        title = null; // Gemini down → deterministic fallback below
      }
    }
    const chosen = cleanGeneratedTitle(title) ?? fallback;
    if (!chosen || chosen === s.title) continue;
    console.log(
      `  #${s.id} [${s.kind}] ${JSON.stringify(s.title)} -> ${JSON.stringify(chosen.slice(0, MAX_TITLE_LENGTH))}` +
        (title === content!.preTitle ? '  (lesson header)' : title ? '' : '  (fallback)'),
    );
    if (apply) {
      await pool.query('UPDATE learn_sessions SET title = $1 WHERE id = $2', [
        chosen.slice(0, MAX_TITLE_LENGTH),
        s.id,
      ]);
    }
  }
  if (!apply) console.log('[backfill-titles] dry run complete — re-run with --apply to write.');
  else console.log('[backfill-titles] done.');
  await pool.end();
}

main().catch((err) => {
  console.error('[backfill-titles] FAILED:', err);
  process.exit(1);
});
