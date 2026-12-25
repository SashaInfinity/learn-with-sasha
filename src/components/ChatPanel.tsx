/**
 * ChatPanel — the central workspace canvas.
 *
 * OPEN LAYOUT (redesign): no card. A compact toolbar (title + status + voice
 * controls) with a thin divider, an open scrollable conversation column
 * (assistant replies as readable text with a small avatar, the student as a
 * pale-orange right-aligned bubble), and a rounded composer pinned to the
 * bottom — Enter sends, Shift+Enter inserts a newline.
 *
 * Session lifecycle lives in the parent (ChatHome); this is a controlled view.
 * Surfaces consume the shared --lws-* tokens via .lws-chat-surface /
 * .lws-bubble-user / .lws-bubble-sasha so the dashboard stays visually in sync
 * with the landing page.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Role, type Message } from '../types';
import { useVoice } from '../context/VoiceContext';
import { splitQuiz } from '../lib/quiz';
import { stripDiagrams } from '../lib/diagram';
import type { QuizQuestion } from '../types';
import {
  SendIcon,
  SparklesIcon,
  GraduationCapIcon,
  MagicWandIcon,
  SpeakerIcon,
  RetryIcon,
  ImageIcon,
} from './IconComponents';
import VoiceControlPanel from './VoiceControlPanel';
import ThoughtLine from './ThoughtLine';
import { Markdown } from '../lib/markdown';
import Modal from './Modal';
import QuizPopup from './QuizPopup';

const SashaAvatar = () => (
  <span
    className="w-8 h-8 rounded-full bg-primary-soft border border-primary-softline text-primary-strong flex items-center justify-center shrink-0 mt-0.5"
    aria-hidden
  >
    <SparklesIcon width={15} height={15} />
  </span>
);

/** Context-aware step roadmaps — honest stage hints, no fake completion. */
const STEP_SETS = {
  chat: [
    'Understanding your question',
    'Finding relevant information',
    'Preparing a clear explanation',
    'Finalizing your answer',
  ],
  lesson: [
    'Understanding your topic',
    'Organizing the key concepts',
    'Creating easy explanations',
    'Preparing visual examples',
    'Finalizing your lesson',
  ],
  image: [
    'Understanding the concept',
    'Preparing the visual design',
    'Generating the illustration',
    'Adding the image to your lesson',
  ],
} as const;

export type ThinkingKind = keyof typeof STEP_SETS;

/**
 * ThinkingIndicator — the AI status line while a request is in flight.
 * The reference ThoughtLine breathes/shimmers against the REAL working
 * state; without backend progress events we append roadmap steps slowly as
 * an honest "still working" hint (the last step is current, earlier ones
 * tick) and the whole line settles + collapses the moment work completes.
 */
function ThinkingIndicator({
  kind = 'chat',
  active,
}: {
  kind?: ThinkingKind;
  active: boolean;
}) {
  const steps = STEP_SETS[kind];
  const [hint, setHint] = useState(1);
  useEffect(() => {
    if (!active) return;
    setHint(1);
    const id = window.setInterval(() => {
      setHint((h) => Math.min(h + 1, steps.length));
    }, 4500);
    return () => window.clearInterval(id);
  }, [active, steps.length]);
  const visible = steps.slice(0, hint);
  return (
    <div className="lws-thinking">
      <SashaAvatar />
      <ThoughtLine
        working={active}
        label={hint < steps.length ? steps[hint - 1] : steps[steps.length - 1]}
        doneLabel="Lesson ready"
        steps={[...visible]}
        glyph="sparkle"
        fontSize={13.5}
        breathPeriod={1.8}
        breathDepth={0.3}
        shimmer
        settleDuration={350}
        collapsible
        collapseOnSettle
        showTimer={false}
      />
    </div>
  );
}

interface ChatMessageProps {
  message: Message;
  onSimplify: (text: string) => void;
  onSpeak: (text: string) => void;
  /** Present on delivery-failure messages — resends the paired user turn. */
  onRetry?: () => void;
  /** Opens the quiz popup for a lesson message (host owns the popup). */
  onTakeQuiz?: (questions: QuizQuestion[], title: string) => void;
  /** Marks that the student has scrolled this lesson message to the end. */
  onLessonEndVisible?: () => void;
  /** Whether the student finished reading this lesson (gates Take Quiz). */
  lessonCompleted?: boolean;
  /** Opens the visual explainer pre-filled with this message's content. */
  onVisual?: (prefill: { topic: string; context: string }) => void;
}

