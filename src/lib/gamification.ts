/**
 * Gamification (client side) — display metadata + pure helpers mirroring the
 * server rules in server/src/lib/gamify.ts. The server owns XP math and
 * duplicate protection; this file only describes WHAT the student sees
 * (badge names/icons, mission text, reward shop, level titles) and computes
 * view-layer things like recommendations from local concept stats.
 *
 * Keep ids/costs in sync with the server catalogues.
 */

// --- level curve (mirror of server) ------------------------------------------

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  const n = level - 1;
  return 60 * n + 20 * n * n;
}

export function levelForXp(xp: number): {
  level: number;
  intoLevel: number;
  levelSpan: number;
} {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const base = xpForLevel(level);
  return { level, intoLevel: xp - base, levelSpan: xpForLevel(level + 1) - base };
}

export const LEVEL_TITLES = [
  'Number Newbie', // 1
  'Digit Explorer', // 2
  'Sum Seeker', // 3
  'Pattern Finder', // 4
  'Fraction Friend', // 5
  'Equation Solver', // 6
  'Shape Scout', // 7
  'Math Mapper', // 8
  'Problem Crusher', // 9
  'Number Ninja', // 10
  'Math Mentor', // 11
  'Grand Calculator', // 12+
];

export function levelTitle(level: number): string {
  return LEVEL_TITLES[Math.min(level, LEVEL_TITLES.length) - 1];
}

// --- badges (display mirror of server BADGES) ----------------------------------

export interface BadgeMeta {
  id: string;
  title: string;
  description: string;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold';
}

export const BADGE_META: BadgeMeta[] = [
  {
    id: 'first_lesson',
    title: 'First Steps',
    description: 'Generate your first lesson',
    icon: '📘',
    tier: 'bronze',
  },
  {
    id: 'lessons_5',
    title: 'Bookworm',
    description: 'Generate 5 lessons',
    icon: '📚',
    tier: 'silver',
  },
  {
    id: 'lessons_15',
    title: 'Library Regular',
    description: 'Generate 15 lessons',
    icon: '🏛️',
    tier: 'gold',
  },
  {
    id: 'first_quiz',
    title: 'Quiz Rookie',
    description: 'Complete your first quiz',
    icon: '✏️',
    tier: 'bronze',
  },
  {
    id: 'quiz_perfect',
    title: 'Flawless',
    description: 'Score 100% on a quiz',
    icon: '💯',
    tier: 'bronze',
  },
  {
    id: 'quiz_ace5',
    title: 'Ace Operator',
    description: 'Score 100% on 5 quizzes',
    icon: '🏅',
    tier: 'silver',
  },
  {
    id: 'sharpshooter',
    title: 'Sharpshooter',
    description: '90%+ accuracy across 5+ quizzes',
    icon: '🎯',
    tier: 'gold',
  },
  {
    id: 'first_game',
    title: 'Player One',
    description: 'Play your first game',
    icon: '🎮',
    tier: 'bronze',
  },
  {
    id: 'games_10',
    title: 'Frequent Gamer',
    description: 'Play 10 games',
    icon: '🕹️',
    tier: 'silver',
  },
  {
    id: 'game_master',
    title: 'Game Master',
    description: 'Win a game with a perfect score',
    icon: '🏆',
    tier: 'gold',
  },
  {
    id: 'streak_3',
    title: 'Warming Up',
    description: 'Learn 3 days in a row',
    icon: '🔥',
    tier: 'bronze',
  },
  {
    id: 'streak_7',
    title: 'On Fire',
    description: '7-day learning streak',
    icon: '🌶️',
    tier: 'silver',
  },
  {
    id: 'streak_14',
    title: 'Unstoppable',
    description: '14-day learning streak',
    icon: '⚡',
    tier: 'gold',
  },
  {
    id: 'streak_30',
    title: 'Legend',
    description: '30-day learning streak',
    icon: '👑',
    tier: 'gold',
  },
  {
    id: 'level_5',
    title: 'Rising Star',
    description: 'Reach level 5',
    icon: '⭐',
    tier: 'silver',
  },
  {
    id: 'level_10',
    title: 'Number Ninja',
    description: 'Reach level 10',
    icon: '🥋',
    tier: 'gold',
  },
  {
    id: 'xp_500',
    title: 'Point Collector',
    description: 'Earn 500 XP',
    icon: '✨',
    tier: 'silver',
  },
  {
    id: 'xp_2000',
    title: 'XP Machine',
    description: 'Earn 2000 XP',
    icon: '🌠',
    tier: 'gold',
  },
  {
    id: 'first_reward',
    title: 'Treat Yourself',
    description: 'Unlock your first reward',
    icon: '🎁',
    tier: 'bronze',
  },
  {
    id: 'collector',
    title: 'Collector',
    description: 'Unlock 3 rewards',
    icon: '🛍️',
    tier: 'silver',
  },
];

