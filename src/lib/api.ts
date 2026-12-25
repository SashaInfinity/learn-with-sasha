/**
 * Typed API client for the learn-with-sasha backend.
 *
 * All requests send credentials (the httpOnly auth cookie). The JWT itself
 * never lives in JS-accessible storage — it's managed entirely by the cookie.
 */
import type {
  CurrentUser,
  Preferences,
  SavedLesson,
  LessonContent,
  QuizQuestion,
  SolveResult,
  ChatHistoryEntry,
  ChatKind,
  SessionSummary,
} from '../types';
import type {
  GamificationProfile,
  AwardResult,
  LeaderboardResponse,
} from './gamification-types';

const BASE = ''; // same origin; nginx proxies /auth and /api to the backend

/** Default request timeout. AI endpoints (chat/lesson/solve) get far longer. */
const DEFAULT_TIMEOUT_MS = 30_000;
const AI_TIMEOUT_MS = 120_000;

interface RequestOptions extends RequestInit {
  /** Abort the request after this many ms. Defaults to 30s. */
  timeoutMs?: number;
}

async function request<T>(path: string, init?: RequestOptions): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, ...fetchInit } = init ?? {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      ...fetchInit,
      signal: controller.signal,
    });
  } catch (err) {
    // Two user-facing transport failures: we aborted on timeout, or the
    // network never answered. Anything else rethrows untouched.
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('That took too long — please try again.');
    }
    if (err instanceof TypeError) {
      throw new Error("Can't reach the server — check your connection.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      detail = body?.error ?? detail;
    } catch {
      /* ignore parse errors */
    }
    const err = new Error(detail) as Error & { status: number };
    err.status = res.status;
    throw err;
  }
  // 204 No Content
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export interface LoginResponse {
  user: CurrentUser;
}
export interface MeResponse {
  user: CurrentUser | null;
}

