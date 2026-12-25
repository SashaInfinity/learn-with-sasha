/**
 * Gamification engine (server side) — the single source of truth for XP,
 * levels, streaks, badges, daily missions, adaptive game difficulty and the
 * reward shop.
 *
 * Design rules:
 *  - XP is an append-only ledger (learn_xp_events). Every award carries a
 *    deterministic ref_key and the table is UNIQUE(user_id, ref_key), so
 *    replays and double-claims collapse to one row — duplicate rewards are
 *    impossible at the storage layer.
 *  - The client only ever reports event FACTS (a score out of a validated
 *    total, a whitelisted game id). All XP math happens here.
 *  - Quiz and game events award once per natural day per subject — retake
 *    farming earns practice, not points.
 *  - Coins are derived from lifetime XP (1 per 10) and only spent here,
 *    inside a transaction, so a reward can never be unlocked twice or with
 *    borrowed coins.
 *
 * The level curve, badge ids, mission ids and reward costs are mirrored for
 * display in src/lib/gamification.ts (client) — keep the two in sync.
 */
import { pool } from '../db/pool.js';


// --- level curve -----------------------------------------------------------

/** Total XP required to REACH a level (level 1 starts at 0). */
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  const n = level - 1;
  return 60 * n + 20 * n * n;
}

export interface LevelInfo {
  level: number;
  intoLevel: number;
  levelSpan: number;
}

export function levelForXp(xp: number): LevelInfo {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const base = xpForLevel(level);
  return { level, intoLevel: xp - base, levelSpan: xpForLevel(level + 1) - base };
}

// --- XP award rules ----------------------------------------------------------

export const XP_RULES = {
  lesson: 25, // a generated lesson (awarded by the server on POST /api/lesson)
  quizBase: 8,
  quizPerCorrect: 4,
  quizPerfectBonus: 5,
  gameBase: 6,
  gamePerCorrect: 3,
  streakPerDay: 5,
  streakCap: 10,
} as const;

export const MAX_QUESTIONS_PER_EVENT = 30;

export function quizXp(score: number, total: number): number {
  const perfect = score === total && total > 0;
  return XP_RULES.quizBase + XP_RULES.quizPerCorrect * score + (perfect ? XP_RULES.quizPerfectBonus : 0);
}

export function gameXp(score: number): number {
  return XP_RULES.gameBase + XP_RULES.gamePerCorrect * score;
}

export function streakXp(streak: number): number {
  return XP_RULES.streakPerDay * Math.min(streak, XP_RULES.streakCap);
}

/** Coins are a pure function of lifetime XP: 1 coin per 10 XP. */
function coinsForXp(xp: number): number {
  return Math.floor(xp / 10);
}

// --- badge catalogue ---------------------------------------------------------

export interface BadgeDef {
  id: string;
  test: (s: GamifyStats) => boolean;
}

export interface GamifyStats {
  xp: number;
  level: number;
  lessons: number;
  quizzes: number;
  perfectQuizzes: number;
  correctAnswers: number;
  quizAnswers: number;
  games: number;
  perfectGames: number;
  streak: number;
  rewards: number;
}

export const BADGES: BadgeDef[] = [
  { id: 'first_lesson', test: (s) => s.lessons >= 1 },
  { id: 'lessons_5', test: (s) => s.lessons >= 5 },
  { id: 'lessons_15', test: (s) => s.lessons >= 15 },
  { id: 'first_quiz', test: (s) => s.quizzes >= 1 },
  { id: 'quiz_perfect', test: (s) => s.perfectQuizzes >= 1 },
  { id: 'quiz_ace5', test: (s) => s.perfectQuizzes >= 5 },
  {
    id: 'sharpshooter',
    test: (s) => s.quizzes >= 5 && s.quizAnswers >= 10 && s.correctAnswers / s.quizAnswers >= 0.9,
  },
  { id: 'first_game', test: (s) => s.games >= 1 },
  { id: 'games_10', test: (s) => s.games >= 10 },
  { id: 'game_master', test: (s) => s.perfectGames >= 1 },
  { id: 'streak_3', test: (s) => s.streak >= 3 },
  { id: 'streak_7', test: (s) => s.streak >= 7 },
  { id: 'streak_14', test: (s) => s.streak >= 14 },
  { id: 'streak_30', test: (s) => s.streak >= 30 },
  { id: 'level_5', test: (s) => s.level >= 5 },
  { id: 'level_10', test: (s) => s.level >= 10 },
  { id: 'xp_500', test: (s) => s.xp >= 500 },
  { id: 'xp_2000', test: (s) => s.xp >= 2000 },
  { id: 'first_reward', test: (s) => s.rewards >= 1 },
  { id: 'collector', test: (s) => s.rewards >= 3 },
];

