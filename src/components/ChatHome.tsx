/**
 * ChatHome — the post-login landing.
 *
 * A three-column layout (matching sasha_lms's .lws-grid):
 *   1. sessions sidebar (previous conversations — click to replay)
 *   2. the chat panel (current conversation)
 *   3. the 3D Sasha dock (rendered into #sasha-dock by SashaStage)
 *
 * Session lifecycle:
 *   - On mount, load the sessions list. If there are any, open the most recent.
 *   - "New chat" creates an empty 'chat' session and selects it.
 *   - Sending a message POSTs to /api/chat with the active sessionId; the
 *     backend persists both turns. Sending the first message auto-titles it.
 *   - Selecting a session loads its full message thread (the explanation
 *     history) into the chat panel.
 *   - The "Generate a lesson" action opens LessonModal; on success it posts the
 *     formatted lesson into the active chat as a model message (also persisted).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Role,
  type ChatHistoryEntry,
  type Message,
  type Preferences,
  type SessionSummary,
} from '../types';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useVoice } from '../context/VoiceContext';
import { useToast } from '../context/ToastContext';
import { useSashaAnchor } from '../hooks/useSashaAnchor';
import { SASHA_DOCK_ID } from './learnWithSasha/constants';

/** localStorage key for the most recently opened session (continuity on reload). */
const LAST_SESSION_KEY = 'lws:lastSessionId';