export const api = {
  // --- auth ---
  login: (email: string, password: string, otpCode?: string) =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(
        otpCode ? { email, password, otp_code: otpCode } : { email, password },
      ),
    }),
  me: () => request<MeResponse>('/auth/me').then((r) => r.user),
  logout: () => request<{ ok: true }>('/auth/logout', { method: 'POST' }),

  // --- preferences ---
  getPreferences: () =>
    request<{ preferences: Preferences | null }>('/api/profile/preferences'),
  savePreferences: (prefs: Preferences) =>
    request<{ ok: true }>('/api/profile/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    }),

  // --- lessons ---
  generateLesson: (args: {
    name: string;
    interests: string;
    topic: string;
    language: string;
    hasUploadedNote: boolean;
    /** Adapts the explanation's depth + vocabulary. Defaults to intermediate. */
    level?: 'beginner' | 'intermediate' | 'advanced';
  }) =>
    request<{
      lesson: LessonContent;
      quiz: QuizQuestion[];
      id: number;
      createdAt: string;
    }>('/api/lesson', {
      method: 'POST',
      body: JSON.stringify(args),
      timeoutMs: AI_TIMEOUT_MS,
    }),
  listLessons: () => request<{ lessons: SavedLesson[] }>('/api/lessons'),
  getLesson: (id: number) => request<{ lesson: SavedLesson }>(`/api/lessons/${id}`),
  /** On-demand 3-question quiz for a stored lesson (older lessons have none).
   *  Returns the stored quiz when one exists; otherwise generates + persists. */
  lessonQuiz: (lessonId: number) =>
    request<{ quiz: QuizQuestion[]; generated: boolean }>('/api/quiz', {
      method: 'POST',
      body: JSON.stringify({ lessonId }),
      timeoutMs: AI_TIMEOUT_MS,
    }),

  // --- AI visual explanations (on-demand educational images) ---
  generateVisual: (args: {
    topic: string;
    context?: string;
    style?: string;
    variant?: number;
  }) =>
    request<{
      image: { url: string; alt: string };
      style: string;
      styleLabel: string;
      cached: boolean;
    }>('/api/visual', {
      method: 'POST',
      body: JSON.stringify(args),
      timeoutMs: AI_TIMEOUT_MS,
    }),
  recentVisuals: () =>
    request<{
      recent: Array<{ topic: string; style: string; url: string; createdAt: string }>;
    }>('/api/visual/recent'),
  /** Real quota + personal usage — powers the fail-fast banner. */
  visualStatus: () =>
    request<{
      quota: { available: boolean; dailyExhausted: boolean; retryInMinutes?: number };
      usage: { generatedToday: number; dailyLimit: number };
    }>('/api/visual/status'),

  // --- sessions (the sidebar list + replay) ---
  listSessions: () => request<{ sessions: SessionSummary[] }>('/api/sessions'),
  createSession: (kind?: ChatKind, title?: string) =>
    request<{ session: { id: number; kind: ChatKind; title: string } }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ kind, title }),
    }),
  getSession: (id: number) =>
    request<{
      session: { id: number; kind: ChatKind };
      messages: ChatHistoryEntry[];
    }>(`/api/sessions/${id}`),
  patchSession: (id: number, title: string) =>
    request<{ ok: true }>(`/api/sessions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    }),
  deleteSession: (id: number) =>
    request<{ ok: true }>(`/api/sessions/${id}`, { method: 'DELETE' }),

  // --- chat (session-scoped) ---
  chat: (
    sessionId: number,
    message: string,
    context: { name: string; topic: string; interests: string; language: string },
  ) =>
    request<{ reply: string }>('/api/chat', {
      method: 'POST',
      body: JSON.stringify({ sessionId, message, context }),
      timeoutMs: AI_TIMEOUT_MS,
    }),

  // --- append a message to a session WITHOUT invoking Gemini (e.g. a
  //     generated lesson dropped in as a model turn) ---
  appendMessage: (
    sessionId: number,
    args: { role: 'user' | 'model'; text: string; title?: string },
  ) =>
    request<{ ok: true }>(`/api/sessions/${sessionId}/messages`, {
      method: 'POST',
      body: JSON.stringify(args),
    }),

  // --- simplify ---
  simplify: (text: string, language = 'English') =>
    request<{ reply: string }>('/api/simplify', {
      method: 'POST',
      body: JSON.stringify({ text, language }),
      timeoutMs: AI_TIMEOUT_MS,
    }),

  // --- solver (session-scoped) ---
  solve: (
    sessionId: number,
    args: { problemText?: string; image?: { base64: string; mimeType: string } },
    language = 'English',
  ) =>
    request<SolveResult>('/api/solve', {
      method: 'POST',
      body: JSON.stringify({ sessionId, language, ...args }),
      timeoutMs: AI_TIMEOUT_MS,
    }),

  // --- history (legacy, kind-filtered) ---
  getHistory: (kind?: ChatKind) =>
    request<{ history: ChatHistoryEntry[] }>(
      `/api/history${kind ? `?kind=${kind}` : ''}`,
    ),
  clearHistory: (kind?: ChatKind) =>
    request<{ ok: true }>(`/api/history${kind ? `?kind=${kind}` : ''}`, {
      method: 'DELETE',
    }),

  // --- gamification ---
  getGamification: () => request<{ profile: GamificationProfile }>('/api/gamification'),
  awardGamification: (args: {
    kind: 'quiz' | 'game';
    subject: string;
    score: number;
    total: number;
    gameId?: string;
  }) =>
    request<{ result: AwardResult; profile: GamificationProfile }>(
      '/api/gamification/award',
      { method: 'POST', body: JSON.stringify(args) },
    ),
  getLeaderboard: (range: 'daily' | 'weekly' | 'all') =>
    request<LeaderboardResponse>(`/api/gamification/leaderboard?range=${range}`),
  unlockReward: (rewardId: string) =>
    request<{ coins: number; newBadges: string[]; profile: GamificationProfile }>(
      '/api/gamification/rewards/unlock',
      { method: 'POST', body: JSON.stringify({ rewardId }) },
    ),
};
