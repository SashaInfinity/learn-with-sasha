/**
 * API routes: profile + Gemini proxy (lesson/chat/simplify/solve) + sessions.
 * All require authentication. The Gemini key is used only in lib/gemini.ts.
 *
 * Chat and solve are session-scoped: every turn is persisted to
 * learn_chat_history with its session_id, so the sidebar can list and replay
 * past conversations including Sasha's explanations.
 */
import { z } from 'zod';
import { asyncRouter } from '../lib/async-router.js';
import { requireAuth } from '../lib/auth.js';
import { awardEvent } from '../lib/gamify.js';
import {
  generateLesson,
  generateQuiz,
  generateChatTitle,
  chatReply,
  simplifyText,
  solveProblem,
  type LessonResult,
} from '../lib/gemini.js';
import { loadImageFile, generateImage, getQuotaStatus, userGeneratedToday, getUsage } from '../lib/images.js';
import { QUOTA_EXHAUSTED_MESSAGE } from '../lib/images.js';
import { synthesize } from '../lib/tts.js';
import { fallbackTitle, isDefaultTitle } from '../lib/titles.js';
import {
  buildVisualPrompt,
  visualAlt,
  VISUAL_STYLES,
  autoStyle,
  type VisualStyle,
} from '../lib/visuals.js';
import {
  addMessage,
  getHistory,
  getSessionMessages,
  getSessionTitle,
  countSessionMessages,
  clearHistory,
  getPreferences,
  savePreferences,
  saveLesson,
  listLessons,
  getLesson,
  updateLessonQuiz,
  listSessions,
  createSession,
  patchSession,
  deleteSession,
  getSessionKind,
  type ChatKind,
} from '../lib/store.js';

export const apiRouter = asyncRouter();
apiRouter.use(requireAuth);

// --- profile / preferences ------------------------------------------------

apiRouter.get('/profile/preferences', async (req, res) => {
  const prefs = await getPreferences(req.user!.id);
  res.json({ preferences: prefs });
});

const PrefsSchema = z.object({
  interests: z.array(z.string()).default([]),
  language: z.string().default('English'),
});

apiRouter.put('/profile/preferences', async (req, res) => {
  const parsed = PrefsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preferences', details: parsed.error.flatten() });
    return;
  }
  await savePreferences({ userId: req.user!.id, ...parsed.data });
  res.json({ ok: true });
});

// --- sessions -------------------------------------------------------------

apiRouter.get('/sessions', async (req, res) => {
  const sessions = await listSessions(req.user!.id);
  res.json({ sessions });
});

const CreateSessionSchema = z.object({
  kind: z.enum(['lesson', 'solver', 'chat']).default('chat'),
  title: z.string().max(120).optional(),
});

apiRouter.post('/sessions', async (req, res) => {
  const parsed = CreateSessionSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid session', details: parsed.error.flatten() });
    return;
  }
  const session = await createSession({ userId: req.user!.id, ...parsed.data });
  res.json({ session });
});

const PatchSessionSchema = z.object({ title: z.string().max(120) });

apiRouter.patch('/sessions/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid session id' });
    return;
  }
  const parsed = PatchSessionSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid patch', details: parsed.error.flatten() });
    return;
  }
  await patchSession(req.user!.id, id, parsed.data);
  res.json({ ok: true });
});

apiRouter.delete('/sessions/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid session id' });
    return;
  }
  await deleteSession(req.user!.id, id);
  res.json({ ok: true });
});

apiRouter.get('/sessions/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid session id' });
    return;
  }
  const kind = await getSessionKind(req.user!.id, id);
  if (!kind) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  const messages = await getSessionMessages(req.user!.id, id);
  res.json({ session: { id, kind }, messages });
});

// --- lessons --------------------------------------------------------------

const LessonSchema = z.object({
  name: z.string().min(1),
  interests: z.string().default(''),
  topic: z.string().min(1),
  language: z.string().default('English'),
  hasUploadedNote: z.boolean().default(false),
  // Adapts depth + vocabulary of the explanation. Optional for older clients.
  level: z.enum(['beginner', 'intermediate', 'advanced']).default('intermediate'),
});

