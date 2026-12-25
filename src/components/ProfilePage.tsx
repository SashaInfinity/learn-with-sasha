/**
 * ProfilePage — the student's own corner of the app.
 *
 *   1. Identity card — avatar initials, name, username, email, student badge.
 *   2. Learning summary — lessons total, this week, and the latest topic.
 *   3. Learning History — every generated lesson with its TOPIC, DATE and
 *      TIME (the record of what was learned and when). Rows open a review
 *      modal with the full lesson + interactive quiz.
 *   4. Preferences — language + interests, same fields the lesson generator
 *      pre-fills from.
 *
 * The 3D Sasha dock is registered here too, so the companion stays with the
 * student across the chat <-> profile navigation.
 */
import { useEffect, useRef, useState } from 'react';
import type { QuizQuestion, SavedLesson } from '../types';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDate, formatTime, withinLastWeek } from '../lib/datetime';
import { splitQuiz } from '../lib/quiz';
import { Markdown } from '../lib/markdown';
import Modal from './Modal';
import QuizPopup from './QuizPopup';
import InterestPicker from './InterestPicker';
import Spinner from './Spinner';
import { formatLesson } from './LessonModal';
import { useSashaAnchor } from '../hooks/useSashaAnchor';
import { SASHA_DOCK_ID } from './learnWithSasha/constants';
import {
  BookOpenIcon,
  CheckIcon,
  GraduationCapIcon,
  LightbulbIcon,
  SparklesIcon,
} from './IconComponents';

/** Build initials (e.g. "Sharveshwar R" -> "SR") for the avatar circle. */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  progress,
  delay = 0,
}: {
  icon: typeof BookOpenIcon;
  label: string;
  value: string;
  hint?: string;
  /** Optional 0–1 progress bar rendered under the value. */
  progress?: number;
  delay?: number;
}) {
  return (
    <div
      className="lws-card lws-stat lws-rise p-4 min-w-0"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center gap-2">
        <span className="lws-stat-icon" aria-hidden>
          <Icon width={14} height={14} />
        </span>
        <p className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--lws-muted)]">
          {label}
        </p>
      </div>
      <p
        className="text-xl font-extrabold text-[color:var(--lws-ink)] mt-1.5 truncate"
        title={value}
      >
        {value}
      </p>
      {typeof progress === 'number' && (
        <div
          className="lws-progress mt-2"
          role="progressbar"
          aria-label={`${label} share of all lessons`}
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span
            className="lws-progress-fill"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      )}
      {hint && (
        <p className="text-xs text-[color:var(--lws-muted)] mt-1.5 truncate">{hint}</p>
      )}
    </div>
  );
}

/** The lesson view inside the review modal: the lesson record, then the
 *  Take Quiz action below it — available for EVERY completed lesson. Lessons
 *  stored without a quiz (they predate the feature) get one generated on
 *  demand from the lesson content when the student clicks. */
function LessonReview({
  lesson,
  quiz,
  preparing,
  onTakeQuiz,
}: {
  lesson: SavedLesson;
  quiz: QuizQuestion[];
  preparing: boolean;
  onTakeQuiz: () => void;
}) {
  const markdown = formatLesson(
    { lesson: lesson.content, quiz: lesson.quiz },
    lesson.topic,
  );
  const { body } = splitQuiz(markdown);
  const count = quiz.length;
  return (
    <div className="space-y-4">
      <p className="text-xs font-semibold text-[color:var(--lws-muted)]">
        Learned on {formatDate(lesson.createdAt)} at {formatTime(lesson.createdAt)}
      </p>
      <div className="lws-markdown text-sm">
        <Markdown content={body} />
      </div>
      <div className="pt-4 mt-2 border-t border-[color:var(--lws-line)] flex flex-col sm:flex-row sm:items-center gap-3">
        <button
          type="button"
          className="lws-btn lws-btn-primary"
          onClick={onTakeQuiz}
          disabled={preparing}
        >
          {preparing ? (
            <Spinner size="sm" />
          ) : (
            <GraduationCapIcon width={16} height={16} />
          )}
          {preparing ? 'Preparing your quiz…' : 'Take Quiz'}
        </button>
        <p className="text-xs text-[color:var(--lws-muted)]">
          {count > 0
            ? `${count} questions — check what you retained from this lesson.`
            : 'A short quiz is written for you from this lesson — takes under a minute.'}
        </p>
      </div>
    </div>
  );
}

