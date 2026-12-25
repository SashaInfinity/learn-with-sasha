/**
 * Gemini service — the ONLY place the API key is used.
 *
 * All AI calls (lesson generation, chat, simplify, math solver) go through
 * here. The key never leaves the server. Responses are streamed back to the
 * client via the proxy routes.
 */
import { GoogleGenAI, Modality } from '@google/genai';
import { config } from './config.js';
import { generateConceptImage } from './images.js';
import { parseLesson, type LessonResult, type QuizQuestion } from './lesson-parse.js';
import { cleanGeneratedTitle, MAX_TITLE_LENGTH } from './titles.js';

// Lesson types + the pure parser live in lesson-parse.ts (config-free, so
// they can be unit-tested directly). Re-exported here for existing importers.
export {
  parseLesson,
  type LessonContent,
  type LessonResult,
  type QuizQuestion,
} from './lesson-parse.js';

function client() {
  return new GoogleGenAI({ apiKey: config.geminiApiKey });
}

const MODEL = config.geminiModel;

/** Learning levels the lesson's depth and vocabulary adapt to. */
export type LessonLevel = 'beginner' | 'intermediate' | 'advanced';

const LEVEL_GUIDE: Record<LessonLevel, string> = {
  beginner:
    'BEGINNER: assume no prior knowledge. Use everyday words, very short sentences, and tiny numbered steps. Explain any symbols the moment they appear.',
  intermediate:
    'INTERMEDIATE: assume basic school math comfort. Build from what they likely know, introduce one new idea per section.',
  advanced:
    'ADVANCED: assume strong foundations. You may use precise terminology and tighter reasoning, but still explain each new concept once, clearly.',
};