apiRouter.post('/lesson', async (req, res) => {
  const parsed = LessonSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request', details: parsed.error.flatten() });
    return;
  }
  let result: LessonResult;
  try {
    result = await generateLesson(parsed.data);
  } catch (err) {
    console.error('[api/lesson] generation error:', err);
    const msg = err instanceof Error ? err.message : '';
    const friendly = /rate|quota|429/i.test(msg)
      ? 'Sasha is extra busy right now — please try again in a moment.'
      : /could not write/i.test(msg)
        ? msg
        : /timeout|took too long/i.test(msg)
          ? 'That took too long — please try again.'
          : 'Failed to generate lesson';
    res.status(503).json({ error: friendly });
    return;
  }
  // The lesson exists — a persistence hiccup must not throw it away.
  let saved = { id: 0, createdAt: new Date().toISOString() };
  try {
    saved = await saveLesson({
      userId: req.user!.id,
      topic: parsed.data.topic,
      content: result.lesson,
      quiz: result.quiz,
    });
  } catch (err) {
    console.error('[api/lesson] save failed (lesson still returned):', err);
  }
  // XP for generating a lesson — server-side only, keyed by the lesson row id
  // so replays can't double-award. Failures never block the lesson response.
  if (saved.id > 0) {
    awardEvent(req.user!.id, { kind: 'lesson', refKey: `lesson:${saved.id}` }).catch((err) =>
      console.error('[api/lesson] gamification award failed:', err),
    );
  }
  res.json({
    lesson: result.lesson,
    quiz: result.quiz,
    id: saved.id,
    createdAt: saved.createdAt,
  });
});

// --- on-demand quiz for stored lessons -------------------------------------
// Older lessons predate the quiz feature (quiz: []). This generates a
// 3-question quiz from the STORED lesson content and persists it, so the
// Learning Page can offer Take Quiz for every completed lesson.
const QuizReqSchema = z.object({
  lessonId: z.number().int().positive(),
});

apiRouter.post('/quiz', async (req, res) => {
  const parsed = QuizReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request', details: parsed.error.flatten() });
    return;
  }
  const lesson = await getLesson(req.user!.id, parsed.data.lessonId);
  if (!lesson) {
    res.status(404).json({ error: 'Lesson not found' });
    return;
  }
  if (lesson.quiz.length > 0) {
    // Already has a quiz — return it without spending a Gemini call.
    res.json({ quiz: lesson.quiz, generated: false });
    return;
  }
  const lessonText = [
    lesson.content.overview,
    lesson.content.explanation,
    lesson.content.visualIdea,
    lesson.content.summary,
    ...(lesson.content.keyPoints ?? []),
  ]
    .filter(Boolean)
    .join('\n\n');
  try {
    const quiz = await generateQuiz({ topic: lesson.topic, lessonText });
    // Persist so the next visit doesn't regenerate.
    await updateLessonQuiz(req.user!.id, lesson.id, quiz).catch((err) =>
      console.error('[api/quiz] save failed (quiz still returned):', err),
    );
    res.json({ quiz, generated: true });
  } catch (err) {
    console.error('[api/quiz] error:', err);
    const msg = err instanceof Error ? err.message : '';
    const friendly = /rate|quota|429/i.test(msg)
      ? 'Sasha is extra busy right now — please try again in a moment.'
      : 'The tutor could not write a quiz for this lesson.';
    res.status(503).json({ error: friendly });
  }
});

// --- cached concept illustrations ------------------------------------------
// Images generated for lessons, served from the disk cache with immutable
// caching so repeat views never refetch (and never regenerate).
apiRouter.get('/images/:file', async (req, res) => {
  const buf = await loadImageFile(String(req.params.file));
  if (!buf) {
    res.status(404).json({ error: 'Image not found' });
    return;
  }
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.send(buf);
});

// --- on-demand visual explanations (AI image generation) -------------------
// POST /api/visual — generate an educational image from a topic (+ optional
// lesson context). Auth-required, per-user throttled, cache-aware; images
// land in the same disk store the lesson illustrator uses.

const VisualRequestSchema = z.object({
  topic: z.string().trim().min(3, 'Topic must be at least 3 characters').max(300),
  context: z.string().trim().max(4000).optional(),
  style: z
    .enum(['auto', 'concept', 'diagram', 'process', 'steps', 'math', 'realworld', 'threed', 'comparison'])
    .default('auto'),
  /** 1-based regeneration attempt — busts the disk cache for a fresh image. */
  variant: z.number().int().min(1).max(12).optional(),
});

