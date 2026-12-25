/**
 * Wire types for the gamification API. Mirrors server/src/lib/gamify.ts —
 * the shapes returned by GET /api/gamification, POST /api/gamification/award
 * and the leaderboard endpoint.
 */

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

export interface MissionState {
  id: string;
  progress: number;
  target: number;
  xp: number;
  done: boolean;
}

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
  missions: MissionState[];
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

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  name: string;
  xp: number;
}

export interface LeaderboardResponse {
  range: 'daily' | 'weekly' | 'all';
  entries: LeaderboardEntry[];
  viewerRank: number | null;
}
