/**
 * Client-side gamification helpers — level mirror, concept recommendations,
 * reward equip persistence and theme application.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  xpForLevel,
  levelForXp,
  levelTitle,
  weakestConcepts,
  buildRecommendations,
  loadEquipped,
  saveEquipped,
  applyTheme,
  THEME_VARS,
  REWARD_META,
  BADGE_META,
  MISSION_META,
} from '../gamification';

afterEach(() => {
  localStorage.clear();
  applyTheme(null);
});

describe('level mirror (must match the server curve)', () => {
  it('matches the server thresholds', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(80);
    expect(xpForLevel(5)).toBe(560);
    expect(levelForXp(80).level).toBe(2);
    expect(levelForXp(79).level).toBe(1);
    expect(levelForXp(560)).toEqual({ level: 5, intoLevel: 0, levelSpan: 240 });
  });

  it('has a title for every attainable level and clamps beyond the list', () => {
    expect(levelTitle(1)).toBe('Number Newbie');
    expect(levelTitle(10)).toBe('Number Ninja');
    expect(levelTitle(50)).toBe('Grand Calculator');
  });
});

describe('concept recommendations', () => {
  const stat = (concept: string, correct: number, total: number) => ({
    concept,
    correct,
    total,
    accuracy: total > 0 ? correct / total : 0,
  });

  it('surfaces weak concepts with enough data, hides strong/sparse ones', () => {
    const weak = weakestConcepts([
      stat('fractions', 1, 4),
      stat('algebra', 3, 3),
      stat('geometry', 0, 1), // not enough data
    ]);
    expect(weak.map((w) => w.concept)).toEqual(['fractions']);
  });

  it('maps weak concepts to games and lessons', () => {
    const recs = buildRecommendations(
      [stat('fractions', 1, 4), stat('angles in triangles', 1, 4)],
      { games: 3, quizzes: 5, lessons: 2 },
    );
    const games = recs
      .map((r) => (r.action.type === 'game' ? r.action.gameId : null))
      .filter((id): id is string => id !== null);
    expect(games).toContain('fraction-match');
    expect(games).toContain('shape-snap');
  });

  it('suggests a first game for newcomers', () => {
    const recs = buildRecommendations([], { games: 0, quizzes: 0, lessons: 0 });
    expect(recs.some((r) => r.id === 'rec-first-game')).toBe(true);
  });
});

describe('equipped cosmetics', () => {
  it('round-trips through localStorage with defaults for missing fields', () => {
    expect(loadEquipped()).toEqual({ avatar: null, theme: null, celebration: null });
    saveEquipped({ theme: 't_ocean' });
    expect(loadEquipped().theme).toBe('t_ocean');
    expect(loadEquipped().avatar).toBeNull();
  });

  it('survives corrupted storage', () => {
    localStorage.setItem('lws:equipped', '{not json');
    expect(loadEquipped()).toEqual({ avatar: null, theme: null, celebration: null });
  });
});

describe('theme application', () => {
  it('sets and clears the accent variables on <html>', () => {
    applyTheme('t_ocean');
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--lws-primary')).toBe(
      THEME_VARS.t_ocean['--lws-primary'],
    );
    applyTheme(null);
    expect(root.style.getPropertyValue('--lws-primary')).toBe('');
  });
});

describe('catalogue mirrors (ids must exist in the display layer)', () => {
  it('every server mission id has display metadata', () => {
    for (const id of [
      'm_lesson',
      'm_quiz_perfect',
      'm_games',
      'm_correct',
      'm_points',
      'm_streak',
    ]) {
      expect(MISSION_META[id]).toBeTruthy();
    }
  });

  it('reward metadata covers the server catalogue costs', () => {
    const costs: Record<string, number> = {
      a_star: 40,
      a_rocket: 60,
      a_owl: 80,
      a_dragon: 120,
      a_unicorn: 150,
      t_ocean: 100,
      t_violet: 120,
      t_rose: 120,
      t_forest: 140,
      c_confetti: 60,
      c_stars: 80,
      c_fireworks: 100,
    };
    for (const r of REWARD_META) expect(r.cost).toBe(costs[r.id]);
  });

  it('every server badge id has display metadata (20 badges)', () => {
    const ids = [
      'first_lesson',
      'lessons_5',
      'lessons_15',
      'first_quiz',
      'quiz_perfect',
      'quiz_ace5',
      'sharpshooter',
      'first_game',
      'games_10',
      'game_master',
      'streak_3',
      'streak_7',
      'streak_14',
      'streak_30',
      'level_5',
      'level_10',
      'xp_500',
      'xp_2000',
      'first_reward',
      'collector',
    ];
    expect(BADGE_META).toHaveLength(ids.length);
    for (const id of ids) expect(BADGE_META.find((b) => b.id === id)).toBeTruthy();
  });
});
