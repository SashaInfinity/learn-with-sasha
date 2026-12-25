/**
 * Visual explainer — turns a student's topic (and optionally the lesson text
 * they are reading) into an educational image prompt, and maps failures to
 * friendly messages. Pure, testable prompt engineering lives here; the actual
 * Gemini call is the shared generator in images.ts.
 *
 * Educational intent (task requirement): the images must TEACH — simple,
 * labeled, terminology-correct visuals tied to the actual lesson content —
 * and the app never presents them as verified scientific fact (the UI shows
 * an "AI-generated visual" note and the lesson text stays the source of
 * truth).
 */

export type VisualStyle =
  | 'auto'
  | 'concept'
  | 'diagram'
  | 'process'
  | 'steps'
  | 'math'
  | 'realworld'
  | 'threed'
  | 'comparison';

export interface VisualStyleMeta {
  id: VisualStyle;
  label: string;
  /** Prompt fragment instructing the model HOW to draw. */
  directive: string;
}

export const VISUAL_STYLES: VisualStyleMeta[] = [
  { id: 'auto', label: 'Auto — let Sasha choose', directive: '' },
  {
    id: 'concept',
    label: 'Concept illustration',
    directive:
      'a single clear concept illustration: the core idea front and center, minimal supporting detail, short labels for every key part',
  },
  {
    id: 'diagram',
    label: 'Labelled diagram',
    directive:
      'a labelled scientific/technical diagram: accurate proportions, clean outlines, leader lines connecting each short text label to the exact part it names',
  },
  {
    id: 'process',
    label: 'Process flow',
    directive:
      'a left-to-right process flow: numbered stages connected by arrows, one short caption per stage showing what happens and what enters/leaves',
  },
  {
    id: 'steps',
    label: 'Step-by-step',
    directive:
      'a step-by-step visual explanation: small numbered panels in reading order, each panel showing ONE step with a two-to-five word caption',
  },
  {
    id: 'math',
    label: 'Math visual',
    directive:
      'a mathematical illustration: the key formula or relationship shown visually (shapes, number lines, graphs or area models), quantities labeled, worked numbers visible',
  },
  {
    id: 'realworld',
    label: 'Real-world example',
    directive:
      'a real-world application scene: the concept shown in an everyday situation students recognise, with the concept parts labeled on the scene',
  },
  {
    id: 'threed',
    label: '3D-style illustration',
    directive:
      'a clean 3D-style educational illustration: soft shading, distinct depth, parts separated in space and labeled',
  },
  {
    id: 'comparison',
    label: 'Comparison',
    directive:
      'a side-by-side comparison: two or three labelled columns/panels with the key differences highlighted and each panel titled',
  },
];

/** Style picked by keyword sniffing when the student leaves it on Auto. */
const AUTO_RULES: Array<[RegExp, VisualStyle]> = [
  [/flow|cycle|process|pipeline|how .* works|steps? to|algorithm/i, 'process'],
  [/diagram|anatomy|parts of|structure|system|topology|architecture/i, 'diagram'],
  [/vs\.?|versus|difference|compare|types of|classification/i, 'comparison'],
  [/equation|formula|theorem|proof|fraction|geometry|graph|matrix|integral|derivative|algebra/i, 'math'],
  [/solar system|planet|atom|cell|heart|brain|earth|map|country|history|ancient/i, 'diagram'],
  [/network|database|code|programming|software|api|stack|machine learning|neural/i, 'diagram'],
];

/** Pick a style automatically from the topic wording (Auto mode). */
export function autoStyle(topic: string): VisualStyleMeta {
  for (const [re, id] of AUTO_RULES) {
    if (re.test(topic)) {
      return VISUAL_STYLES.find((s) => s.id === id) ?? VISUAL_STYLES[0];
    }
  }
  return VISUAL_STYLES.find((s) => s.id === 'concept')!;
}

export interface VisualPromptInput {
  topic: string;
  /** Lesson/selection text for context (optional). */
  context?: string;
  style?: VisualStyle;
}

/** Clamp helper — never trust model/edge input lengths. */
function clamp(text: string | undefined, max: number): string {
  return (text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * Build the full educational image prompt. Deterministic for a given input,
 * so the disk cache reuses identical requests. (Regeneration variants are
 * handled as a separate cache key by the generator, not by changing this
 * prompt.)
 */
export function buildVisualPrompt(input: VisualPromptInput): string {
  const topic = clamp(input.topic, 300);
  const context = clamp(input.context, 1500);
  const styleId = input.style && input.style !== 'auto' ? input.style : autoStyle(topic).id;
  const style = VISUAL_STYLES.find((s) => s.id === styleId) ?? VISUAL_STYLES[0];

  const lines = [
    `Educational illustration for students. Topic: ${topic}.`,
    style.directive ? `Draw ${style.directive}.` : '',
    context
      ? `It must match this lesson content (use its exact terminology and the concepts it actually teaches): "${context}".`
      : '',
    'Rules: simple and uncluttered; large readable labels with correct terminology; arrows only where they clarify direction or order; nothing decorative that does not aid understanding; suitable for a school student seeing this topic for the first time.',
  ].filter(Boolean);
  return lines.join(' ');
}

/** Short alt text for the <img> tag / accessibility. */
export function visualAlt(topic: string, styleLabel: string): string {
  return `AI-generated ${styleLabel.toLowerCase()} about ${clamp(topic, 120)}`;
}
