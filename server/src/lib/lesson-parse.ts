/**
 * Lesson parsing — pure, config-free so it can be unit-tested directly.
 * Splits Gemini's structured lesson output into typed parts + quiz.
 */

export interface LessonContent {
  overview: string;
  explanation: string;
  /** The worked real-world example (Easy Example) with its Answer line. */
  example?: string;
  /** Raw "<image prompt> | <caption>" line the model flags for a visual example. */
  illustrationPrompt?: string;
  /** Generated illustration (populated by generateLesson when one was made). */
  illustration?: { url: string; alt: string; caption: string };
  visualIdea: string;
  /** Short "must remember" recap at the end of the lesson. */
  summary?: string;
  keyPoints: string[];
}
export interface QuizQuestion {
  question: string;
  options: string[];
  answer: number;
  /** Why the correct option is correct — shown after quiz submission. */
  explanation?: string;
  /** 2–4 word label for the concept the question checks (results summary). */
  concept?: string;
}
export interface LessonResult {
  lesson: LessonContent;
  quiz: QuizQuestion[];
  raw: string;
}

/** Parse Gemini's structured lesson output into typed parts + quiz. */
export function parseLesson(text: string): LessonResult {
  const lesson: LessonContent = {
    overview: '',
    explanation: '',
    example: '',
    illustrationPrompt: '',
    visualIdea: '',
    summary: '',
    keyPoints: [],
  };

  const between = (start: string, end?: string): string => {
    const startRe = new RegExp(`(?:\\*\\*|###|##|\\*|-|\\s)*${start}(?:\\*\\*|:)?`, 'i');
    const m = text.match(startRe);
    if (!m || m.index === undefined) return '';
    const contentStart = m.index + m[0].length;
    let contentEnd = text.length;
    if (end) {
      const endRe = new RegExp(`(?:\\*\\*|###|##|\\*|-|\\s)*${end}(?:\\*\\*|:)?`, 'i');
      const em = text.substring(contentStart).match(endRe);
      if (em && em.index !== undefined) contentEnd = contentStart + em.index;
    }
    return text
      .substring(contentStart, contentEnd)
      // Headers written as "**Name:**" leave a marker-only first line after
      // the slice — drop it (content lines, incl. "### " headings, stay).
      .replace(/^[ \t]*\*+[ \t]*\n/, '')
      .trim();
  };

  lesson.overview = between('Quick Introduction', 'Core Concepts');
  lesson.explanation = between('Core Concepts', 'Easy Example');
  lesson.example = between('Easy Example', 'Quick Recap');
  lesson.illustrationPrompt = between('Illustration', 'Key Points & Quiz');
  const hasRecap = /(?:^|\n)(?:\*\*|###|##|\*|-|\s)*Quick Recap(?:\*\*|:)/i.test(text);
  if (hasRecap) {
    lesson.summary = between('Quick Recap', 'Key Points & Quiz');
  }

  // Older lesson formats (Step-by-Step / Concept Overview / Summary).
  if (!lesson.explanation) {
    lesson.overview ||= between('Concept Overview', 'Step-by-Step Lesson');
    lesson.explanation = between('Step-by-Step Lesson', 'Illustration / Visual Idea');
    if (!lesson.explanation) {
      lesson.explanation = between('Interest-Based Explanation', 'Illustration / Visual Idea');
      lesson.overview ||= between('Concept Overview', 'Interest-Based Explanation');
    }
    const hasSummary = /(?:^|\n)(?:\*\*|###|##|\*|-|\s)*Summary(?:\*\*|:)/i.test(text);
    if (hasSummary) {
      lesson.visualIdea = between('Illustration / Visual Idea', 'Summary');
      lesson.summary ||= between('Summary', 'Key Points & Quiz');
    } else {
      lesson.visualIdea = between('Illustration / Visual Idea', 'Key Points & Quiz');
    }
  }
  const kpq = between('Key Points & Quiz');

  let quiz: QuizQuestion[] = [];
  if (kpq) {
    const quizIdx = kpq.toLowerCase().indexOf('quiz:');
    const pointsSection = quizIdx > -1 ? kpq.substring(0, quizIdx) : kpq;
    lesson.keyPoints = pointsSection
      .replace(/key points:/i, '')
      .trim()
      .split('\n')
      .map((p) => p.replace(/^[\s•*-]+/, '').trim())
      .filter(Boolean);

    const jsonMatch = kpq.match(/```json\s*([\s\S]*?)\s*```/);
    if (jsonMatch?.[1]) {
      try {
        const parsed = JSON.parse(jsonMatch[1]);
        if (Array.isArray(parsed)) quiz = parsed as QuizQuestion[];
      } catch {
        // leave quiz empty; raw text is still returned
      }
    }
  }

  if (!lesson.overview && !lesson.explanation && !lesson.visualIdea && lesson.keyPoints.length === 0) {
    lesson.overview = text;
  }
  return { lesson, quiz, raw: text };
}