/** Transient upstream failures worth a retry (rate limits, blips). */
function isTransientError(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status;
  if (status === 429 || status === 500 || status === 503) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /rate|quota|timeout|temporarily|fetch failed|econn|und_err|network/i.test(msg);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One Gemini call. `simple` drops the interests-melding — used when the full
 *  prompt comes back empty (some topic+interest combinations trip safety
 *  filters and yield no text at all). */
async function generateOnce(
  args: {
    name: string;
    interests: string;
    topic: string;
    language: string;
    hasUploadedNote: boolean;
    level?: LessonLevel;
  },
  simple: boolean,
): Promise<string> {
  const { name, interests, topic, language, hasUploadedNote } = args;
  const level: LessonLevel = args.level ?? 'intermediate';

  const systemInstruction = `You are Sasha, a warm math tutor writing a SHORT, VISUAL, bite-sized lesson for ${name}.

GOAL: a 3–5 minute read a beginner fully understands. Simple English only — short sentences, everyday words, zero jargon (define any term the moment it appears). Never repeat an explanation across sections. Scale length to the TOPIC: a simple topic gets a short lesson; only add length for genuinely complex ones. Accuracy is never sacrificed to shorten.

AUDIENCE: ${LEVEL_GUIDE[level]}${
    simple
      ? '\nUse plain, safe, everyday math examples. Do NOT reference the student\'s interests.'
      : `\nTie examples to their interests (${interests}).`
  }
Target language: ${language}.

FORMAT — Markdown, these headers EXACTLY (bold + colon), in this order:

**Quick Introduction:**
2–3 sentences: what this topic is, in the simplest words. End with ONE practical real-world use ("You use this every time you …").

**Core Concepts:**
ONLY the essential ideas — 1 to 3 concepts, each under a "### " sub-heading (2–4 words).
- Each concept: 2–4 short sentences, that is all.
- **Bold** the keywords. Show every formula on its own line wrapped in $$ … $$ (LaTeX); inline math in $ … $.
- ALWAYS include ONE structured diagram for the lesson's Easy Example (and another for a concept when it genuinely helps) instead of ASCII art, inside a \`\`\`diagram fence with JSON in exactly one of these shapes:
  {"type":"set","title":"<container name>","items":[{"label":"<item>","icon":"note|dot|star|check"}],"callouts":[{"label":"Set","text":"A collection of unique items.","target":"container"},{"label":"Elements","text":"The individual items inside the set.","target":"items"}],"caption":"<formula, e.g. My Playlist = {Song 1, Song 2}>"} — containers/collections/groups/playlists.
  {"type":"flow","steps":["<step>", "<step>", "<step>"]} — procedures, algorithms, loops.
  {"type":"numberline","min":0,"max":1,"marks":[{"at":0.25,"label":"1/4"}]} — values, fractions, ranges.
  {"type":"triangle","labels":["<opposite>","<adjacent>","<hypotenuse>"],"caption":"<e.g. sin θ = Opposite / Hypotenuse>"} — trigonometry, geometry, right triangles.
  {"type":"array","cells":[{"value":"12","index":0}],"caption":"<what to notice>"} — arrays, data structures, indexed values.
  Place the example diagram right below the **Easy Example:** steps so students SEE the example, not just read it.

**Easy Example:**
ONE relatable example${
    simple ? '' : ' tied to the student\'s interests'
  } with real numbers. Solve it in 3–5 numbered steps, one action per step, showing the working. Finish with the final answer on its own line in exactly this shape:
**Answer:** <result>

**Quick Recap:**
3–5 short bullets of exactly what to remember. Add a one-line memory trick when one genuinely helps.

**Illustration:**
One line, exactly this shape: <image prompt> | <caption>
- The image prompt describes ONE educational illustration for the concept that benefits most from a picture (labeled triangle for trigonometry, playlist container for sets, water cycle, loop flowchart, labeled array boxes…). Flat vector, light background, short readable labels.
- The caption is one short sentence telling the student what to NOTICE in the picture.
- Write exactly "none" (no caption part) when a picture would not genuinely help.

**Key Points & Quiz:**
- Key Points: 2–3 one-liners — memory hooks and common mistakes to avoid.
- Quiz: EXACTLY 3 questions, in this order — 1) basic concept check, 2) understanding check, 3) apply-it-to-a-new-problem check. Every question tests only what THIS lesson taught. At least one multiple-choice (3–4 options) and at least one true/false (options exactly ["True", "False"]). Vary the correct position. Each carries "concept": a 2–4 word label and "explanation": one short sentence on why the answer is right.
  \`\`\`json
  [ { "question": "...", "concept": "...", "options": ["...","...","...","..."], "answer": 0, "explanation": "..." } ]
  \`\`\`

RULES: verify every calculation; no unnecessary paragraphs; bullets only when they aid scanning; no raw JSON outside the quiz fence; no Markdown errors.`;

  const userPrompt = `Student: ${name}\nInterests: ${interests}\nTopic: ${topic}\nLearning level: ${level}\nUploaded notes: ${hasUploadedNote ? 'yes (image)' : 'none'}\nLanguage: ${language}`;

  const ai = client();
  const resp = await ai.models.generateContent({
    model: MODEL,
    contents: { parts: [{ text: userPrompt }] },
    config: { systemInstruction },
  });
  return resp.text ?? '';
}

/** Generate a personalized, pedagogically structured lesson + quiz.
 *
 * Resilience: transient upstream failures (rate limits, blips) are retried
 * once with backoff; a blocked/EMPTY response — some topic+interest
 * combinations trip safety filters — is retried once with the simplified
 * prompt. Only when every attempt fails does this throw.
 */
export async function generateLesson(args: {
  name: string;
  interests: string;
  topic: string;
  language: string;
  hasUploadedNote: boolean;
  level?: LessonLevel;
}): Promise<LessonResult> {
  let raw = '';
  let lastError: unknown = null;

  // Full prompt, retried once on TRANSIENT errors (rate limits, blips).
  try {
    raw = await generateOnce(args, false);
  } catch (err) {
    if (!isTransientError(err)) throw err; // e.g. bad API key — fail fast
    lastError = err;
    await sleep(800);
    try {
      raw = await generateOnce(args, false);
    } catch (err2) {
      if (!isTransientError(err2)) throw err2;
      lastError = err2;
    }
  }

  // Empty text usually means a safety block on the interest/topic combo —
  // retrying the identical prompt would block again, so go straight to the
  // plain, interest-free variant.
  if (!raw.trim()) {
    try {
      raw = await generateOnce(args, true);
    } catch (err) {
      lastError = lastError ?? err;
    }
  }

  if (!raw.trim()) {
    if (lastError) throw lastError;
    throw new Error('The tutor could not write this lesson — try rephrasing the topic.');
  }
  const result = parseLesson(raw);

  // Visual example: generate ONE illustration for the concept the model
  // flagged. Cached on disk, so the same concept never regenerates. Any
  // failure just omits the image — the lesson's ```diagram SVG (if any)
  // remains the visual fallback.
  const ill = result.lesson.illustrationPrompt?.trim();
  if (ill && ill.toLowerCase() !== 'none') {
    const [imagePrompt, caption] = ill.split('|').map((p) => p.trim());
    if (imagePrompt) {
      const image = await generateConceptImage(imagePrompt, caption || imagePrompt);
      if (image) result.lesson.illustration = { ...image, caption: caption || '' };
    }
  }
  return result;
}

/** Normalise a model-produced quiz: exactly 3 valid questions. */
function normaliseQuiz(raw: string): QuizQuestion[] {
  const jsonMatch = raw.match(/```json\s*([\s\S]*?)\s*```/) ?? [null, raw];
  if (!jsonMatch?.[1]) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonMatch[1]);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (q): q is QuizQuestion =>
        !!q &&
        typeof (q as QuizQuestion).question === 'string' &&
        Array.isArray((q as QuizQuestion).options) &&
        (q as QuizQuestion).options.length >= 2 &&
        typeof (q as QuizQuestion).answer === 'number' &&
        (q as QuizQuestion).answer >= 0 &&
        (q as QuizQuestion).answer < (q as QuizQuestion).options.length,
    )
    .slice(0, 3)
    .map((q) => ({
      question: q.question,
      concept: q.concept,
      options: q.options.map(String),
      answer: q.answer,
      explanation: q.explanation,
    }));
}

