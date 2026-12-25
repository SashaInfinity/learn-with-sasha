/**
 * Diagram engine — ```diagram fence JSON → educational SVG illustrations.
 * Covers the playlist-as-a-set canonical example, flow, numberline, the
 * clean fallback (never a black box), escaping, and stripDiagrams.
 */
import { describe, expect, it } from 'vitest';
import { diagramSvg, diagramFallbackSvg, stripDiagrams } from '../diagram';

const FENCE = '```';
const SET_SPEC = JSON.stringify({
  type: 'set',
  title: 'My Playlist (Set A)',
  items: [
    { label: 'Song 1', icon: 'note' },
    { label: 'Song 2', icon: 'note' },
    { label: 'Song 3', icon: 'note' },
    { label: 'Song 4', icon: 'note' },
  ],
  callouts: [
    { label: 'Set', text: 'A collection of unique items.', target: 'container' },
    { label: 'Elements', text: 'The individual items inside the set.', target: 'items' },
  ],
  caption: 'My Playlist = {Song 1, Song 2, Song 3, Song 4}',
});

describe('diagramSvg', () => {
  it('renders the playlist-as-a-set illustration with all teaching labels', () => {
    const svg = diagramSvg(SET_SPEC);
    expect(svg).toContain('<svg');
    expect(svg).toContain('My Playlist (Set A)');
    ['Song 1', 'Song 2', 'Song 3', 'Song 4'].forEach((s) => expect(svg).toContain(s));
    expect(svg).toContain('A collection of unique items');
    expect(svg).toContain('The individual items inside the set');
    expect(svg).toContain('{Song 1, Song 2, Song 3, Song 4}');
    // Accessible: role + alt text built from the spec.
    expect(svg).toContain("role='img'");
    expect(svg).toContain('aria-label');
  });

  it('renders a labeled right triangle (trigonometry) with a formula caption', () => {
    const svg = diagramSvg(
      JSON.stringify({
        type: 'triangle',
        labels: ['Opposite', 'Adjacent', 'Hypotenuse'],
        caption: 'sin θ = Opposite / Hypotenuse',
      }),
    );
    expect(svg).toContain('Opposite');
    expect(svg).toContain('Adjacent');
    expect(svg).toContain('Hypotenuse');
    expect(svg).toContain('sin θ = Opposite / Hypotenuse');
    expect(svg).toContain('polygon');
  });

  it('renders an indexed array (data structures)', () => {
    const svg = diagramSvg(
      JSON.stringify({
        type: 'array',
        title: 'scores',
        cells: [
          { value: '12', index: 0 },
          { value: '7', index: 1 },
          { value: '25', index: 2 },
        ],
        caption: 'Each box holds one value; the number below is its index.',
      }),
    );
    ['12', '7', '25'].forEach((v) => expect(svg).toContain(v));
    expect(svg).toContain('>0<');
    expect(svg).toContain('>2<');
    expect(svg).toContain('index');
  });

  it('renders flow and numberline types', () => {
    const flow = diagramSvg(
      JSON.stringify({ type: 'flow', steps: ['Input', 'Add tops', 'Result'] }),
    );
    expect(flow).toContain('Input');
    expect(flow).toContain('2'); // step numbers
    const line = diagramSvg(
      JSON.stringify({
        type: 'numberline',
        min: 0,
        max: 1,
        marks: [{ at: 0.5, label: '1/2' }],
      }),
    );
    expect(line).toContain('1/2');
  });

  it('escapes hostile spec strings (no raw HTML can inject)', () => {
    const svg = diagramSvg(
      JSON.stringify({
        type: 'set',
        title: '<script>x</script>',
        items: [{ label: '<img onerror=1>' }],
      }),
    );
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('<img');
  });

  it('returns null for invalid JSON or empty specs (caller shows fallback)', () => {
    expect(diagramSvg('{not json')).toBeNull();
    expect(diagramSvg('{}')).toBeNull();
    expect(diagramSvg('[]')).toBeNull();
  });

  it('fallback is a clean styled panel — never a black code block', () => {
    const svg = diagramFallbackSvg('{broken');
    expect(svg).toContain("couldn't be drawn");
    expect(svg).not.toContain('<pre');
  });
});

describe('stripDiagrams', () => {
  it('removes diagram fences but keeps quiz fences and prose', () => {
    const text = `Before.
${FENCE}diagram
{"type":"set"}
${FENCE}
After.
${FENCE}quiz
[{"question":"q"}]
${FENCE}`;
    const out = stripDiagrams(text);
    expect(out).toContain('Before.');
    expect(out).toContain('After.');
    expect(out).not.toContain('"type"');
    expect(out).toContain('quiz');
  });
});