const ChatMessage = ({
  message,
  onSimplify,
  onSpeak,
  onRetry,
  onTakeQuiz,
  onLessonEndVisible,
  lessonCompleted,
  onVisual,
}: ChatMessageProps) => {
  const isUser = message.role === Role.USER;
  if (isUser) {
    return (
      <div className="lws-message-in lws-msg-user">
        <div className="lws-msg-user-bubble">{message.text}</div>
      </div>
    );
  }
  // Delivery failure — quiet inline danger with a Retry action.
  if (message.isError) {
    return (
      <div className="lws-message-in lws-msg-error">
        <SashaAvatar />
        <div className="lws-msg-error-body">
          <p className="font-semibold">{message.text}</p>
          {onRetry && (
            <button onClick={onRetry} className="lws-msg-action mt-1">
              <RetryIcon width={13} height={13} /> Retry
            </button>
          )}
        </div>
      </div>
    );
  }
  // Assistant reply — conversational text, not a card. Lessons carry their
  // quiz as a ```quiz fence; the content renders in the chat and the quiz
  // opens in a popup via the Take Quiz button once the lesson is read.
  const { body, quiz } = splitQuiz(message.text);
  // Diagram specs are visuals — strip them from spoken/simplified text.
  const spokenBody = stripDiagrams(body);
  return (
    <div className="lws-message-in lws-msg-ai">
      <SashaAvatar />
      <div className="lws-msg-ai-body">
        <p className="lws-msg-ai-name">
          Sasha
          <span className="lws-chip lws-chip-success lws-chip-tiny">
            <span
              className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"
              aria-hidden
            />
            AI Tutor
          </span>
        </p>
        <div className="lws-markdown">
          <Markdown content={body} />
        </div>
        {message.finalAnswer && (
          <div className="bg-primary-soft border-l-[3px] border-primary p-3 rounded-r-lg text-center font-extrabold text-primary-strong text-sm mt-2">
            {message.finalAnswer}
          </div>
        )}
        {quiz && (
          <LessonEnd
            quiz={quiz}
            completed={!!lessonCompleted}
            onEndVisible={onLessonEndVisible}
            onTakeQuiz={onTakeQuiz}
          />
        )}
        {/* Action row — quiet, below a thin divider. */}
        <div className="lws-msg-actions">
          <button onClick={() => onSpeak(spokenBody)} className="lws-msg-action">
            <SpeakerIcon width={13} height={13} /> Speak
          </button>
          <button onClick={() => onSimplify(spokenBody)} className="lws-msg-action">
            <MagicWandIcon width={13} height={13} /> Simplify
          </button>
          {onVisual && (
            <button
              onClick={() =>
                onVisual({
                  // "Lesson — topic" header names the topic when present;
                  // otherwise the opening line carries it.
                  topic: extractTopic(body),
                  context: body,
                })
              }
              className="lws-msg-action"
            >
              <ImageIcon width={13} height={13} /> Visual
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * LessonEnd — sits directly below a lesson message's content. A sentinel at
 * the end of the content reports visibility: once the student has scrolled
 * far enough to see it (i.e. finished reading), the Take Quiz button
 * appears and opens the quiz popup. Before that, a quiet hint shows how
 * much of the lesson remains to read.
 */
function LessonEnd({
  quiz,
  completed,
  onEndVisible,
  onTakeQuiz,
}: {
  quiz: QuizQuestion[];
  completed: boolean;
  onEndVisible?: () => void;
  onTakeQuiz?: (questions: QuizQuestion[], title: string) => void;
}) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (completed || !onEndVisible) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      onEndVisible(); // no observer support — don't block the student
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          onEndVisible();
          io.disconnect();
        }
      },
      // The lesson scroll container is the viewport-level .lws-convo.
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [completed, onEndVisible]);

  return (
    <div ref={sentinelRef} className="lws-lesson-end">
      {completed ? (
        <>
          <button
            type="button"
            className="lws-btn lws-btn-primary lws-btn-sm"
            onClick={() => onTakeQuiz?.(quiz, 'Lesson quiz')}
          >
            <GraduationCapIcon width={15} height={15} />
            Take Quiz
          </button>
          <span className="text-xs text-[color:var(--lws-muted)]">
            {quiz.length} questions — check what you retained.
          </span>
        </>
      ) : (
        <span className="text-xs text-[color:var(--lws-muted)]">
          Keep reading — a short quiz unlocks below the lesson.
        </span>
      )}
    </div>
  );
}

