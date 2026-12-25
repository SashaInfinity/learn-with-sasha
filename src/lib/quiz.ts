/**
 * Quiz extraction — lessons carry their interactive quiz as a ```quiz fence
 * at the end of the message text. The fence persists through the session
 * store (it's just text), and the chat splits it out at render time to mount
 * the interactive LessonQuiz component instead of rendering raw JSON.
 */
import type { QuizQuestion } from '../types';

const FENCE_RE = /```quiz\s*([\s\S]*?)\s*```/g;

export interface SplitLesson {
  /** The lesson markdown without the quiz fence. */
  body: string;
  /** Parsed quiz questions, or null when the message carries none. */
  quiz: QuizQuestion[] | null;
}

/** Sanity-check a parsed quiz so bad model output can never crash the chat. */
function isValidQuiz(v: unknown): v is QuizQuestion[] {
  return (
    Array.isArray(v) &&
    v.length > 0 &&
    v.every(
      (q) =>
        q &&
        typeof q.question === 'string' &&
        Array.isArray(q.options) &&
        q.options.length >= 2 &&
        q.options.every((o: unknown) => typeof o === 'string') &&
        typeof q.answer === 'number' &&
        q.answer >= 0 &&
        q.answer < q.options.length,
    )
  );
}

/** Split a lesson message into its markdown body and embedded quiz. */
export function splitQuiz(text: string): SplitLesson {
  const matches = [...text.matchAll(FENCE_RE)];
  if (matches.length === 0) return { body: text, quiz: null };
  // Use the LAST fence (in case the lesson body itself quotes one).
  const last = matches[matches.length - 1];
  let quiz: QuizQuestion[] | null = null;
  try {
    const parsed = JSON.parse(last[1]);
    if (isValidQuiz(parsed)) quiz = parsed;
  } catch {
    /* malformed fence — treat as no quiz */
  }
  const body = (quiz ? text.replace(last[0], '') : text).trim();
  return { body, quiz };
}

/** Serialise a quiz into its fence form for embedding in a lesson message. */
export function quizFence(quiz: QuizQuestion[]): string {
  return '```quiz\n' + JSON.stringify(quiz) + '\n```';
}
