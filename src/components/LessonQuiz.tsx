/**
 * LessonQuiz — the interactive 3-question check that renders directly below
 * a generated lesson. The student picks an answer per question, submits, and
 * gets a score plus per-question corrections with explanations. The results
 * banner maps each question to its concept so the student can see exactly
 * what they've mastered and what to review. Retake resets everything.
 */
import { useMemo, useState } from 'react';
import type { QuizQuestion } from '../types';
import { CheckIcon, RetryIcon } from './IconComponents';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

export default function LessonQuiz({
  questions,
  /** Fired once per submitted attempt with (score, total) and per-question
   *  concept results — lets hosts record results and concept mastery. */
  onAttempt,
}: {
  questions: QuizQuestion[];
  onAttempt?: (
    score: number,
    total: number,
    results?: Array<{ concept?: string; correct: boolean }>,
  ) => void;
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    questions.map(() => null),
  );
  const [submitted, setSubmitted] = useState(false);

  const allAnswered = answers.every((a) => a !== null);
  const score = useMemo(
    () => answers.filter((a, i) => a === questions[i].answer).length,
    [answers, questions],
  );
  const mastered = questions.filter((_, i) => answers[i] === questions[i].answer);
  const review = questions.filter((_, i) => answers[i] !== questions[i].answer);

  const pick = (qi: number, oi: number) => {
    if (submitted) return;
    setAnswers((prev) => prev.map((a, i) => (i === qi ? oi : a)));
  };
  const submit = () => {
    setSubmitted(true);
    onAttempt?.(
      score,
      questions.length,
      questions.map((q, i) => ({ concept: q.concept, correct: answers[i] === q.answer })),
    );
  };
  const retake = () => {
    setAnswers(questions.map(() => null));
    setSubmitted(false);
  };

  return (
    <div className="lws-quiz" data-testid="lesson-quiz">
      <div className="lws-quiz-head">
        <span className="lws-quiz-title">Quick Check</span>
        <span className="lws-quiz-count">
          {questions.length} questions ·{' '}
          {questions.some((q) => q.options.length === 2)
            ? 'multiple choice & true/false'
            : 'multiple choice'}
        </span>
      </div>

      {questions.map((q, qi) => (
        <fieldset className="lws-quiz-q" key={qi} disabled={submitted}>
          <legend className="lws-quiz-question">
            <span className="lws-quiz-num">{qi + 1}</span>
            <span>
              {q.question}
              <span className="lws-quiz-qcount">
                Question {qi + 1} of {questions.length}
              </span>
            </span>
          </legend>
          {q.options.map((opt, oi) => {
            const chosen = answers[qi] === oi;
            const isCorrect = q.answer === oi;
            let state = '';
            if (submitted) {
              if (isCorrect) state = 'correct';
              else if (chosen) state = 'wrong';
            } else if (chosen) {
              state = 'chosen';
            }
            return (
              <label key={oi} className={`lws-quiz-opt ${state}`}>
                <input
                  type="radio"
                  name={`quiz-q-${qi}`}
                  checked={chosen}
                  onChange={() => pick(qi, oi)}
                  disabled={submitted}
                />
                <span className="lws-quiz-letter" aria-hidden>
                  {LETTERS[oi]}
                </span>
                <span className="lws-quiz-opt-text">{opt}</span>
                {submitted && isCorrect && (
                  <span className="lws-quiz-mark" aria-hidden>
                    <CheckIcon width={13} height={13} />
                  </span>
                )}
              </label>
            );
          })}
          {submitted && (
            <p
              className={`lws-quiz-feedback ${answers[qi] === q.answer ? 'ok' : 'no'}`}
              role="status"
            >
              {answers[qi] === q.answer
                ? 'Correct!'
                : `Not quite — the answer is ${LETTERS[q.answer]}.`}
              {q.explanation ? ` ${q.explanation}` : ''}
            </p>
          )}
        </fieldset>
      ))}

      {!submitted ? (
        <div className="lws-quiz-actions">
          <button
            type="button"
            className="lws-btn lws-btn-primary lws-btn-sm"
            disabled={!allAnswered}
            onClick={submit}
          >
            Check my answers
          </button>
          <span className="lws-quiz-hint">
            {answers.filter((a) => a !== null).length} of {questions.length} answered
          </span>
        </div>
      ) : (
        <div className="lws-quiz-result" role="status">
          <p className="lws-quiz-score">
            You scored{' '}
            <strong>
              {score} / {questions.length}
            </strong>
            {score === questions.length
              ? ' — perfect!'
              : score === 0
                ? ' — let’s try that again.'
                : ''}
          </p>
          {(mastered.length > 0 || review.length > 0) && (
            <div className="lws-quiz-concepts">
              {mastered.length > 0 && (
                <p className="lws-quiz-concepts-ok">
                  <strong>Got it:</strong>{' '}
                  {mastered.map((q) => q.concept ?? 'this idea').join(' · ')}
                </p>
              )}
              {review.length > 0 && (
                <p className="lws-quiz-concepts-no">
                  <strong>Worth reviewing:</strong>{' '}
                  {review.map((q) => q.concept ?? 'this idea').join(' · ')} — reread that
                  part of the lesson, or ask Sasha to explain it another way.
                </p>
              )}
            </div>
          )}
          <button
            type="button"
            className="lws-btn lws-btn-secondary lws-btn-sm"
            onClick={retake}
          >
            <RetryIcon width={14} height={14} />
            Retake quiz
          </button>
        </div>
      )}
    </div>
  );
}
