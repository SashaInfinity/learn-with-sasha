export enum Role {
  USER = 'user',
  MODEL = 'model',
}

export interface Message {
  role: Role;
  text: string;
  image?: string;
  /** Solver responses surface the final answer separately for emphasis. */
  finalAnswer?: string;
  /** Marks a delivery-failure bubble so it can offer a Retry action. */
  isError?: boolean;
}

export enum LearningState {
  SETUP = 'setup',
  LOADING = 'loading',
  LEARNING = 'learning',
  ERROR = 'error',
}

export interface FileData {
  name: string;
  type: string;
  base64: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  answer: number; // index of the correct answer
  /** Why the correct option is correct — shown after quiz submission. */
  explanation?: string;
  /** 2–4 word label for the concept the question checks (results summary). */
  concept?: string;
}

export interface LessonContent {
  overview: string;
  explanation: string;
  /** The worked real-world example (Easy Example) with its Answer line. */
  example?: string;
  /** AI-generated educational illustration attached to the concept. */
  illustration?: { url: string; alt: string; caption: string };
  visualIdea: string;
  /** Short "must remember" recap at the end of the lesson. */
  summary?: string;
  keyPoints: string[];
}

// --- Types shared with the backend (see server/src/lib/*.ts) -------------

/** User shape returned by /auth/me and /auth/login. */
export interface CurrentUser {
  id: number;
  email: string;
  username: string;
  display_name: string;
  role: string;
  status: string;
}

export interface Preferences {
  interests: string[];
  language: string;
  updatedAt?: string;
}

export interface SavedLesson {
  id: number;
  topic: string;
  content: LessonContent;
  quiz: QuizQuestion[];
  createdAt: string;
}

export interface ChatHistoryEntry {
  role: Role;
  text: string;
  imageBase64?: string | null;
  createdAt?: string;
}

export interface SolveResult {
  steps: string;
  finalAnswer: string;
  reply: string;
}

export type ChatKind = 'lesson' | 'solver' | 'chat';

/** A conversation in the sidebar. Clicking one replays its messages. */
export interface SessionSummary {
  id: number;
  title: string;
  kind: ChatKind;
  updatedAt: string;
}
