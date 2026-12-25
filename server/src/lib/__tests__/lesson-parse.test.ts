/**
 * parseLesson — splits Gemini's structured lesson output. Must handle the
 * current bite-sized layout (Quick Introduction / Core Concepts / Easy
 * Example / Quick Recap) and the legacy ones still stored in the DB.
 */
import { describe, expect, it } from 'vitest';
import { parseLesson } from '../lesson-parse.js';

const FENCE = '```';

const NEW_FORMAT = `**Quick Introduction:**
Fractions name parts of a whole. You split a pizza — each slice is a fraction.

**Core Concepts:**
### The two numbers
The top counts the slices you have. The bottom names the slice size.

$$ \\frac{a}{b} + \\frac{c}{b} = \\frac{a+c}{b} $$

### Denominators must match
You can only add tops when the bottoms agree.

**Easy Example:**
You eat 1 slice, then 2 more, of a pizza cut into 5.
1. Slices so far: 1 + 2 = 3.
2. Pizza size stays 5.
3. Your share: three of five slices.

**Answer:** 3/5

**Quick Recap:**
- Bottom number = slice size.
- Match bottoms before adding tops.

**Illustration:**
Colorful playlist container with four music icons | Notice each song is one element inside the set.

**Key Points & Quiz:**
- Key Points: Bottoms must match before adding.
- Quiz:
${FENCE}json
[ { "question": "1/4 + 2/4 = ?", "options": ["3/8","3/4","2/4"], "answer": 1, "explanation": "Tops add, bottom stays." } ]
${FENCE}`;

const LEGACY_FORMAT = `**Concept Overview:**
Old overview text.

**Step-by-Step Lesson:**
### Old section
Old explanation text.

**Illustration / Visual Idea:**
Old visual.

**Summary:**
- Old summary line.

**Key Points & Quiz:**
- Key Points: Old point.
- Quiz:
${FENCE}json
[ { "question": "q", "options": ["a","b"], "answer": 0 } ]
${FENCE}`;

describe('parseLesson', () => {
  it('splits the bite-sized lesson structure', () => {
    const { lesson, quiz } = parseLesson(NEW_FORMAT);
    expect(lesson.overview).toContain('Fractions name parts');
    expect(lesson.explanation).toContain('### The two numbers');
    expect(lesson.explanation).toContain('frac{a}{b}');
    expect(lesson.explanation).not.toContain('pizza cut into 5');
    expect(lesson.example).toContain('1. Slices so far');
    expect(lesson.example).toContain('**Answer:** 3/5');
    expect(lesson.summary).toContain('Bottom number = slice size');
    expect(lesson.illustrationPrompt).toContain('playlist container');
    expect(lesson.illustrationPrompt).toContain('Notice each song');
    expect(lesson.keyPoints).toEqual(['Bottoms must match before adding.']);
    expect(quiz).toHaveLength(1);
    expect(quiz[0].answer).toBe(1);
    expect(quiz[0].explanation).toBe('Tops add, bottom stays.');
  });

  it('still parses the legacy lesson format (stored lessons)', () => {
    const { lesson, quiz } = parseLesson(LEGACY_FORMAT);
    expect(lesson.overview).toContain('Old overview');
    expect(lesson.explanation).toContain('Old explanation text.');
    expect(lesson.visualIdea).toBe('Old visual.');
    expect(lesson.example ?? '').toBe('');
    expect(lesson.summary).toContain('Old summary line');
    expect(lesson.keyPoints).toEqual(['Old point.']);
    expect(quiz).toEqual([{ question: 'q', options: ['a', 'b'], answer: 0 }]);
  });

  it('falls back to dumping unrecognised output into the overview', () => {
    const { lesson } = parseLesson('Just a blob of text with no headers.');
    expect(lesson.overview).toContain('Just a blob');
  });
});