/**
 * Generate a 3-question quiz for an ALREADY completed lesson — used when a
 * stored lesson predates the quiz feature (quiz: []) so its Learning Page
 * review can offer Take Quiz too. Questions come only from the lesson text.
 */
export async function generateQuiz(args: {
  topic: string;
  lessonText: string;
  language?: string;
}): Promise<QuizQuestion[]> {
  const language = args.language ?? 'English';
  const systemInstruction = `You are Sasha, a math tutor writing a short comprehension quiz for a lesson you just taught on "${args.topic}".
Write EXACTLY 3 multiple-choice questions that test ONLY what the lesson below teaches. Use a mix: at least one multiple-choice (3–4 options) and at least one true/false (its options must be exactly ["True", "False"]). Each question carries "concept": a 2–4 word label and "explanation": one sentence on why the correct answer is right.
Reply in ${language} with ONLY a fenced json block:
\`\`\`json
[ { "question": "...", "concept": "...", "options": ["...","...","..."], "answer": 0, "explanation": "..." } ]
\`\`\``;
  const ai = client();
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await ai.models.generateContent({
        model: MODEL,
        contents: {
          parts: [
            {
              text: `Lesson on ${args.topic}:\n\n${args.lessonText.slice(0, 6000)}`,
            },
          ],
        },
        config: { systemInstruction },
      });
      const quiz = normaliseQuiz(resp.text ?? '');
      if (quiz.length > 0) return quiz;
    } catch (err) {
      if (!isTransientError(err)) throw err;
      lastError = err;
      if (attempt === 0) await sleep(600);
    }
  }
  throw lastError ?? new Error('The tutor could not write a quiz for this lesson.');
}

/**
 * Start or continue a chat (lesson follow-up). Returns the model's reply.
 *
 * Efficiency: the previous implementation replayed EVERY historical user
 * turn as its own Gemini call — a 15-turn conversation made each message
 * cost 16 API calls, which exhausted quota fast. Now the recent history
 * (last 8 turns) rides as a transcript inside ONE call.
 */
export async function chatReply(args: {
  history: { role: 'user' | 'model'; text: string }[];
  message: string;
  context: { name: string; topic: string; interests: string; language: string };
}): Promise<string> {
  const { name, topic, interests, language } = args.context;
  const systemInstruction = `You are Sasha, a helpful math tutor talking with ${name}. ${
    topic ? `They have been exploring ${topic}` : 'They are learning math'
  }${interests ? ` (tied to their interest in ${interests})` : ''}. Be concise and encouraging. Always reply in ${language}.`;

  const recent = args.history.slice(-8);
  const transcript = recent
    .map((t) => `${t.role === 'user' ? name : 'Sasha'}: ${t.text}`)
    .join('\n');
  const prompt =
    (transcript
      ? `Recent conversation (for context — do not repeat yourself):\n${transcript}\n\n`
      : '') + `${name}: ${args.message}\n\nReply as Sasha to ${name}'s latest message.`;

  const ai = client();
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await ai.models.generateContent({
        model: MODEL,
        contents: { parts: [{ text: prompt }] },
        config: { systemInstruction },
      });
      const text = resp.text ?? '';
      if (text.trim()) return text;
    } catch (err) {
      if (!isTransientError(err)) throw err; // fail fast on hard errors
      lastError = err;
      if (attempt === 0) await sleep(600);
    }
  }
  throw lastError ?? new Error('The tutor could not reply — please try again.');
}