// --- daily missions ----------------------------------------------------------

export interface MissionDef {
  id: string;
  target: number;
  xp: number;
  /** Today's progress from the day's aggregated event counts. */
  progress: (t: TodayCounts) => number;
}

export interface TodayCounts {
  lessons: number;
  quizzes: number;
  perfectQuizzes: number;
  correctAnswers: number;
  games: number;
  xp: number;
  active: boolean;
}

export const MISSIONS: MissionDef[] = [
  { id: 'm_lesson', target: 1, xp: 15, progress: (t) => t.lessons },
  { id: 'm_quiz_perfect', target: 1, xp: 15, progress: (t) => t.perfectQuizzes },
  { id: 'm_games', target: 2, xp: 15, progress: (t) => t.games },
  { id: 'm_correct', target: 8, xp: 20, progress: (t) => t.correctAnswers },
  { id: 'm_points', target: 60, xp: 20, progress: (t) => t.xp },
  { id: 'm_streak', target: 1, xp: 10, progress: (t) => (t.active ? 1 : 0) },
];

/** Deterministic 3-mission board for a date (stable across refreshes). */
export function missionBoardFor(dateIso: string): MissionDef[] {
  let h = 2166136261;
  for (let i = 0; i < dateIso.length; i++) {
    h ^= dateIso.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const pool = [...MISSIONS];
  const picked: MissionDef[] = [];
  let seed = h >>> 0;
  while (picked.length < 3 && pool.length) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    picked.push(pool.splice(seed % pool.length, 1)[0]);
  }
  return picked;
}

// --- reward shop ---------------------------------------------------------------

export interface RewardDef {
  id: string;
  cost: number;
  type: 'avatar' | 'theme' | 'celebration';
}

export const REWARDS: RewardDef[] = [
  { id: 'a_star', cost: 40, type: 'avatar' },
  { id: 'a_rocket', cost: 60, type: 'avatar' },
  { id: 'a_owl', cost: 80, type: 'avatar' },
  { id: 'a_dragon', cost: 120, type: 'avatar' },
  { id: 'a_unicorn', cost: 150, type: 'avatar' },
  { id: 't_ocean', cost: 100, type: 'theme' },
  { id: 't_violet', cost: 120, type: 'theme' },
  { id: 't_rose', cost: 120, type: 'theme' },
  { id: 't_forest', cost: 140, type: 'theme' },
  { id: 'c_confetti', cost: 60, type: 'celebration' },
  { id: 'c_stars', cost: 80, type: 'celebration' },
  { id: 'c_fireworks', cost: 100, type: 'celebration' },
];

// --- streak roll ----------------------------------------------------------------

