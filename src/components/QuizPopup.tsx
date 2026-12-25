/**
 * QuizPopup — the shared quiz-taking popup used by BOTH the chat (Take Quiz
 * under a lesson message) and the Learning Page (Take Quiz under a lesson
 * review). Wraps the existing interactive LessonQuiz unchanged; every
 * submitted attempt is recorded (best/last preserved) locally AND reported
 * to the gamification engine (XP once per quiz per day, missions, streak,
 * badges). Per-question concept results fold into the mastery stats that
 * drive recommendations. The Back button returns to the caller's content.
 */
import { useState } from 'react';
import type { QuizQuestion } from '../types';
import LessonQuiz from './LessonQuiz';
import {
  bestScore,
  getQuizRecord,
  quizKey,
  recordQuizAttempt,
  recordConceptResults,
  type QuizRecord,
} from '../lib/quizResults';
import { useGamification } from '../context/GamificationContext';

interface QuizPopupProps {
  title: string;
  /** Small caption above the title (e.g. the lesson date). */
  caption?: string;
  questions: QuizQuestion[];
  onBack: () => void;
  /** Label for the return button — "Back to Learning Page" by default. */
  backLabel?: string;
}

export default function QuizPopup({
  title,
  caption,
  questions,
  onBack,
  backLabel = '← Back to Learning Page',
}: QuizPopupProps) {
  // Seeded from the store so reopening shows previous attempts instantly.
  const [record, setRecord] = useState<QuizRecord>(() => getQuizRecord(questions));
  const { award } = useGamification();

  const handleAttempt = (
    score: number,
    total: number,
    results?: Array<{ concept?: string; correct: boolean }>,
  ) => {
    setRecord(recordQuizAttempt(questions, score, total));
    if (results) recordConceptResults(results);
    // XP for the attempt — the server dedupes to once per quiz per day.
    void award({
      kind: 'quiz',
      subject: quizKey(questions),
      score,
      total,
      label: `${title} — ${score}/${total}`,
    });
  };

  return (
    <div className="space-y-5" data-testid="quiz-popup">
      <div>
        {caption && (
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[color:var(--lws-muted)]">
            {caption}
          </p>
        )}
        <h3 className="text-lg font-extrabold tracking-tight text-[color:var(--lws-ink)]">
          {title}
        </h3>
        <p className="text-[13px] text-[color:var(--lws-muted)] mt-0.5">
          Answer every question, then check your score. You can retake it as many times as
          you like.
        </p>
        {record.attempts.length > 0 && (
          <p className="text-[12px] font-bold text-primary-strong mt-1.5">
            Attempt #{record.attempts.length}
            {' · '}Best {bestScore(record)}/{questions.length}
            {' · '}Last {record.attempts.at(-1)?.score}/{questions.length}
          </p>
        )}
      </div>
      <LessonQuiz questions={questions} onAttempt={handleAttempt} />
      <div className="pt-4 border-t border-[color:var(--lws-line)]">
        <button
          type="button"
          className="lws-btn lws-btn-secondary lws-btn-block"
          onClick={onBack}
        >
          {backLabel}
        </button>
      </div>
    </div>
  );
}