/** The quiz popup is shared with the chat (Take Quiz under a lesson) —
 *  attempts are recorded and the Back button returns here. */
interface ProfilePageProps {
  /** Return to the chat dashboard. */
  onBack: () => void;
}

export default function ProfilePage({ onBack }: ProfilePageProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [lessons, setLessons] = useState<SavedLesson[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [review, setReview] = useState<SavedLesson | null>(null);
  // Quiz popup mode inside the review modal (lesson view ↔ quiz view).
  const [quizMode, setQuizMode] = useState(false);
  // On-demand quizzes keyed by lesson id — filled when a lesson stored
  // without a quiz (pre-feature) gets one generated on Take Quiz.
  const [quizzes, setQuizzes] = useState<Record<number, QuizQuestion[]>>({});
  const [preparingQuizId, setPreparingQuizId] = useState<number | null>(null);

  const handleTakeQuiz = async (lesson: SavedLesson) => {
    const existing = quizzes[lesson.id] ?? lesson.quiz;
    if (existing.length > 0) {
      setQuizMode(true);
      return;
    }
    // No stored quiz — generate one from the lesson content (persisted
    // server-side, so this only ever happens once per lesson).
    setPreparingQuizId(lesson.id);
    try {
      const { quiz } = await api.lessonQuiz(lesson.id);
      if (quiz.length === 0) throw new Error('empty quiz');
      setQuizzes((prev) => ({ ...prev, [lesson.id]: quiz }));
      setQuizMode(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'unknown error';
      toast(`Couldn't prepare the quiz: ${msg}`, 'error');
    } finally {
      setPreparingQuizId(null);
    }
  };

  // Preferences (editable card). Interests are free-form — any tags the
  // student picks, changeable at any time.
  const [prefsLoading, setPrefsLoading] = useState(true);
  const [interests, setInterests] = useState<string[]>([]);
  const [language, setLanguage] = useState('English');
  const [saving, setSaving] = useState(false);

  // Sasha's dock — same fitting rules as the chat rail so her scale matches.
  const dockRef = useRef<HTMLDivElement | null>(null);
  useSashaAnchor(dockRef, 'dock', { fillY: 0.85, fillX: 0.9, min: 0.08, max: 1.4 });

  useEffect(() => {
    let cancelled = false;
    api
      .listLessons()
      .then(({ lessons: list }) => {
        if (!cancelled) setLessons(list);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    api
      .getPreferences()
      .then(({ preferences }) => {
        if (cancelled || !preferences) return;
        setInterests(Array.isArray(preferences.interests) ? preferences.interests : []);
        if (preferences.language) setLanguage(preferences.language);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPrefsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const savePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await api.savePreferences({ interests, language });
      toast('Preferences saved.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'unknown error';
      toast(`Couldn't save preferences: ${msg}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const name = user?.display_name || user?.username || user?.email || 'Student';
  const total = lessons?.length ?? 0;
  const thisWeek = lessons?.filter((l) => withinLastWeek(l.createdAt)).length ?? 0;
  const lastLesson = lessons?.[0]; // newest first from the server

  return (
    <main
      className="lws-page flex-1 w-full mx-auto max-w-[1320px] px-4 sm:px-6"
      style={{ paddingTop: 'calc(var(--lws-header-h) + 24px)', paddingBottom: 24 }}
    >
      {/* Page head — back link, page title, and what the page shows. */}
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <button type="button" onClick={onBack} className="lws-backlink">
            ← Back to Chat
          </button>
          <h1 className="text-2xl font-extrabold tracking-tight text-[color:var(--lws-ink)] mt-1.5">
            My Learning
          </h1>
          <p className="text-[13.5px] text-[color:var(--lws-muted)] mt-0.5">
            Your progress, lesson history, and preferences in one place.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ===== LEFT (8 cols): identity + learning history ===== */}
        <div className="lg:col-span-8 space-y-5">
          {/* Identity card */}
          <section className="lws-card p-5">
            <div className="flex flex-wrap items-center gap-4">
              <span
                className="w-16 h-16 rounded-2xl bg-primary-soft text-primary border border-primary-softline font-extrabold flex items-center justify-center text-xl shrink-0"
                aria-hidden
              >
                {initials(name)}
              </span>
              <div className="min-w-0">
                <h1 className="text-xl font-extrabold tracking-tight text-[color:var(--lws-ink)] truncate">
                  {name}
                </h1>
                <p className="text-[13px] text-[color:var(--lws-muted)] truncate">
                  @{user?.username ?? 'student'}
                  {user?.email ? ` · ${user.email}` : ''}
                </p>
                <span className="inline-flex items-center gap-1.5 mt-1.5 text-[11px] font-bold text-primary-strong bg-primary-soft border border-primary-softline rounded-full px-2.5 py-1 capitalize">
                  <GraduationCapIcon className="w-3.5 h-3.5" />
                  {user?.role ?? 'student'}
                </span>
              </div>
            </div>
          </section>

          {/* Learning summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <StatCard
              icon={BookOpenIcon}
              label="Lessons learned"
              value={String(total)}
              delay={60}
            />
            <StatCard
              icon={SparklesIcon}
              label="This week"
              value={String(thisWeek)}
              progress={total > 0 ? thisWeek / total : 0}
              delay={120}
            />
            <StatCard
              icon={LightbulbIcon}
              label="Last topic"
              value={lastLesson ? lastLesson.topic : '—'}
              hint={
                lastLesson
                  ? `${formatDate(lastLesson.createdAt)} · ${formatTime(lastLesson.createdAt)}`
                  : 'Generate your first lesson'
              }
              delay={180}
            />
          </div>

          {/* Learning history — every topic with its date and time. */}
          <section className="lws-card p-5">
            <div className="flex items-center gap-2.5 mb-4">
              <span
                className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary-soft border border-primary-softline text-primary-strong shrink-0"
                aria-hidden
              >
                <BookOpenIcon width={15} height={15} />
              </span>
              <div>
                <h2 className="text-base font-extrabold tracking-tight text-[color:var(--lws-ink)]">
                  Learning History
                </h2>
                <p className="text-xs text-[color:var(--lws-muted)]">
                  Every topic you have learned, with the date and time.
                </p>
              </div>
            </div>

            {lessons === null && !loadError && (
              <div className="space-y-2" aria-hidden>
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="lws-skeleton"
                    style={{ display: 'block', height: 14, marginBottom: 8 }}
                  />
                ))}
              </div>
            )}

            {loadError && (
              <p className="text-sm text-[color:var(--lws-muted)]">
                Couldn’t load your lessons — please try again in a moment.
              </p>
            )}

            {lessons !== null && lessons.length === 0 && (
              <div className="lws-empty py-8">
                <span className="lws-empty-icon" aria-hidden>
                  <LightbulbIcon width={20} height={20} />
                </span>
                <p className="lws-empty-title">No lessons yet</p>
                <p className="lws-empty-hint">
                  Generate a lesson from the chat and it will be recorded here.
                </p>
              </div>
            )}

            {lessons !== null && lessons.length > 0 && (
              <div className="overflow-x-auto">
                <table className="lws-table w-full text-sm border-collapse">
                  <thead>
                    <tr className="lws-table-head">
                      <th scope="col" className="py-2.5 pr-4 font-bold">
                        Topic
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-bold whitespace-nowrap">
                        Date
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-bold whitespace-nowrap">
                        Time
                      </th>
                      <th scope="col" className="py-2.5 font-bold text-right">
                        <span className="sr-only">Review lesson</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lessons.map((lesson, i) => (
                      <tr
                        key={lesson.id}
                        className="lws-rise lws-table-row"
                        style={{ animationDelay: `${Math.min(i, 7) * 45}ms` }}
                      >
                        <td className="py-3 pr-4 font-semibold text-[color:var(--lws-ink)]">
                          <button
                            type="button"
                            onClick={() => {
                              setReview(lesson);
                              setQuizMode(false);
                            }}
                            className="lws-table-topic text-left"
                            title={`Review lesson: ${lesson.topic}`}
                          >
                            {lesson.topic}
                          </button>
                        </td>
                        <td className="py-3 pr-4 text-[color:var(--lws-body)] whitespace-nowrap">
                          {formatDate(lesson.createdAt)}
                        </td>
                        <td className="py-3 pr-4 text-[color:var(--lws-muted)] whitespace-nowrap">
                          {formatTime(lesson.createdAt)}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setReview(lesson);
                              setQuizMode(false);
                            }}
                            className="lws-msg-action !text-[12px]"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* ===== RIGHT (4 cols): Sasha + preferences ===== */}
        <div className="lg:col-span-4 space-y-5">
          <section className="lws-mascot-section">
            <div className="lws-mascot-card lws-card p-5 flex flex-col items-center relative">
              <div className="lws-mascot-glow" aria-hidden />
              <div className="lws-bubble w-full p-3.5">
                <div className="flex items-start gap-2.5">
                  <span
                    className="flex items-center justify-center w-8 h-8 rounded-lg bg-white/70 border border-[color:var(--lws-amber-200)] text-[color:var(--lws-amber-700)] shrink-0"
                    aria-hidden
                  >
                    <SparklesIcon width={15} height={15} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[color:var(--lws-amber-700)] uppercase tracking-wider mb-0.5">
                      Your companion
                    </p>
                    <h2 className="text-sm font-semibold text-[color:var(--lws-ink-800)] leading-snug">
                      Nice work, {name.split(' ')[0]}! Look how far you’ve come.
                    </h2>
                  </div>
                </div>
              </div>
              <div className="lws-dock-wrap flex flex-col items-center">
                <div ref={dockRef} id={SASHA_DOCK_ID} className="lws-dock" />
              </div>
            </div>
          </section>

          {/* Preferences */}
          <section className="lws-card p-5">
            <h2 className="text-base font-extrabold tracking-tight text-[color:var(--lws-ink)] mb-1">
              Preferences
            </h2>
            <p className="text-xs text-[color:var(--lws-muted)] mb-4">
              Lessons and replies adapt to these.
            </p>
            <form onSubmit={savePrefs} className="space-y-4">
              <div>
                <label htmlFor="profile-language" className="lws-label">
                  Language
                </label>
                <select
                  id="profile-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="lws-select"
                  disabled={prefsLoading}
                >
                  <option>English</option>
                  <option>Tamil</option>
                </select>
              </div>
              <div>
                <label htmlFor="profile-interests" className="lws-label">
                  Interests
                </label>
                <InterestPicker
                  id="profile-interests"
                  interests={interests}
                  onChange={setInterests}
                  disabled={prefsLoading || saving}
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving || prefsLoading}
                  className="lws-btn lws-btn-primary lws-btn-sm"
                >
                  {saving ? <Spinner size="sm" /> : <CheckIcon width={15} height={15} />}
                  {saving ? 'Saving…' : 'Save preferences'}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>

      {/* Lesson review + quiz popup modal. Opening a lesson always starts in
          the lesson view; Take Quiz swaps the popup to quiz mode. */}
      <Modal
        isOpen={review !== null}
        onClose={() => {
          setReview(null);
          setQuizMode(false);
        }}
        title={
          review
            ? quizMode
              ? `Quiz — ${review.topic}`
              : `Lesson — ${review.topic}`
            : undefined
        }
      >
        {review &&
          (quizMode ? (
            <QuizPopup
              title={review.topic}
              caption={`Quiz · ${formatDate(review.createdAt)}`}
              questions={quizzes[review.id] ?? review.quiz}
              onBack={() => {
                setReview(null);
                setQuizMode(false);
              }}
            />
          ) : (
            <LessonReview
              lesson={review}
              quiz={quizzes[review.id] ?? review.quiz}
              preparing={preparingQuizId === review.id}
              onTakeQuiz={() => void handleTakeQuiz(review)}
            />
          ))}
      </Modal>
    </main>
  );
}