/** Local server date (YYYY-MM-DD) — the whole app runs on one deployment. */
export function todayIso(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function yesterdayIso(d = new Date()): string {
  return todayIso(new Date(d.getTime() - 86_400_000));
}

/**
 * Roll the streak forward for a learning day. Consecutive days extend it;
 * a gap resets to 1. Returning the same day keeps it (no double-count).
 */
export function rollStreak(
  last: string | null,
  count: number,
  best: number,
  today = todayIso(),
): { count: number; best: number; changed: boolean } {
  if (last === today) return { count, best, changed: false };
  const next = last === yesterdayIso() ? count + 1 : 1;
  return { count: next, best: Math.max(best, next), changed: true };
}

// --- adaptive difficulty ---------------------------------------------------------

export function nextSkill(rating: number, score: number, total: number): number {
  if (total <= 0) return rating;
  const ratio = score / total;
  const delta = ratio >= 0.8 ? 1 : ratio <= 0.4 ? -1 : 0;
  return Math.max(0, Math.min(3, rating + delta));
}

// --- DB operations ----------------------------------------------------------------

export interface AwardInput {
  kind: 'lesson' | 'quiz' | 'game';
  /** Base ref_key (the day is appended for quiz/game so retakes don't farm). */
  refKey: string;
  score?: number;
  total?: number;
  gameId?: string;
}

export interface AwardResult {
  xpAwarded: number;
  coinsAwarded: number;
  newBadges: string[];
  levelUp: { from: number; to: number } | null;
  missionsCompleted: string[];
  streak: { count: number; best: number; extended: boolean };
  duplicate: boolean;
}

interface EventRow {
  kind: string;
  xp: number;
  meta: { score?: number; total?: number };
}

export interface ProgressRow {
  coins: number;
  streak_count: number;
  streak_last: string | null;
  best_streak: number;
  game_skill: Record<string, number>;
}

/** Row-returning query executor — works over the pool or a transaction. */
type RowsFn = <R>(text: string, values?: unknown[]) => Promise<R[]>;

const poolRows: RowsFn = async <R,>(text: string, values?: unknown[]): Promise<R[]> =>
  (await pool.query(text, (values ?? []) as never[])).rows as R[];

export async function getProgress(userId: number, rows: RowsFn = poolRows): Promise<ProgressRow> {
  const result = await rows<ProgressRow>(
    `SELECT coins, streak_count, streak_last::text AS streak_last, best_streak, game_skill
       FROM learn_progress WHERE user_id = $1`,
    [userId],
  );
  return (
    result[0] ?? { coins: 0, streak_count: 0, streak_last: null, best_streak: 0, game_skill: {} }
  );
}

async function totalXp(userId: number, rows: RowsFn): Promise<number> {
  const result = await rows<{ total: string | null }>(
    'SELECT COALESCE(SUM(xp), 0) AS total FROM learn_xp_events WHERE user_id = $1',
    [userId],
  );
  return Number(result[0]?.total ?? 0);
}

/** Aggregate everything the profile/badge/mission views need. `rows` must see
 *  in-transaction events when called mid-award — pass the transaction client. */
async function loadStats(userId: number, rows: RowsFn): Promise<{ stats: GamifyStats; today: TodayCounts }> {
  const [xp, lessonRows, evRows, todayRows, rewardRows] = await Promise.all([
    totalXp(userId, rows),
    rows<{ count: string }>('SELECT COUNT(*) AS count FROM learn_lessons WHERE user_id = $1', [userId]),
    rows<EventRow>(`SELECT kind, xp, meta FROM learn_xp_events WHERE user_id = $1 AND kind IN ('quiz','game')`, [
      userId,
    ]),
    rows<EventRow>(
      `SELECT kind, xp, meta FROM learn_xp_events
        WHERE user_id = $1 AND created_at >= date_trunc('day', now())`,
      [userId],
    ),
    rows<{ count: string }>('SELECT COUNT(*) AS count FROM learn_rewards WHERE user_id = $1', [userId]),
  ]);

  const progress = await getProgress(userId, rows);
  const quizzes = evRows.filter((r) => r.kind === 'quiz');
  const games = evRows.filter((r) => r.kind === 'game');
  const isPerfect = (r: EventRow) => (r.meta.total ?? 0) > 0 && r.meta.score === r.meta.total;

  const stats: GamifyStats = {
    xp,
    level: levelForXp(xp).level,
    lessons: Number(lessonRows[0]?.count ?? 0),
    quizzes: quizzes.length,
    perfectQuizzes: quizzes.filter(isPerfect).length,
    correctAnswers: quizzes.reduce((a, r) => a + (r.meta.score ?? 0), 0),
    quizAnswers: quizzes.reduce((a, r) => a + (r.meta.total ?? 0), 0),
    games: games.length,
    perfectGames: games.filter(isPerfect).length,
    streak: progress.streak_count,
    rewards: Number(rewardRows[0]?.count ?? 0),
  };

  const tq = todayRows.filter((r) => r.kind === 'quiz');
  const tg = todayRows.filter((r) => r.kind === 'game');
  const today: TodayCounts = {
    lessons: todayRows.filter((r) => r.kind === 'lesson').length,
    quizzes: tq.length,
    perfectQuizzes: tq.filter(isPerfect).length,
    correctAnswers: tq.reduce((a, r) => a + (r.meta.score ?? 0), 0),
    games: tg.length,
    xp: todayRows.reduce((a, r) => a + r.xp, 0),
    active: todayRows.length > 0,
  };
  return { stats, today };
}

/** Insert any newly-earned badges; returns their ids. No XP side effects. */
async function syncBadges(userId: number, rows: RowsFn): Promise<string[]> {
  const { stats } = await loadStats(userId, rows);
  const earned: string[] = [];
  for (const b of BADGES) {
    if (!b.test(stats)) continue;
    const inserted = await rows<{ user_id: number }>(
      `INSERT INTO learn_badges (user_id, badge_id) VALUES ($1, $2)
       ON CONFLICT (user_id, badge_id) DO NOTHING RETURNING user_id`,
      [userId, b.id],
    );
    if (inserted.length > 0) earned.push(b.id);
  }
  return earned;
}

/**
 * Record one learning event and settle everything it triggers: the streak
 * roll, mission bonuses, newly earned badges, coin accrual and level-ups.
 * Safe to call twice with the same facts — the second call is a no-op.
 */
export async function awardEvent(userId: number, input: AwardInput): Promise<AwardResult> {
  const client = await pool.connect();
  const rows: RowsFn = async <R,>(text: string, values?: unknown[]): Promise<R[]> =>
    (await client.query(text, (values ?? []) as never[])).rows as R[];
  try {
    await client.query('BEGIN');

    const today = todayIso();
    const refKey = input.kind === 'lesson' ? input.refKey : `${input.refKey}:${today}`;

    // Validate reported scores: bounded by total, total bounded globally.
    const total = Math.max(0, Math.min(MAX_QUESTIONS_PER_EVENT, Math.floor(input.total ?? 0)));
    const score = Math.max(0, Math.min(total, Math.floor(input.score ?? 0)));

    let xp = 0;
    if (input.kind === 'lesson') xp = XP_RULES.lesson;
    else if (input.kind === 'quiz') xp = quizXp(score, total);
    else xp = gameXp(score);

    const before = await getProgress(userId, rows);
    const xpBefore = await totalXp(userId, rows);

    const inserted = await client.query(
      `INSERT INTO learn_xp_events (user_id, kind, ref_key, xp, meta)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, ref_key) DO NOTHING
       RETURNING id`,
      [userId, input.kind, refKey, xp, JSON.stringify({ score, total, gameId: input.gameId ?? null })],
    );
    const duplicate = inserted.rows.length === 0;

    let streak = { count: before.streak_count, best: before.best_streak, changed: false };
    const skill = { ...before.game_skill };
    const missionsCompleted: string[] = [];

    if (!duplicate) {
      // This counts as a learning day: roll the streak and leave a ledger
      // marker (idempotent by date). Day 1 pays no bonus; later days do.
      streak = rollStreak(before.streak_last, before.streak_count, before.best_streak, today);
      const bonus = streak.changed && streak.count > 1 ? streakXp(streak.count) : 0;
      await client.query(
        `INSERT INTO learn_xp_events (user_id, kind, ref_key, xp, meta)
         VALUES ($1, 'streak', $2, $3, '{"streakMarker": true}'::jsonb)
         ON CONFLICT (user_id, ref_key) DO NOTHING`,
        [userId, `streak:${today}`, bonus],
      );

      // Adaptive difficulty (game events only).
      if (input.kind === 'game' && input.gameId && total > 0) {
        skill[input.gameId] = nextSkill(skill[input.gameId] ?? 1, score, total);
      }

      // Mission bonuses for anything newly completed today.
      const { today: counts } = await loadStats(userId, rows);
      for (const m of missionBoardFor(today)) {
        if (m.progress(counts) >= m.target) {
          const done = await client.query(
            `INSERT INTO learn_xp_events (user_id, kind, ref_key, xp, meta)
             VALUES ($1, 'mission', $2, $3, '{"mission": true}'::jsonb)
             ON CONFLICT (user_id, ref_key) DO NOTHING
             RETURNING id`,
            [userId, `mission:${today}:${m.id}`, m.xp],
          );
          if (done.rows.length > 0) missionsCompleted.push(m.id);
        }
      }
    }

    const xpFinal = await totalXp(userId, rows);
    await client.query(
      `INSERT INTO learn_progress (user_id, coins, streak_count, streak_last, best_streak, game_skill, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, now())
       ON CONFLICT (user_id)
       DO UPDATE SET coins = EXCLUDED.coins,
                     streak_count = EXCLUDED.streak_count,
                     streak_last = EXCLUDED.streak_last,
                     best_streak = EXCLUDED.best_streak,
                     game_skill = EXCLUDED.game_skill,
                     updated_at = now()`,
      [
        userId,
        coinsForXp(xpFinal),
        duplicate ? before.streak_count : streak.count,
        duplicate ? before.streak_last : today,
        duplicate ? before.best_streak : streak.best,
        JSON.stringify(duplicate ? before.game_skill : skill),
      ],
    );

    const newBadges = await syncBadges(userId, rows);
    await client.query('COMMIT');

    const levelUp = duplicate
      ? null
      : (() => {
          const from = levelForXp(xpBefore).level;
          const to = levelForXp(xpFinal).level;
          return to > from ? { from, to } : null;
        })();

    return {
      xpAwarded: duplicate ? 0 : xpFinal - xpBefore,
      coinsAwarded: duplicate ? 0 : coinsForXp(xpFinal) - before.coins,
      newBadges,
      levelUp,
      missionsCompleted,
      streak: { count: streak.count, best: streak.best, extended: streak.changed && streak.count > 1 },
      duplicate,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// --- profile / leaderboard reads ---------------------------------------------

export interface GamificationProfile {
  xp: number;
  level: number;
  intoLevel: number;
  levelSpan: number;
  coins: number;
  streak: number;
  bestStreak: number;
  badges: Array<{ id: string; earnedAt: string }>;
  rewards: string[];
  gameSkill: Record<string, number>;
  stats: GamifyStats;
  missions: Array<{ id: string; progress: number; target: number; xp: number; done: boolean }>;
}

export async function getGamification(userId: number): Promise<GamificationProfile> {
  const [{ stats, today }, progress, badges, rewards] = await Promise.all([
    loadStats(userId, poolRows),
    getProgress(userId),
    pool.query<{ badge_id: string; earned_at: string }>(
      'SELECT badge_id, earned_at::text AS earned_at FROM learn_badges WHERE user_id = $1 ORDER BY earned_at ASC',
      [userId],
    ),
    pool.query<{ reward_id: string }>('SELECT reward_id FROM learn_rewards WHERE user_id = $1', [userId]),
  ]);
  const lvl = levelForXp(stats.xp);
  return {
    xp: stats.xp,
    level: lvl.level,
    intoLevel: lvl.intoLevel,
    levelSpan: lvl.levelSpan,
    coins: progress.coins,
    streak: progress.streak_count,
    bestStreak: progress.best_streak,
    badges: badges.rows.map((r) => ({ id: r.badge_id, earnedAt: r.earned_at })),
    rewards: rewards.rows.map((r) => r.reward_id),
    gameSkill: progress.game_skill,
    stats,
    missions: missionBoardFor(todayIso()).map((m) => ({
      id: m.id,
      progress: Math.min(m.progress(today), m.target),
      target: m.target,
      xp: m.xp,
      done: m.progress(today) >= m.target,
    })),
  };
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  name: string;
  xp: number;
}

export async function getLeaderboard(
  viewerId: number,
  range: 'daily' | 'weekly' | 'all',
): Promise<{ entries: LeaderboardEntry[]; viewerRank: number | null }> {
  const since =
    range === 'daily'
      ? "AND e.created_at >= date_trunc('day', now())"
      : range === 'weekly'
        ? "AND e.created_at >= date_trunc('week', now())"
        : '';
  const { rows } = await pool.query<{ user_id: number; name: string | null; xp: string }>(
    `SELECT e.user_id,
            COALESCE(NULLIF(u.display_name, ''), u.username, 'Student') AS name,
            SUM(e.xp) AS xp
       FROM learn_xp_events e
       JOIN users u ON u.id = e.user_id
      WHERE 1 = 1 ${since}
      GROUP BY e.user_id, u.display_name, u.username
      HAVING SUM(e.xp) > 0
      ORDER BY SUM(e.xp) DESC, MIN(e.created_at) ASC
      LIMIT 25`,
  );
  const entries = rows.map((r, i) => ({
    rank: i + 1,
    userId: r.user_id,
    name: r.name ?? 'Student',
    xp: Number(r.xp),
  }));
  const viewerRank = entries.find((e) => e.userId === viewerId)?.rank ?? null;
  return { entries, viewerRank };
}

export async function unlockReward(
  userId: number,
  rewardId: string,
): Promise<{ ok: true; coins: number; newBadges: string[] } | { ok: false; error: string }> {
  const def = REWARDS.find((r) => r.id === rewardId);
  if (!def) return { ok: false, error: 'Unknown reward' };
  const client = await pool.connect();
  const rows: RowsFn = async <R,>(text: string, values?: unknown[]): Promise<R[]> =>
    (await client.query(text, (values ?? []) as never[])).rows as R[];
  try {
    await client.query('BEGIN');
    const progress = await getProgress(userId, rows);
    const already = await client.query('SELECT 1 FROM learn_rewards WHERE user_id = $1 AND reward_id = $2', [
      userId,
      rewardId,
    ]);
    if (already.rows.length > 0) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Already unlocked' };
    }
    if (progress.coins < def.cost) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Not enough coins yet' };
    }
    await client.query('INSERT INTO learn_rewards (user_id, reward_id) VALUES ($1, $2)', [userId, rewardId]);
    await client.query(
      'UPDATE learn_progress SET coins = coins - $2, updated_at = now() WHERE user_id = $1',
      [userId, def.cost],
    );
    const newBadges = await syncBadges(userId, rows);
    await client.query('COMMIT');
    const after = await getProgress(userId);
    return { ok: true, coins: after.coins, newBadges };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