/** Simplify a chunk of text (explain like the student is 10). */
export async function simplifyText(text: string, language = 'English'): Promise<string> {
  const ai = client();
  const resp = await ai.models.generateContent({
    model: MODEL,
    contents: `Explain the following in very simple terms, as if talking to a 10-year-old. Reply in ${language}.\n\n${text}`,
  });
  return resp.text ?? '';
}

/**
 * A short, meaningful title for a session, from the conversation's opening.
 * Called ONCE per session (first exchange); the caller falls back to the
 * deterministic `fallbackTitle` if this throws, so titling never blocks chat.
 */
export async function generateChatTitle(args: {
  kind: 'chat' | 'solver' | 'lesson';
  firstMessage: string;
}): Promise<string> {
  const kindHint =
    args.kind === 'solver'
      ? 'The conversation starts with a math problem to solve — name the concept or the problem itself.'
      : args.kind === 'lesson'
        ? 'The conversation starts with a request for a lesson.'
        : '';
  const systemInstruction = `You title conversations in a math-tutoring app for students.
From the opening message, reply with ONLY a title of 2–6 words (max ${MAX_TITLE_LENGTH} characters) naming the specific topic — e.g. "Adding Fractions", "Solving Quadratic Equations", "Pythagorean Theorem Basics", "Prime Numbers". ${kindHint}
Rules: Title Case; no surrounding quotes; no trailing punctuation; the student's language; NEVER generic words alone like "Math", "Question", "Chat", "Help".`;

  const ai = client();
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await ai.models.generateContent({
        model: MODEL,
        contents: { parts: [{ text: args.firstMessage.slice(0, 2000) }] },
        config: { systemInstruction },
      });
      const title = cleanGeneratedTitle(resp.text ?? '');
      if (title) return title;
    } catch (err) {
      if (!isTransientError(err)) throw err; // fail fast on hard errors
      lastError = err;
      if (attempt === 0) await sleep(500);
    }
  }
  throw lastError ?? new Error('could not generate a title');
}

/**
 * The math solver. Accepts a typed problem OR a photographed one (image part).
 * Returns a step-by-step solution plus a short final answer, so the chat UI can
 * surface the final answer prominently while keeping the full working visible.
 */
export async function solveProblem(args: {
  problemText?: string;
  image?: { base64: string; mimeType: string };
  language?: string;
}): Promise<{ steps: string; finalAnswer: string; raw: string }> {
  const ai = client();
  const language = args.language ?? 'English';
  const parts: Array<Record<string, unknown>> = [];

  const instruction =
    `You are Sasha, a math solver. Read the problem and solve it STEP BY STEP. ` +
    `Be conversational and explain each step briefly. ` +
    `End with a clear final answer on its own line in this exact form:\n` +
    `FINAL ANSWER: <answer>\n\n` +
    `If the problem is ambiguous, state your assumption then continue. ` +
    `Always reply in ${language}.`;

  if (args.problemText) parts.push({ text: args.problemText });
  if (args.image) {
    parts.push({
      inlineData: { data: args.image.base64, mimeType: args.image.mimeType },
    });
  }
  parts.push({ text: 'Solve this problem following the instruction above.' });

  const resp = await ai.models.generateContent({
    model: MODEL,
    contents: { parts },
    config: { systemInstruction: instruction, responseModalities: [Modality.TEXT] },
  });
  const raw = resp.text ?? '';

  const m = raw.match(/FINAL ANSWER:\s*(.+)/i);
  const finalAnswer = m ? m[1].trim() : '';
  const steps = m ? raw.substring(0, m.index).trim() : raw.trim();
  return { steps, finalAnswer, raw };
}
