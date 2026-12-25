/**
 * LessonModal — the "Generate a structured lesson" action.
 *
 * Replaces the old 3-step wizard. Captures topic + interests + language
 * (preferences pre-filled), calls /api/lesson, and hands the result back as a
 * richly-formatted message the parent drops into the chat thread.
 *
 * On success it also persists the student's interests/language so the next
 * visit pre-fills them.
 */
import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import Spinner from './Spinner';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useVoice } from '../context/VoiceContext';
import { useToast } from '../context/ToastContext';
import type { LessonContent, Preferences, QuizQuestion } from '../types';
import { quizFence } from '../lib/quiz';
import InterestPicker from './InterestPicker';
import { BookOpenIcon } from './IconComponents';

interface LessonModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Called with the markdown lesson + the topic (used as the chat title). */
  onLesson: (formattedText: string, title?: string) => void;
  /** Fires whenever the generate request starts/finishes — lets the chat
   *  show the lesson step roadmap while the modal works. */
  onBusyChange?: (busy: boolean) => void;
  /** Fired when generation fails AFTER the modal has closed (the modal
   *  closes on submit so the student watches the chat animation). The host
   *  reopens the modal so the error + retry are visible. */
  onFailed?: () => void;
}

/** localStorage key for the student's last chosen learning level. */
const LEVEL_KEY = 'lws:lessonLevel';
type Level = 'beginner' | 'intermediate' | 'advanced';
const LEVELS: { value: Level; label: string }[] = [
  { value: 'beginner', label: 'Beginner — start from zero' },
  { value: 'intermediate', label: 'Intermediate — comfortable basics' },
  { value: 'advanced', label: 'Advanced — strong foundations' },
];

/** Uniform bullet list from a (possibly messy) model-generated list. */
function bulletize(block: string): string {
  return block
    .split('\n')
    .map((l) =>
      l
        .replace(/^[\s•*-]+/, '')
        .replace(/^\d+[.)]\s*/, '')
        .trim(),
    )
    .filter(Boolean)
    .map((l) => `- ${l}`)
    .join('\n');
}

/**
 * Assemble the generated lesson into one readable markdown message, in the
 * bite-sized section order: title → Quick Introduction → Core Concepts
 * (sub-headings, formulas, diagrams) → Easy Example (steps + highlighted
 * Answer) → Quick Recap → Key Points, then the interactive quiz as a
 * ```quiz fence (the chat splits it out and gates it behind Take Quiz).
 * Older stored lessons without an example still render their sections.
 */
export function formatLesson(
  { lesson, quiz }: { lesson: LessonContent; quiz: QuizQuestion[] },
  topic: string,
): string {
  const parts: string[] = [`**Lesson — ${topic}**`];
  if (lesson.overview.trim())
    parts.push(`**Quick Introduction**\n${lesson.overview.trim()}`);
  // Core Concepts carry their own "### " sub-headings, $$ formulas and
  // diagrams — render as-is.
  if (lesson.explanation.trim()) parts.push(lesson.explanation.trim());
  // AI-generated visual example — rendered as a figure directly below the
  // concept it explains (```illustration fence → <figure> in the renderer).
  if (lesson.illustration?.url) {
    parts.push(`\`\`\`illustration\n${JSON.stringify(lesson.illustration)}\n\`\`\``);
  }
  if (lesson.example?.trim()) parts.push(`**Easy Example**\n${lesson.example.trim()}`);
  // Legacy field from older lesson formats.
  if (!lesson.example?.trim() && lesson.visualIdea.trim())
    parts.push(`**Picture This**\n${lesson.visualIdea.trim()}`);
  if (lesson.summary?.trim())
    parts.push(`**Quick Recap — what to remember**\n${bulletize(lesson.summary)}`);
  if (lesson.keyPoints.length)
    parts.push(
      `**Key Points & Common Mistakes**\n${lesson.keyPoints.map((p) => `- ${p}`).join('\n')}`,
    );
  if (quiz.length) parts.push(quizFence(quiz.slice(0, 3)));
  return parts.join('\n\n');
}

function recallLevel(): Level {
  try {
    const v = localStorage.getItem(LEVEL_KEY) as Level | null;
    if (v === 'beginner' || v === 'intermediate' || v === 'advanced') return v;
  } catch {
    /* storage unavailable */
  }
  return 'intermediate';
}