interface VisualHistoryItem {
  topic: string;
  style: VisualStyle;
  url: string;
  createdAt: string;
}

/** In-memory per-user state: one in-flight generation + recent results.
 *  Deliberately NOT a database table (no schema change): recents reset on
 *  restart, while the images themselves stay on disk and re-serve instantly. */
const visualState = new Map<
  number,
  { inflight: boolean; recent: VisualHistoryItem[]; windowStart: number; count: number }
>();

const VISUAL_PER_USER_PER_MINUTE = 5;
const VISUAL_RECENT_CAP = 12;
/** Student-level daily generation cap (actual API generations; cache hits
 *  are free). Tunable without code changes. */
const VISUAL_DAILY_LIMIT = Number(process.env.VISUAL_DAILY_LIMIT ?? 20);

function visualUser(userId: number) {
  let s = visualState.get(userId);
  if (!s) {
    s = { inflight: false, recent: [], windowStart: Date.now(), count: 0 };
    visualState.set(userId, s);
  }
  return s;
}

apiRouter.post('/visual', async (req, res) => {
  const parsed = VisualRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Invalid request';
    res.status(400).json({ error: first });
    return;
  }
  const userId = req.user!.id;
  const state = visualUser(userId);

  // Duplicate-click / concurrent guard: one generation per user at a time.
  if (state.inflight) {
    res.status(429).json({ error: 'Still generating your previous image — one moment.' });
    return;
  }
  // Per-user rate window (the global /api limiter already caps 60/min).
  const now = Date.now();
  if (now - state.windowStart > 60_000) {
    state.windowStart = now;
    state.count = 0;
  }
  if (state.count >= VISUAL_PER_USER_PER_MINUTE) {
    res.status(429).json({
      error: 'That is 5 images in a minute — give it a short breather so the quota lasts.',
    });
    return;
  }
  // Student-level DAILY cap on real generations (cache hits bypass this —
  // checked before the quota gate so cached visuals stay always-available).
  const usedToday = await userGeneratedToday(userId);
  if (usedToday >= VISUAL_DAILY_LIMIT) {
    res.status(429).json({
      error: `You have generated ${VISUAL_DAILY_LIMIT} images today — your daily limit. Cached visuals and everything else still work; the limit resets tomorrow.`,
      code: 'student_daily_limit',
    });
    return;
  }
  // Quota circuit breaker: if Google already closed the door today, say so
  // instantly (no API call) with the honest message.
  const quota = getQuotaStatus();
  if (!quota.available) {
    res.status(429).json({
      error: QUOTA_EXHAUSTED_MESSAGE,
      code: quota.dailyExhausted ? 'quota_daily' : 'rate_limited',
      retryInMinutes: quota.retryInMinutes ?? undefined,
    });
    return;
  }

  const { topic, context, style, variant } = parsed.data;
  const prompt = buildVisualPrompt({ topic, context, style });
  const styleMeta =
    style === 'auto' ? autoStyle(topic) : VISUAL_STYLES.find((s) => s.id === style)!;

  state.inflight = true;
  state.count += 1;
  try {
    const result = await generateImage(prompt, { variant, userId });
    if (!result.ok) {
      const status =
        result.error.code === 'rate_limited' || result.error.code === 'timeout' ? 503 : 502;
      res.status(status).json({
        error: result.error.message,
        code: result.error.code,
        ...(result.error.code === 'rate_limited'
          ? {
              daily: result.error.daily ?? false,
              retryInMinutes: result.error.retryInMinutes ?? undefined,
            }
          : {}),
      });
      return;
    }
    state.recent = [
      { topic, style: styleMeta.id, url: result.url, createdAt: new Date().toISOString() },
      ...state.recent.filter((r) => r.url !== result.url),
    ].slice(0, VISUAL_RECENT_CAP);
    res.json({
      image: { url: result.url, alt: visualAlt(topic, styleMeta.label) },
      style: styleMeta.id,
      styleLabel: styleMeta.label,
      cached: result.cached,
    });
  } finally {
    state.inflight = false;
  }
});

apiRouter.get('/visual/recent', async (req, res) => {
  const state = visualState.get(req.user!.id);
  res.json({ recent: state?.recent ?? [] });
});

/** Quota + personal usage status — lets the UI show the real state BEFORE a
 *  student attempts a generation (fail fast, no wasted request). */