export function badgeMeta(id: string): BadgeMeta {
  return (
    BADGE_META.find((b) => b.id === id) ?? {
      id,
      title: id,
      description: '',
      icon: '🎖️',
      tier: 'bronze',
    }
  );
}

// --- daily missions (display mirror of server MISSIONS) -------------------------

export const MISSION_META: Record<string, { title: string; hint: string; icon: string }> =
  {
    m_lesson: { title: 'Fresh Start', hint: 'Generate a lesson today', icon: '📖' },
    m_quiz_perfect: {
      title: 'Perfect Landing',
      hint: 'Score 100% on a quiz',
      icon: '💯',
    },
    m_games: { title: 'Double Play', hint: 'Play 2 games today', icon: '🎮' },
    m_correct: {
      title: 'Straight Answers',
      hint: 'Answer 8 quiz questions correctly',
      icon: '✔️',
    },
    m_points: { title: 'XP Sprint', hint: 'Earn 60 XP today', icon: '⚡' },
    m_streak: {
      title: 'Keep It Alive',
      hint: 'Do any learning activity today',
      icon: '🔥',
    },
  };

// --- reward shop (display mirror of server REWARDS) ------------------------------

export interface RewardMeta {
  id: string;
  title: string;
  description: string;
  cost: number;
  type: 'avatar' | 'theme' | 'celebration';
  /** Avatar emoji / theme swatch / celebration icon. */
  preview: string;
}

export const REWARD_META: RewardMeta[] = [
  {
    id: 'a_star',
    title: 'Star Avatar',
    description: 'A shining star avatar',
    cost: 40,
    type: 'avatar',
    preview: '⭐',
  },
  {
    id: 'a_rocket',
    title: 'Rocket Avatar',
    description: 'Blast off with a rocket',
    cost: 60,
    type: 'avatar',
    preview: '🚀',
  },
  {
    id: 'a_owl',
    title: 'Wise Owl Avatar',
    description: 'The wise owl look',
    cost: 80,
    type: 'avatar',
    preview: '🦉',
  },
  {
    id: 'a_dragon',
    title: 'Dragon Avatar',
    description: 'A mighty math dragon',
    cost: 120,
    type: 'avatar',
    preview: '🐉',
  },
  {
    id: 'a_unicorn',
    title: 'Unicorn Avatar',
    description: 'Magical and rare',
    cost: 150,
    type: 'avatar',
    preview: '🦄',
  },
  {
    id: 't_ocean',
    title: 'Ocean Theme',
    description: 'Cool teal accents',
    cost: 100,
    type: 'theme',
    preview: '#0e9488',
  },
  {
    id: 't_violet',
    title: 'Violet Theme',
    description: 'A calm violet accent',
    cost: 120,
    type: 'theme',
    preview: '#7c5cf0',
  },
  {
    id: 't_rose',
    title: 'Rose Theme',
    description: 'Soft rose accents',
    cost: 120,
    type: 'theme',
    preview: '#e0447a',
  },
  {
    id: 't_forest',
    title: 'Forest Theme',
    description: 'Deep green accents',
    cost: 140,
    type: 'theme',
    preview: '#2f9e44',
  },
  {
    id: 'c_confetti',
    title: 'Confetti Burst',
    description: 'Celebrate with confetti',
    cost: 60,
    type: 'celebration',
    preview: '🎊',
  },
  {
    id: 'c_stars',
    title: 'Star Shower',
    description: 'A shower of stars',
    cost: 80,
    type: 'celebration',
    preview: '🌟',
  },
  {
    id: 'c_fireworks',
    title: 'Fireworks',
    description: 'Full fireworks finale',
    cost: 100,
    type: 'celebration',
    preview: '🎆',
  },
];

export function rewardMeta(id: string): RewardMeta | undefined {
  return REWARD_META.find((r) => r.id === id);
}

// --- equipped cosmetics (client-side choice; unlocks are server-side) -------------

const EQUIP_KEY = 'lws:equipped';

export interface Equipped {
  avatar: string | null; // reward id or null = default sparkle
  theme: string | null; // reward id or null = brand orange
  celebration: string | null; // reward id or null = simple pulse
}

export const DEFAULT_EQUIPPED: Equipped = {
  avatar: null,
  theme: null,
  celebration: null,
};

export function loadEquipped(): Equipped {
  try {
    const raw = localStorage.getItem(EQUIP_KEY);
    if (!raw) return DEFAULT_EQUIPPED;
    const parsed = JSON.parse(raw) as Partial<Equipped>;
    return {
      avatar: parsed.avatar ?? null,
      theme: parsed.theme ?? null,
      celebration: parsed.celebration ?? null,
    };
  } catch {
    return DEFAULT_EQUIPPED;
  }
}

export function saveEquipped(e: Equipped): void;
export function saveEquipped(patch: Partial<Equipped>): void;
export function saveEquipped(e: Equipped | Partial<Equipped>): void {
  try {
    const merged = { ...loadEquipped(), ...e } as Equipped;
    localStorage.setItem(EQUIP_KEY, JSON.stringify(merged));
  } catch {
    /* storage unavailable — cosmetic only */
  }
}