export default function LessonModal({
  isOpen,
  onClose,
  onLesson,
  onBusyChange,
  onFailed,
}: LessonModalProps) {
  const { user } = useAuth();
  const { setMood } = useVoice();
  const { toast } = useToast();
  const [topic, setTopic] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [language, setLanguage] = useState('English');
  const [level, setLevel] = useState<Level>(recallLevel);
  const [busy, setBusy] = useState(false);

  // When generation fails AFTER the modal auto-closed on submit, onFailed
  // reopens it — and that reopen must keep the error the catch just set,
  // unlike a fresh open which clears it.
  const reopenWithError = useRef(false);
  const [error, setError] = useState<string | null>(null);

  // Pre-fill interests/language from saved preferences when the modal opens.
  useEffect(() => {
    if (!isOpen) return;
    if (reopenWithError.current) {
      reopenWithError.current = false;
    } else {
      setError(null);
    }
    setLevel(recallLevel());
    api
      .getPreferences()
      .then(({ preferences }: { preferences: Preferences | null }) => {
        if (!preferences) return;
        setInterests((prev) =>
          prev.length
            ? prev
            : Array.isArray(preferences.interests)
              ? preferences.interests
              : [],
        );
        if (preferences.language) setLanguage(preferences.language);
      })
      .catch(() => {
        /* not logged in or no prefs yet */
      });
  }, [isOpen]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || busy) return;
    setBusy(true);
    onBusyChange?.(true);
    setError(null);
    // Return to the chat immediately — the request continues and the chat's
    // ThoughtLine shows the lesson roadmap until the content arrives.
    onClose();
    // Sasha thinks hard while the lesson is being generated (long operation).
    setMood('thinking');
    try {
      const name = user?.display_name ?? 'there';
      const result = await api.generateLesson({
        name,
        interests: interests.join(', '),
        topic: topic.trim(),
        language,
        hasUploadedNote: false,
        level,
      });
      try {
        localStorage.setItem(LEVEL_KEY, level);
      } catch {
        /* non-fatal */
      }
      // Persist preferences for next time.
      void api.savePreferences({ interests, language });
      onLesson(formatLesson(result, topic.trim()), topic.trim());
      setTopic('');
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to generate lesson';
      setError(msg);
      toast(`Couldn't generate the lesson: ${msg}`, 'error');
      reopenWithError.current = true;
      onFailed?.(); // reopen — the modal auto-closed on submit
      setMood('idle'); // reset thinking mood on failure
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Generate a lesson">
      <form onSubmit={submit} className="space-y-5">
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-primary-soft border border-primary-softline">
          <span
            className="flex items-center justify-center w-10 h-10 rounded-xl bg-white text-primary-strong border border-primary-softline shrink-0"
            aria-hidden
          >
            <BookOpenIcon width={19} height={19} />
          </span>
          <p className="text-[13px] leading-relaxed text-[color:var(--lws-ink-700)]">
            Pick a topic and Sasha will craft a personalized lesson tied to your
            interests.
          </p>
        </div>

        <div>
          <label htmlFor="lesson-topic" className="lws-label">
            What would you like to learn?
          </label>
          <input
            id="lesson-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. Algebra, Probability, Calculus"
            required
            autoFocus
            className="lws-input"
          />
        </div>

        <div>
          <label htmlFor="lesson-level" className="lws-label">
            Learning level
          </label>
          <select
            id="lesson-level"
            value={level}
            onChange={(e) => setLevel(e.target.value as Level)}
            className="lws-select"
          >
            {LEVELS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-[color:var(--lws-muted)] mt-1.5 px-0.5">
            Sasha adapts how deep the explanation goes.
          </p>
        </div>

        <div>
          <label htmlFor="lesson-interests" className="lws-label">
            Your interests
          </label>
          <InterestPicker
            id="lesson-interests"
            interests={interests}
            onChange={setInterests}
            disabled={busy}
          />
        </div>

        <div>
          <label htmlFor="lesson-language" className="lws-label">
            Language
          </label>
          <select
            id="lesson-language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="lws-select"
          >
            <option>English</option>
            <option>Tamil</option>
          </select>
        </div>

        {error && (
          <p role="alert" className="lws-alert">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="lws-btn lws-btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !topic.trim()}
            className="lws-btn lws-btn-primary"
          >
            {busy && <Spinner size="sm" />}
            {busy ? 'Generating…' : 'Generate'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