apiRouter.get('/visual/status', async (req, res) => {
  const quota = getQuotaStatus();
  const usage = await getUsage();
  const mine = await userGeneratedToday(req.user!.id);
  res.json({
    quota: {
      available: quota.available,
      dailyExhausted: quota.dailyExhausted,
      retryInMinutes: quota.retryInMinutes ?? undefined,
    },
    usage: {
      generatedToday: mine,
      dailyLimit: VISUAL_DAILY_LIMIT,
      siteGeneratedToday: usage.generated,
      siteCacheHitsToday: usage.cacheHits,
    },
  });
});

apiRouter.get('/lessons', async (req, res) => {
  const lessons = await listLessons(req.user!.id);
  res.json({ lessons });
});

apiRouter.get('/lessons/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid lesson id' });
    return;
  }
  const lesson = await getLesson(req.user!.id, id);
  if (!lesson) {
    res.status(404).json({ error: 'Lesson not found' });
    return;
  }
  res.json({ lesson });
});

// --- chat (session-scoped lesson follow-up) ------------------------------

const ChatSchema = z.object({
  sessionId: z.number().int(),
  message: z.string().min(1),
  context: z
    .object({
      name: z.string().default('there'),
      topic: z.string().default(''),
      interests: z.string().default(''),
      language: z.string().default('English'),
    })
    .default({}),
});

// --- append a message to a session WITHOUT invoking Gemini ----------------
// Used when a structured lesson is generated: the lesson text is appended as a
// model turn so it shows in the sidebar thread, without injecting a fake user
// question. Body: { role: 'user'|'model', text, title? }.
const AppendMessageSchema = z.object({
  role: z.enum(['user', 'model']),
  text: z.string().min(1),
  // Lesson topics can run long — accept generously, store capped.
  title: z
    .string()
    .max(300)
    .optional()
    .transform((t) => t?.slice(0, 120)),
});

apiRouter.post('/sessions/:id/messages', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid session id' });
    return;
  }
  const parsed = AppendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid message', details: parsed.error.flatten() });
    return;
  }
  const kind = await getSessionKind(req.user!.id, id);
  if (!kind) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  await addMessage({
    userId: req.user!.id,
    sessionId: id,
    kind,
    role: parsed.data.role,
    text: parsed.data.text,
  });
  if (parsed.data.title) await patchSession(req.user!.id, id, { title: parsed.data.title });
  res.json({ ok: true });
});

apiRouter.post('/chat', async (req, res) => {
  const parsed = ChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request', details: parsed.error.flatten() });
    return;
  }
  const userId = req.user!.id;
  const { sessionId } = parsed.data;

  const sessionKind = await getSessionKind(userId, sessionId);
  if (!sessionKind) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  // Persist the user's turn first (also bumps the session's updated_at).
  await addMessage({
    userId,
    sessionId,
    kind: 'chat',
    role: 'user',
    text: parsed.data.message,
  });

  // Load this session's recent history for context, excluding the turn we
  // just wrote (the SDK replays it via the user message below).
  const history = (await getSessionMessages(userId, sessionId))
    .slice(0, -1) // drop the just-saved user turn
    .slice(-20)
    .map((m) => ({ role: m.role, text: m.text }));

  // Auto-title ONCE: only on the session's first exchange and only while the
  // title is still the placeholder — later turns never rewrite it. The title
  // model call runs alongside the reply call; failures fall back to a
  // deterministic title derived from the message, so titling never blocks.
  const shouldTitle =
    history.length === 0 && isDefaultTitle(await getSessionTitle(userId, sessionId));
  const titlePromise = shouldTitle
    ? generateChatTitle({ kind: 'chat', firstMessage: parsed.data.message }).catch(() =>
        fallbackTitle('chat', parsed.data.message),
      )
    : null;
  const finalizeTitle = async () => {
    if (!titlePromise) return;
    try {
      // The user's turn is already persisted, so the topic stands even when
      // the reply itself fails — title in both outcomes.
      await patchSession(userId, sessionId, { title: await titlePromise });
    } catch (err) {
      console.error('[api/chat] auto-title failed:', err);
    }
  };

  try {
    const reply = await chatReply({
      history,
      message: parsed.data.message,
      context: parsed.data.context,
    });
    await addMessage({ userId, sessionId, kind: 'chat', role: 'model', text: reply });
    await finalizeTitle();
    res.json({ reply });
  } catch (err) {
    await finalizeTitle();
    console.error('[api/chat] error:', err);
    const msg = err instanceof Error ? err.message : '';
    const friendly = /rate|quota|429/i.test(msg)
      ? 'Sasha is extra busy right now — please try again in a moment.'
      : /timeout|took too long/i.test(msg)
        ? 'That took too long — please try again.'
        : 'Failed to get reply';
    res.status(503).json({ error: friendly });
  }
});