export const THEME_VARS: Record<string, Record<string, string>> = {
  t_ocean: {
    '--lws-primary': '#0e9488',
    '--lws-primary-strong': '#0b7a70',
    '--lws-primary-soft': '#dff5f2',
    '--lws-primary-soft-line': '#a8e0da',
  },
  t_violet: {
    '--lws-primary': '#7c5cf0',
    '--lws-primary-strong': '#6544d6',
    '--lws-primary-soft': '#eee9fd',
    '--lws-primary-soft-line': '#cfc2f8',
  },
  t_rose: {
    '--lws-primary': '#e0447a',
    '--lws-primary-strong': '#c23262',
    '--lws-primary-soft': '#fde9f0',
    '--lws-primary-soft-line': '#f7c4d6',
  },
  t_forest: {
    '--lws-primary': '#2f9e44',
    '--lws-primary-strong': '#237a33',
    '--lws-primary-soft': '#e6f6e9',
    '--lws-primary-soft-line': '#bfe6c8',
  },
};

/** Apply (or clear) the equipped theme on <html>. */
export function applyTheme(themeId: string | null): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  // Clear every themed var first, then set the active one's.
  for (const vars of Object.values(THEME_VARS)) {
    for (const name of Object.keys(vars)) root.style.removeProperty(name);
  }
  if (themeId && THEME_VARS[themeId]) {
    for (const [name, value] of Object.entries(THEME_VARS[themeId])) {
      root.style.setProperty(name, value);
    }
  }
}

// --- game difficulty labels ---------------------------------------------------

export const DIFFICULTY_LABELS = ['Gentle', 'Steady', 'Tricky', 'Expert'];

export function difficultyLabel(rating: number): string {
  return DIFFICULTY_LABELS[Math.max(0, Math.min(3, rating))];
}

// --- recommendations -------------------------------------------------------------

export interface ConceptStat {
  concept: string;
  correct: number;
  total: number;
  accuracy: number;
}

/** Concepts the student struggles with most (lowest accuracy, enough data). */
export function weakestConcepts(stats: ConceptStat[], limit = 3): ConceptStat[] {
  return stats
    .filter((s) => s.total >= 2 && s.accuracy < 0.7)
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, limit);
}

export interface Recommendation {
  id: string;
  title: string;
  detail: string;
  action: { type: 'game'; gameId: string } | { type: 'lesson'; topic: string };
}

const CONCEPT_GAME_HINTS: Array<{ match: RegExp; gameId: string; label: string }> = [
  {
    match: /fraction|numerator|denominator|pie/i,
    gameId: 'fraction-match',
    label: 'fraction pies',
  },
  {
    match: /number line|decimal|place value|negative/i,
    gameId: 'number-line',
    label: 'the number line',
  },
  {
    match: /add|subtract|multipl|divide|arithmetic|times table|mental/i,
    gameId: 'quick-fire',
    label: 'quick-fire drills',
  },
  {
    match: /equation|algebra|variable|solve for|linear/i,
    gameId: 'equation-match',
    label: 'equation matching',
  },
  {
    match: /angle|triangle|shape|area|perimeter|geometry|circle|polygon/i,
    gameId: 'shape-snap',
    label: 'shape challenges',
  },
];

/** Build personalized next-step suggestions from weak concepts + profile. */
export function buildRecommendations(
  concepts: ConceptStat[],
  profile: { games: number; quizzes: number; lessons: number },
): Recommendation[] {
  const recs: Recommendation[] = [];
  for (const c of weakestConcepts(concepts)) {
    const hint = CONCEPT_GAME_HINTS.find((h) => h.match.test(c.concept));
    if (hint) {
      recs.push({
        id: `rec-${c.concept}`,
        title: `Strengthen ${c.concept}`,
        detail: `${Math.round(c.accuracy * 100)}% accuracy so far — a round of ${hint.label} will help.`,
        action: { type: 'game', gameId: hint.gameId },
      });
    } else {
      recs.push({
        id: `rec-${c.concept}`,
        title: `Review ${c.concept}`,
        detail: `${Math.round(c.accuracy * 100)}% accuracy — ask Sasha for a fresh lesson on it.`,
        action: { type: 'lesson', topic: c.concept },
      });
    }
  }
  if (profile.games === 0) {
    recs.push({
      id: 'rec-first-game',
      title: 'Try your first game',
      detail: 'Games are a fun way to build number sense — scores earn XP too.',
      action: { type: 'game', gameId: 'fraction-match' },
    });
  }
  if (profile.quizzes === 0 && profile.lessons > 0) {
    recs.push({
      id: 'rec-first-quiz',
      title: 'Take a lesson quiz',
      detail: 'Finish reading a lesson, then check what you retained.',
      action: { type: 'lesson', topic: '' },
    });
  }
  return recs.slice(0, 3);
}
