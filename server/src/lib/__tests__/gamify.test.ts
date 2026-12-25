/**
 * Pure-rule tests for the gamification engine — no DB, just the maths the
 * whole system depends on: the level curve, XP rules, streak rolls,
 * adaptive difficulty and deterministic mission boards.
 */
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';

import { describe, expect, it } from 'vitest';
// Dynamic import: runs AFTER the env line above (static imports hoist past
// it and pool.ts throws without DATABASE_URL).
const {
  XP_RULES,
  xpForLevel,
  levelForXp,
  quizXp,
  gameXp,
  streakXp,
  rollStreak,
  todayIso,
  yesterdayIso,
  nextSkill,
  missionBoardFor,
  BADGES,
} = await import('../gamify.js');
type GamifyStats = import('../gamify.js').GamifyStats;

describe('level curve', () => {
  it('starts at level 1 with 0 XP', () => {
    expect(levelForXp(0)).toEqual({ level: 1, intoLevel: 0, levelSpan: 80 });
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(80);
  });

  it('is strictly increasing and contiguous (no unreachable levels)', () => {
    for (let l = 1; l < 30; l++) {
      expect(xpForLevel(l + 1)).toBeGreaterThan(xpForLevel(l));
      // XP at the exact threshold reports the new level.
      expect(levelForXp(xpForLevel(l + 1)).level).toBe(l + 1);
      // One XP below reports the previous level.
      expect(levelForXp(xpForLevel(l + 1) - 1).level).toBe(l);
    }
  });

  it('clamps absurd XP without looping forever', () => {
    expect(levelForXp(10_000_000).level).toBeGreaterThan(10);
  });
});

describe('XP award rules', () => {
  it('pays quiz base + per-correct + perfect bonus', () => {
    const perfect3 = quizXp(3, 3);
    expect(perfect3).toBe(XP_RULES.quizBase + XP_RULES.quizPerCorrect * 3 + XP_RULES.quizPerfectBonus);
    expect(quizXp(0, 3)).toBe(XP_RULES.quizBase);
    expect(quizXp(2, 3)).toBe(XP_RULES.quizBase + XP_RULES.quizPerCorrect * 2);
  });

  it('pays game base + per-correct', () => {
    expect(gameXp(5)).toBe(XP_RULES.gameBase + XP_RULES.gamePerCorrect * 5);
    expect(gameXp(0)).toBe(XP_RULES.gameBase);
  });

  it('caps the streak bonus', () => {
    expect(streakXp(3)).toBe(15);
    expect(streakXp(10)).toBe(50);
    expect(streakXp(99)).toBe(50); // capped
  });
});

describe('streak roll', () => {
  it('extends from yesterday', () => {
    const today = todayIso();
    const r = rollStreak(yesterdayIso(), 4, 6, today);
    expect(r).toEqual({ count: 5, best: 6, changed: true });
  });

  it('resets after a gap', () => {
    const today = todayIso();
    const r = rollStreak('2026-01-01', 9, 9, today);
    expect(r).toEqual({ count: 1, best: 9, changed: true });
  });

  it('is idempotent within the same day', () => {
    const today = todayIso();
    const r = rollStreak(today, 3, 5, today);
    expect(r).toEqual({ count: 3, best: 5, changed: false });
  });

  it('raises the best when the streak passes it', () => {
    const r = rollStreak(yesterdayIso(), 7, 7, todayIso());
    expect(r.count).toBe(8);
    expect(r.best).toBe(8);
  });

  it('starts at 1 from nothing', () => {
    expect(rollStreak(null, 0, 0, todayIso())).toEqual({ count: 1, best: 1, changed: true });
  });
});

describe('adaptive difficulty', () => {
  it('advances on strong runs, eases on weak ones, clamps 0..3', () => {
    expect(nextSkill(1, 5, 5)).toBe(2);
    expect(nextSkill(1, 4, 5)).toBe(2); // exactly 80% still counts as strong
    expect(nextSkill(1, 1, 5)).toBe(0);
    expect(nextSkill(3, 5, 5)).toBe(3);
    expect(nextSkill(0, 0, 5)).toBe(0);
    expect(nextSkill(2, 0, 0)).toBe(2); // no data, no change
  });
});

describe('mission board', () => {
  it('picks exactly 3 distinct missions', () => {
    const board = missionBoardFor('2026-10-17');
    expect(board).toHaveLength(3);
    expect(new Set(board.map((m) => m.id)).size).toBe(3);
  });

  it('is deterministic for a date (stable across refreshes)', () => {
    expect(missionBoardFor('2026-10-17').map((m) => m.id)).toEqual(
      missionBoardFor('2026-10-17').map((m) => m.id),
    );
  });

  it('varies across dates', () => {
    const a = missionBoardFor('2026-10-17').map((m) => m.id).sort().join(',');
    const b = missionBoardFor('2026-10-18').map((m) => m.id).sort().join(',');
    // Not guaranteed distinct for EVERY pair of dates, but these two are.
    expect(a).not.toBe(b);
  });
});

describe('badge conditions', () => {
  const stats = (patch: Partial<GamifyStats>): GamifyStats => ({
    xp: 0,
    level: 1,
    lessons: 0,
    quizzes: 0,
    perfectQuizzes: 0,
    correctAnswers: 0,
    quizAnswers: 0,
    games: 0,
    perfectGames: 0,
    streak: 0,
    rewards: 0,
    ...patch,
  });
  const earned = (s: GamifyStats) => BADGES.filter((b) => b.test(s)).map((b) => b.id);

  it('a first game + perfect game earns the game badges', () => {
    const got = earned(stats({ games: 1, perfectGames: 1 }));
    expect(got).toContain('first_game');
    expect(got).toContain('game_master');
    expect(got).not.toContain('games_10');
  });

  it('sharpshooter needs volume AND accuracy', () => {
    expect(earned(stats({ quizzes: 5, quizAnswers: 10, correctAnswers: 9 }))).toContain('sharpshooter');
    expect(earned(stats({ quizzes: 5, quizAnswers: 10, correctAnswers: 8 }))).not.toContain('sharpshooter');
    expect(earned(stats({ quizzes: 2, quizAnswers: 10, correctAnswers: 10 }))).not.toContain('sharpshooter');
  });

  it('streak badges track the current streak', () => {
    expect(earned(stats({ streak: 7 })).join(',')).toContain('streak_3');
    expect(earned(stats({ streak: 7 })).join(',')).toContain('streak_7');
    expect(earned(stats({ streak: 7 })).join(',')).not.toContain('streak_14');
  });
});