// --- simplify -------------------------------------------------------------

const SimplifySchema = z.object({
  text: z.string().min(1),
  language: z.string().default('English'),
});

apiRouter.post('/simplify', async (req, res) => {
  const parsed = SimplifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'text is required' });
    return;
  }
  try {
    const simplified = await simplifyText(parsed.data.text, parsed.data.language);
    res.json({ reply: simplified });
  } catch (err) {
    console.error('[api/simplify] error:', err);
    res.status(500).json({ error: 'Failed to simplify' });
  }
});

// --- text-to-speech (local Piper) ----------------------------------------

const TtsSchema = z.object({
  text: z.string().min(1).max(500),
});

apiRouter.post('/tts', async (req, res) => {
  const parsed = TtsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request', details: parsed.error.flatten() });
    return;
  }
  try {
    const wav = await synthesize(parsed.data.text);
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(wav);
  } catch (err) {
    console.error('[api/tts] error:', err);
    res.status(503).json({ error: 'Voice synthesis unavailable' });
  }
});

// --- math solver (session-scoped) -----------------------------------------

const SolveSchema = z.object({
  sessionId: z.number().int(),
  problemText: z.string().optional(),
  image: z
    .object({ base64: z.string(), mimeType: z.string() })
    .optional(),
  language: z.string().default('English'),
});

apiRouter.post('/solve', async (req, res) => {
  const parsed = SolveSchema.safeParse(req.body);
  if (!parsed.success || (!parsed.data.problemText && !parsed.data.image)) {
    res.status(400).json({ error: 'Provide problemText and/or an image' });
    return;
  }
  const userId = req.user!.id;
  const { sessionId } = parsed.data;

  const sessionKind = await getSessionKind(userId, sessionId);
  if (!sessionKind) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  const userText = parsed.data.problemText || '(solve the problem in the image)';

  await addMessage({
    userId,
    sessionId,
    kind: 'solver',
    role: 'user',
    text: userText,
    imageBase64: parsed.data.image?.base64 ?? null,
  });

  // Auto-title ONCE — first exchange only, placeholder title only. Photo-only
  // problems carry no text worth titling from, so they keep the kind default.
  const isFirstExchange = (await countSessionMessages(userId, sessionId)) === 1;
  const shouldTitle =
    isFirstExchange &&
    !!parsed.data.problemText &&
    isDefaultTitle(await getSessionTitle(userId, sessionId));
  const titlePromise = shouldTitle
    ? generateChatTitle({ kind: 'solver', firstMessage: parsed.data.problemText! }).catch(() =>
        fallbackTitle('solver', parsed.data.problemText),
      )
    : null;
  const finalizeTitle = async () => {
    if (!titlePromise) return;
    try {
      await patchSession(userId, sessionId, { title: await titlePromise });
    } catch (err) {
      console.error('[api/solve] auto-title failed:', err);
    }
  };

  try {
    const result = await solveProblem(parsed.data);
    await addMessage({ userId, sessionId, kind: 'solver', role: 'model', text: result.raw });
    await finalizeTitle();
    res.json({
      steps: result.steps,
      finalAnswer: result.finalAnswer,
      reply: result.raw,
    });
  } catch (err) {
    await finalizeTitle();
    console.error('[api/solve] error:', err);
    res.status(500).json({ error: 'Failed to solve problem' });
  }
});

// --- history (legacy, kind-filtered; sessions are preferred now) ----------

apiRouter.get('/history', async (req, res) => {
  const kind = (req.query.kind as ChatKind | undefined) ?? undefined;
  const history = await getHistory(req.user!.id, kind);
  res.json({ history });
});

apiRouter.delete('/history', async (req, res) => {
  const kind = (req.query.kind as ChatKind | undefined) ?? undefined;
  await clearHistory(req.user!.id, kind);
  res.json({ ok: true });
});