/** Best-effort topic of a lesson/answer: the "Lesson — topic" header when
 *  present, else the first meaningful line, trimmed to a topic-length. */
function extractTopic(body: string): string {
  const header = body.match(/\*\*Lesson\s*[-—:]\s*(.+?)\*\*/);
  if (header?.[1]) return header[1].trim().slice(0, 120);
  const firstLine = body
    .split('\n')
    .map((l) => l.replace(/[#*`_]/g, '').trim())
    .find((l) => l.length > 2);
  return (firstLine ?? 'the current topic').replace(/[.:]$/, '').slice(0, 120);
}

/** Shimmer placeholders shown while a session's thread is being fetched —
 *  mirror the real message shapes (avatar circle, 18px user bubble). */
const ThreadSkeleton = () => (
  <div className="space-y-5" aria-hidden>
    <div className="flex items-start gap-3">
      <span className="lws-skeleton w-8 h-8 rounded-full" />
      <div className="flex-1 space-y-2">
        <span className="lws-skeleton block h-3 rounded w-2/3" />
        <span className="lws-skeleton block h-3 rounded w-1/2" />
      </div>
    </div>
    <div className="flex justify-end">
      <span className="lws-skeleton h-10 rounded-[18px] w-1/3" />
    </div>
    <div className="flex items-start gap-3">
      <span className="lws-skeleton w-8 h-8 rounded-full" />
      <span className="lws-skeleton h-3 rounded w-2/5" />
    </div>
  </div>
);

interface ChatPanelProps {
  messages: Message[];
  isThinking: boolean;
  /** True while the active session's history is loading (shows a skeleton). */
  isLoading?: boolean;
  onSend: (text: string) => void;
  /** Retry a failed send (resends the paired user turn). */
  onRetry?: (text: string) => void;
  onSimplify: (text: string) => void;
  /** Opens the visual explainer pre-filled from an AI message's content. */
  onVisual?: (prefill: { topic: string; context: string }) => void;
  starters?: string[];
  title?: string;
  placeholder?: string;
  /** Extra controls at the left of the toolbar (nav toggle, mobile actions). */
  toolbarStart?: ReactNode;
  /** True while the Lesson modal's generate request is in flight — the chat
   *  shows the lesson step roadmap until the lesson lands. */
  lessonGenerating?: boolean;
}

const DEFAULT_STARTERS = [
  'Can you give another example?',
  'Why does that work?',
  'Where is this used?',
];

export default function ChatPanel({
  messages,
  isThinking,
  isLoading = false,
  onSend,
  onRetry,
  onSimplify,
  onVisual,
  starters = DEFAULT_STARTERS,
  title = 'New chat',
  placeholder = 'Type your question...',
  toolbarStart,
  lessonGenerating = false,
}: ChatPanelProps) {
  const { speak, muted, setMood } = useVoice();
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const lastSpokenIdx = useRef(-1);

  // Quiz popup state (Take Quiz under a lesson message) + which lesson
  // messages the student has read to the end (gates the button).
  const [quizPopup, setQuizPopup] = useState<{
    questions: QuizQuestion[];
    title: string;
  } | null>(null);
  const [completedLessons, setCompletedLessons] = useState<Set<number>>(new Set());

  const markLessonRead = useCallback((index: number) => {
    setCompletedLessons((prev) => {
      if (prev.has(index)) return prev;
      const next = new Set(prev);
      next.add(index);
      return next;
    });
  }, []);

  const openQuiz = useCallback((questions: QuizQuestion[], title: string) => {
    setQuizPopup({ questions, title });
  }, []);
  const closeQuiz = useCallback(() => setQuizPopup(null), []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking, isLoading]);

  useEffect(() => {
    if (muted || messages.length === 0) return;
    const last = messages[messages.length - 1];
    const lastIdx = messages.length - 1;
    // Speak the lesson BODY only — a quiz fence would read out raw JSON.
    const body =
      last.role === Role.MODEL ? stripDiagrams(splitQuiz(last.text).body) : last.text;
    if (
      last.role === Role.MODEL &&
      !last.isError &&
      lastIdx !== lastSpokenIdx.current &&
      body.length > 0 &&
      body.length <= 600
    ) {
      lastSpokenIdx.current = lastIdx;
      speak(body);
    }
  }, [messages, muted, speak]);

  const submit = () => {
    const text = input.trim();
    if (!text || isThinking || isLoading) return;
    onSend(text);
    setInput('');
  };

  // Enter sends; Shift+Enter inserts a newline (native textarea behaviour —
  // only intercept the plain Enter key).
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  // Reading progress: how far the student has scrolled the conversation —
  // the lesson progress indicator (only shown when a lesson is present).
  const convoRef = useRef<HTMLDivElement | null>(null);
  const [readProgress, setReadProgress] = useState(0);
  const hasLesson = messages.some(
    (m) => m.role === Role.MODEL && !m.isError && splitQuiz(m.text).quiz !== null,
  );
  useEffect(() => {
    const el = convoRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const scrollable = el.scrollHeight - el.clientHeight;
        setReadProgress(
          scrollable > 8 ? Math.min(100, (el.scrollTop / scrollable) * 100) : 100,
        );
      });
    };
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [messages, isLoading, isThinking]);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Toolbar — compact, thin divider, no container. */}
      <div className="lws-toolbar">
        <div className="flex items-center gap-2 min-w-0">
          {toolbarStart}
          <span className="lws-toolbar-title">
            <span className="lws-toolbar-status" aria-hidden />
            <span className="truncate">{title}</span>
          </span>
        </div>
      </div>

      {/* Lesson reading progress — a hairline bar under the toolbar. */}
      {hasLesson && (
        <div
          className="lws-readprogress"
          role="progressbar"
          aria-label="Lesson reading progress"
          aria-valuenow={Math.round(readProgress)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${readProgress}%` }} />
        </div>
      )}

      {/* Conversation — open centred column. */}
      <div
        ref={convoRef}
        className="lws-scroll lws-convo"
        role="log"
        aria-live="polite"
        aria-label="Conversation with Sasha"
      >
        <div className="lws-convo-inner">
          {isLoading && messages.length === 0 && <ThreadSkeleton />}

          {messages.length === 0 && !isThinking && !isLoading && (
            <div className="lws-empty py-10">
              <span className="lws-empty-icon" aria-hidden>
                <SparklesIcon width={20} height={20} />
              </span>
              <p className="lws-empty-title">Stuck on something?</p>
              <p className="lws-empty-hint">
                Ask Sasha anything — or start from one of these.
              </p>
              <div className="flex flex-wrap justify-center gap-2 mt-3">
                {starters.map((starter) => (
                  <button
                    key={starter}
                    onClick={() => onSend(starter)}
                    className="lws-starter"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, index) => (
            <ChatMessage
              key={`${index}-${msg.role}-${msg.text.slice(0, 12)}`}
              message={msg}
              onSimplify={onSimplify}
              onSpeak={speak}
              onRetry={
                msg.isError && onRetry && messages[index - 1]?.role === Role.USER
                  ? () => onRetry(messages[index - 1].text)
                  : undefined
              }
              onTakeQuiz={openQuiz}
              onVisual={onVisual}
              lessonCompleted={completedLessons.has(index)}
              onLessonEndVisible={() => markLessonRead(index)}
            />
          ))}
          {(isThinking || lessonGenerating) && (
            <ThinkingIndicator
              kind={lessonGenerating && !isThinking ? 'lesson' : 'chat'}
              active
            />
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Take Quiz popup — the SAME quiz flow as the Learning Page. */}
      <Modal
        isOpen={quizPopup !== null}
        onClose={closeQuiz}
        title={quizPopup ? `Quiz — ${title}` : undefined}
      >
        {quizPopup && (
          <QuizPopup
            title={quizPopup.title}
            questions={quizPopup.questions}
            onBack={closeQuiz}
            backLabel="← Back to Learning Page"
          />
        )}
      </Modal>

      {/* Composer — rounded field, pinned to the bottom of the canvas. */}
      <div className="lws-composer">
        <div className="lws-composer-inner">
          <textarea
            className="lws-composer-input"
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onFocus={() => setMood('attentive')}
            onBlur={() => setMood('idle')}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            disabled={isThinking}
            aria-label="Message Sasha"
          />
          <button
            onClick={submit}
            disabled={isThinking || !input.trim()}
            aria-label="Send question"
            className="lws-composer-send"
          >
            <SendIcon width={16} height={16} />
          </button>
        </div>
        <p className="lws-composer-hint">Enter to send · Shift + Enter for a new line</p>
      </div>
    </div>
  );
}