function rememberSession(id: number) {
  try {
    localStorage.setItem(LAST_SESSION_KEY, String(id));
  } catch {
    /* private mode / disabled storage — non-fatal */
  }
}
function recallSession(): number | null {
  try {
    const v = localStorage.getItem(LAST_SESSION_KEY);
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}
import Sidebar from './Sidebar';
import ChatPanel from './ChatPanel';
import LessonModal from './LessonModal';
import VisualModal from './VisualModal';
import {
  GraduationCapIcon,
  ImageIcon,
  MenuIcon,
  PlusIcon,
  XIcon,
} from './IconComponents';
import GamesModal from './GamesModal';
import ProgressDashboard, { ProgressPill } from './gamification/ProgressDashboard';
import { useGamification } from '../context/GamificationContext';

const SOLVER_HINTS = [
  'What is 15% of 80?',
  'Solve 2x² + 5x - 3 = 0',
  'Explain the Pythagorean theorem',
];

function toMessage(entry: ChatHistoryEntry): Message {
  return {
    role: entry.role,
    text: entry.text,
    image: entry.imageBase64 ? `data:image/png;base64,${entry.imageBase64}` : undefined,
  };
}

export default function ChatHome({ lessonTrigger }: { lessonTrigger: number }) {
  const { user } = useAuth();
  const { setMood, mood } = useVoice();
  const { toast } = useToast();
  const { refresh: refreshGamification } = useGamification();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  // True while a session's thread is being fetched (drives the chat skeleton).
  const [threadLoading, setThreadLoading] = useState(false);
  // Monotonic token guarding against out-of-order thread loads.
  const threadReqRef = useRef(0);
  const [thinking, setThinking] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lessonOpen, setLessonOpen] = useState(false);
  // "Generate Visual Explanation" — opens empty, or pre-filled from an AI
  // message via ChatPanel's per-message Visual action.
  const [visualOpen, setVisualOpen] = useState(false);
  const [visualPrefill, setVisualPrefill] = useState<{
    topic?: string;
    context?: string;
  }>({});
  // The navbar's "Generate Lesson" CTA bumps this counter; open the modal on
  // each bump (skip the initial mount value).
  useEffect(() => {
    if (lessonTrigger > 0) setLessonOpen(true);
  }, [lessonTrigger]);
  // Saved preferences — flow into chat/solve/lesson as the remembered context
  // (language + interests) so the experience is continuous across sessions.
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  // Ref so the persistence callback always writes to the right session, even
  // across re-renders where `activeId` may not have propagated.
  const activeIdRef = useRef<number | null>(null);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);
  // Sasha's dock. Registered as the stage anchor so the 3D character is placed
  // by layout — on desktop the tutor card, on mobile the compact strip.
  // fillY 0.88 leaves slack inside the dock box so her sweep while animating
  // (celebrate bounce, pointer yaw) can never reach the status chip below.
  // min 0.08 overrides fitScale's 0.3 floor: the dock box is small (96–208px),
  // so without it the floor clamps her scale UP and she spills over the chip.
  const dockRef = useRef<HTMLDivElement | null>(null);
  useSashaAnchor(dockRef, 'dock', { fillY: 0.85, fillX: 0.9, min: 0.08, max: 1.4 });

  const refreshSessions = useCallback(async () => {
    const { sessions: list } = await api.listSessions();
    setSessions(list);
    return list;
  }, []);

  // Initial load: fetch saved preferences + the sessions list, then reopen the
  // exact session the user last had open (localStorage) if it still exists —
  // falling back to the most recent. This gives seamless continuity on reload.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Preferences (language/interests) in parallel with the session list.
        api
          .getPreferences()
          .then(({ preferences }) => {
            if (!cancelled && preferences) setPrefs(preferences);
          })
          .catch(() => {});

        const list = await refreshSessions();
        if (cancelled) return;
        const last = recallSession();
        const target = last && list.some((s) => s.id === last) ? last : list[0]?.id;
        if (target) await selectSession(target);
      } catch {
        /* network — leave empty */
      } finally {
        if (!cancelled) setSessionsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectSession = useCallback(async (id: number) => {
    setActiveId(id);
    activeIdRef.current = id;
    rememberSession(id);
    // Clear immediately so the student never sees the previous conversation's
    // messages under the new session's title — the skeleton covers the fetch.
    setMessages([]);
    setThreadLoading(true);
    // Race guard: rapid session clicks fire overlapping fetches — only the
    // most recent selection may install its messages.
    const token = ++threadReqRef.current;
    try {
      const { messages: msgs } = await api.getSession(id);
      if (token !== threadReqRef.current) return; // a newer click won
      setMessages(msgs.map(toMessage));
    } catch {
      if (token !== threadReqRef.current) return;
      setMessages([]);
    } finally {
      if (token === threadReqRef.current) setThreadLoading(false);
    }
  }, []);

  const newChat = useCallback(async () => {
    const { session } = await api.createSession('chat');
    ++threadReqRef.current; // cancel any in-flight thread load
    setThreadLoading(false);
    setMessages([]);
    setActiveId(session.id);
    activeIdRef.current = session.id;
    rememberSession(session.id);
    await refreshSessions();
  }, [refreshSessions]);

  const deleteSession = useCallback(
    async (id: number) => {
      await api.deleteSession(id);
      const remaining = await refreshSessions();
      if (id === activeIdRef.current) {
        if (remaining.length) await selectSession(remaining[0].id);
        else {
          ++threadReqRef.current;
          setThreadLoading(false);
          setActiveId(null);
          setMessages([]);
        }
      }
    },
    [refreshSessions, selectSession],
  );

  /** Ensure a session is active; lazily create one if the user started typing
   *  into a fresh empty state without clicking "New chat". */
  const ensureSession = useCallback(async (): Promise<number | null> => {
    if (activeIdRef.current) return activeIdRef.current;
    const { session } = await api.createSession('chat');
    setActiveId(session.id);
    activeIdRef.current = session.id;
    rememberSession(session.id);
    await refreshSessions();
    return session.id;
  }, [refreshSessions]);

  // Build the tutor context from saved preferences + the active lesson topic so
  // every Gemini call (chat/simplify/solve) replies in the student's language
  // and ties to their interests. `activeTopic`/`activeInterests` are reserved
  // for future lesson-aware chat; today prefs drive language + interests.
  const buildContext = useCallback(
    () => ({
      name: user?.display_name ?? 'there',
      topic: '',
      interests: prefs?.interests?.join(', ') ?? '',
      language: prefs?.language ?? 'English',
    }),
    [user?.display_name, prefs],
  );

  const sendMessage = useCallback(
    async (text: string, isRetry = false) => {
      const sessionId = await ensureSession();
      if (!sessionId) return;
      if (isRetry) {
        // Retry: drop the failed bubble (and its duplicate user turn) so the
        // conversation doesn't accumulate error pairs.
        setMessages((prev) => {
          if (prev.length && prev[prev.length - 1].isError) return prev.slice(0, -1);
          return prev;
        });
      }
      setMessages((prev) => [...prev, { role: Role.USER, text }]);
      setThinking(true);
      setMood('thinking');
      try {
        const { reply } = await api.chat(sessionId, text, buildContext());
        setMessages((prev) => [...prev, { role: Role.MODEL, text: reply }]);
        void refreshSessions();
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'unknown error';
        toast(`Couldn't reach Sasha: ${msg}`, 'error');
        setMessages((prev) => [
          ...prev,
          {
            role: Role.MODEL,
            text: `Sorry — I hit an error: ${msg}.`,
            isError: true,
          },
        ]);
      } finally {
        setThinking(false);
        setMood('idle');
      }
    },
    [ensureSession, refreshSessions, buildContext, setMood, toast],
  );

  const simplify = useCallback(
    async (textToSimplify: string) => {
      const sessionId = await ensureSession();
      if (!sessionId) return;
      setMessages((prev) => [
        ...prev,
        { role: Role.USER, text: `Please simplify this for me: "${textToSimplify}"` },
      ]);
      setThinking(true);
      try {
        const { reply } = await api.simplify(textToSimplify, buildContext().language);
        setMessages((prev) => [...prev, { role: Role.MODEL, text: reply }]);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'unknown error';
        toast(`Couldn't simplify that: ${msg}`, 'error');
        setMessages((prev) => [
          ...prev,
          {
            role: Role.MODEL,
            text: `Sorry, I couldn't simplify that. ${msg}`,
            isError: true,
          },
        ]);
      } finally {
        setThinking(false);
      }
    },
    [ensureSession, buildContext, toast],
  );

  /** LessonModal callback: drop the generated lesson into the chat as a model
   *  message and persist it via the append-message endpoint (no fake user turn,
   *  no extra Gemini call). The session is titled after the lesson topic. */
  const onLesson = useCallback(
    async (formattedText: string, topic?: string) => {
      const sessionId = await ensureSession();
      if (!sessionId) return;
      setMessages((prev) => [...prev, { role: Role.MODEL, text: formattedText }]);
      setMood('celebrate');
      setTimeout(() => setMood('idle'), 1200);
      toast('Your lesson is ready — it’s in the chat.', 'success');
      // The backend awarded lesson XP when it saved — sync the profile so
      // the pill/missions update immediately.
      void refreshGamification();
      // Persist as a model-only turn + title the session from the topic, then
      // refresh — chained so the sidebar picks up the new title, not the
      // pre-append placeholder.
      void api
        .appendMessage(sessionId, {
          role: 'model',
          text: formattedText,
          title: topic ? `Lesson: ${topic}` : 'Lesson',
        })
        .then(() => refreshSessions())
        .catch(() => {});
      // LessonModal just saved new prefs server-side; refetch so subsequent
      // chats use the updated language/interests.
      api
        .getPreferences()
        .then(({ preferences }) => preferences && setPrefs(preferences))
        .catch(() => {});
    },
    [ensureSession, refreshSessions, setMood, toast, refreshGamification],
  );

  /** Open the visual explainer, optionally pre-filled from an AI message. */
  const openVisual = useCallback((prefill?: { topic?: string; context?: string }) => {
    setVisualPrefill(prefill ?? {});
    setVisualOpen(true);
  }, []);

  /** VisualModal: append the generated image into the active chat session as
   *  a model turn (persisted via the append endpoint, shown immediately). */
  const onVisualSaved = useCallback((markdown: string) => {
    const sessionId = activeIdRef.current;
    if (!sessionId) return;
    setMessages((prev) => [...prev, { role: Role.MODEL, text: markdown }]);
    void api.appendMessage(sessionId, { role: 'model', text: markdown }).catch(() => {});
  }, []);

  // Stable identities for the Sidebar — with inline arrows every parent
  // render (voice state ticks, thinking state) re-rendered the whole rail.
  // Memoised + passed to the memoised Sidebar, the rail now only re-renders
  // when sessions/active state actually change.
  const handleNewChat = useCallback(() => {
    void newChat();
  }, [newChat]);
  const handleSelect = useCallback(
    (id: number) => {
      void selectSession(id);
    },
    [selectSession],
  );
  const handleDelete = useCallback(
    (id: number) => {
      void deleteSession(id);
    },
    [deleteSession],
  );
  // Drawer variants also close the drawer after the action.
  const handleDrawerNew = useCallback(() => {
    void newChat();
    setDrawerOpen(false);
  }, [newChat]);
  const handleDrawerSelect = useCallback(
    (id: number) => {
      void selectSession(id);
      setDrawerOpen(false);
    },
    [selectSession],
  );

  // Desktop nav collapse — frees the whole width for the learning canvas.
  const [navCollapsed, setNavCollapsed] = useState(false);

  // True while the Lesson modal's generate request is in flight — drives the
  // chat's lesson step roadmap (ThoughtLine).
  const [lessonGenerating, setLessonGenerating] = useState(false);

  // Math-games launcher (H5P-style interactive activities). `pendingGame`
  // deep-links a specific game from the dashboard's recommendations.
  const [gamesOpen, setGamesOpen] = useState(false);
  const [pendingGame, setPendingGame] = useState<string | null>(null);
  const [dashOpen, setDashOpen] = useState(false);

  const openGame = useCallback((gameId: string) => {
    setPendingGame(gameId);
    setDashOpen(false);
    setGamesOpen(true);
  }, []);

  // The dock must exist exactly ONCE (SashaStage measures #sasha-dock), so the
  // wide right stage and the narrow strip below the canvas swap via JS, not CSS.
  const [isWide, setIsWide] = useState(
    () =>
      typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const onChange = (e: MediaQueryListEvent) => setIsWide(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const firstName = (user?.display_name ?? 'there').split(' ')[0];

  return (
    <main className="lws-workspace" data-nav={navCollapsed ? 'collapsed' : 'open'}>
      {/* ===== LEFT: conversations nav — integrated, borderless ===== */}
      <nav className="lws-nav" aria-label="Conversations">
        <div className="lws-nav-inner lws-scroll">
          <Sidebar
            sessions={sessions}
            activeId={activeId}
            loading={sessionsLoading}
            onNew={handleNewChat}
            onSelect={handleSelect}
            onDelete={handleDelete}
          />
        </div>
      </nav>

      {/* ===== CENTER: the open learning canvas ===== */}
      <section className="lws-canvascol">
        <ChatPanel
          messages={messages}
          isThinking={thinking}
          isLoading={threadLoading}
          lessonGenerating={lessonGenerating}
          onSend={sendMessage}
          onRetry={(text) => void sendMessage(text, true)}
          onSimplify={simplify}
          onVisual={openVisual}
          starters={SOLVER_HINTS}
          title={
            activeId
              ? (sessions.find((s) => s.id === activeId)?.title ?? 'New chat')
              : 'New chat'
          }
          placeholder={
            activeId
              ? 'Type your question...'
              : 'Ask Sasha anything — a math problem, a concept, anything.'
          }
          toolbarStart={
            <>
              {/* Desktop: collapse/expand the conversations nav. */}
              <button
                type="button"
                onClick={() => setNavCollapsed((c) => !c)}
                className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg text-[color:var(--lws-muted)] hover:text-[color:var(--lws-ink)] hover:bg-[color:var(--lws-surface-muted)] transition-colors"
                aria-label={navCollapsed ? 'Show conversations' : 'Hide conversations'}
                title={navCollapsed ? 'Show conversations' : 'Hide conversations'}
              >
                <MenuIcon width={17} height={17} />
              </button>
              {/* Mobile: open the sessions drawer + generate a lesson. */}
              <button
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg text-[color:var(--lws-muted)] hover:text-[color:var(--lws-ink)] hover:bg-[color:var(--lws-surface-muted)] transition-colors"
                aria-label="Open conversations"
              >
                <MenuIcon width={17} height={17} />
              </button>
              <button
                onClick={() => setLessonOpen(true)}
                className="lg:hidden lws-btn lws-btn-primary !h-8 !px-3 !text-[12px] !rounded-lg"
              >
                <PlusIcon width={14} height={14} />
                Lesson
              </button>
              <button
                onClick={() => openVisual()}
                className="lws-btn lws-btn-ghost !h-8 !px-3 !text-[12px] !rounded-lg"
                aria-label="Generate a visual explanation"
                title="Generate Visual Explanation"
              >
                <ImageIcon width={15} height={15} />
                <span className="hidden sm:inline">Visual</span>
              </button>
              <button
                onClick={() => setGamesOpen(true)}
                className="lws-btn lws-btn-ghost !h-8 !px-3 !text-[12px] !rounded-lg"
                aria-label="Open math games"
                title="Math games"
              >
                <GraduationCapIcon width={15} height={15} />
                <span className="hidden sm:inline">Games</span>
              </button>
              <ProgressPill onClick={() => setDashOpen(true)} />
            </>
          }
        />
      </section>

      {/* ===== RIGHT: Sasha's open character stage (xl) ===== */}
      {isWide && (
        <section className="lws-stage" aria-label="Sasha, your AI tutor">
          <div className="lws-stage-glow" aria-hidden />
          <div className="lws-stage-inner">
            <div className="lws-stage-bubble">
              Hi {firstName}! What shall we learn today?
            </div>
            {/* The 3D character projects into #sasha-dock here. */}
            <div ref={dockRef} id={SASHA_DOCK_ID} className="lws-dock" />
            <span className="lws-chip lws-chip-success mt-2">
              <span
                className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"
                aria-hidden
              />
              Sasha is active
            </span>
            <h2 className="lws-stage-name">Sasha</h2>
            <p className="lws-stage-sub">Your Interactive AI Math Tutor</p>
          </div>
        </section>
      )}

      {/* Compact Sasha strip below the canvas on tablet/mobile (no xl stage). */}
      {!isWide && (
        <section
          className="lws-stage-strip lws-card m-3 p-3 flex-row items-center gap-3"
          aria-label="Sasha, your AI tutor"
        >
          <div className="lws-bubble flex-1 p-3">
            <p className="text-[13px] font-semibold text-[color:var(--lws-ink)] leading-snug">
              Hi {firstName}! What shall we learn today?
            </p>
          </div>
          <div className="relative shrink-0">
            <div ref={dockRef} id={SASHA_DOCK_ID} className="lws-dock !w-[104px]" />
            <span className="lws-chip lws-chip-success lws-chip-tiny absolute -bottom-1 left-1/2 -translate-x-1/2">
              <span
                className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"
                aria-hidden
              />
              Active
            </span>
          </div>
        </section>
      )}

      {/* Mobile sessions drawer — Escape closes it, like any dialog. */}
      {drawerOpen && (
        <DrawerOverlay onClose={() => setDrawerOpen(false)}>
          <aside
            className="lws-drawer"
            onClick={(e) => e.stopPropagation()}
            aria-label="Conversations"
          >
            <div className="lws-drawer-header">
              <span className="font-bold text-[color:var(--lws-rail-heading)]">
                Conversations
              </span>
              <button
                onClick={() => setDrawerOpen(false)}
                className="w-9 h-9 flex items-center justify-center rounded-lg text-[color:var(--lws-rail-muted)] hover:text-[color:var(--lws-rail-heading)] hover:bg-[color:var(--lws-rail-tile)] transition-colors"
                aria-label="Close conversations"
              >
                <XIcon width={18} height={18} />
              </button>
            </div>
            <Sidebar
              sessions={sessions}
              activeId={activeId}
              loading={sessionsLoading}
              onNew={handleDrawerNew}
              onSelect={handleDrawerSelect}
              onDelete={handleDelete}
            />
          </aside>
        </DrawerOverlay>
      )}

      <GamesModal
        isOpen={gamesOpen}
        initialGame={pendingGame}
        onClose={() => {
          setGamesOpen(false);
          setPendingGame(null);
        }}
      />

      <ProgressDashboard
        isOpen={dashOpen}
        onClose={() => setDashOpen(false)}
        onOpenGame={openGame}
      />

      <LessonModal
        isOpen={lessonOpen}
        onClose={() => setLessonOpen(false)}
        onLesson={(text, topic) => void onLesson(text, topic)}
        onBusyChange={setLessonGenerating}
        onFailed={() => setLessonOpen(true)}
      />

      <VisualModal
        isOpen={visualOpen}
        onClose={() => setVisualOpen(false)}
        prefillTopic={visualPrefill.topic}
        prefillContext={visualPrefill.context}
        onSaveToChat={onVisualSaved}
      />
    </main>
  );
}

/** Drawer overlay: click-away close + a window-level Escape listener (the
 *  overlay itself never has focus, so React onKeyDown can't catch it). */
function DrawerOverlay({
  onClose,
  children,
}: {
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="lws-drawer-overlay" onClick={onClose} role="presentation">
      {children}
    </div>
  );
}
