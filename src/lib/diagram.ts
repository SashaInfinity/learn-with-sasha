/**
 * Diagram engine — turns a compact JSON "diagram spec" (emitted by the lesson
 * generator inside a ```diagram fence) into a clean, flat, educational SVG
 * illustration. Replaces the old ASCII/code-block diagrams with visuals a
 * beginner can read at a glance.
 *
 * Brand style: light background, rounded corners, orange / light-blue /
 * soft-purple / white palette — never black or terminal-like.
 *
 * Supported types:
 *   set        — a labelled container holding item chips (+ Set/Elements
 *                callouts and a caption formula). The playlist-as-a-set
 *                illustration is the canonical example.
 *   flow       — ordered boxes joined by arrows (procedures, algorithms).
 *   numberline — a labelled number line with marked points.
 *   (other)    — falls back to the generic "set" container layout.
 *
 * All spec strings are escaped before embedding, so the SVG is safe by
 * construction. If the JSON is invalid, callers render a clean styled
 * fallback instead (see markdown.tsx) — never a black code block.
 */

export interface DiagramItem {
  label: string;
  /** note | dot | star | check — anything unknown renders as dot. */
  icon?: string;
}
export interface DiagramCallout {
  label: string;
  text: string;
  /** container | items */
  target?: 'container' | 'items';
}
export interface DiagramSpec {
  type?: string;
  /** triangle: labels for [opposite, adjacent, hypotenuse]. */
  labels?: [string, string, string];
  /** array: cells rendered left→right with index numbers. */
  cells?: { value: string; index?: number | string }[];
  /** Container / diagram title, e.g. "My Playlist (Set A)". */
  title?: string;
  items?: DiagramItem[];
  /** Ordered steps for flow diagrams. */
  steps?: string[];
  /** numberline only. */
  min?: number;
  max?: number;
  /** Marked values with optional labels, e.g. [{ "at": 0.25, "label": "1/4" }] */
  marks?: { at: number; label?: string }[];
  callouts?: DiagramCallout[];
  /** Formula / example line rendered under the illustration. */
  caption?: string;
}

/** Palette — harmonised with the app (orange, white, light blue, soft purple). */
const C = {
  orange: '#FF8A00',
  orangeDeep: '#E86F00',
  orangeSoft: '#FFF1DE',
  blue: '#7FB5E8',
  blueSoft: '#EAF3FC',
  purple: '#B39DDB',
  purpleSoft: '#F1EBF9',
  ink: '#252525',
  muted: '#77839A',
  border: '#F0E2D3',
  white: '#FFFFFF',
};

const FONT = "font-family='Manrope, sans-serif'";

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const clamp = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Small inline icon paths, drawn in a 24×24 box centred at (cx,cy). */
function icon(kind: string | undefined, cx: number, cy: number, color: string): string {
  const t = `translate(${cx - 11} ${cy - 11})`;
  if (kind === 'note') {
    // Music note: eighth-note silhouette.
    return `<g transform='${t}' fill='${color}'>
      <path d='M9 18.5V6l9-2v11.5' stroke='${color}' stroke-width='2' fill='none' stroke-linecap='round' stroke-linejoin='round'/>
      <circle cx='7' cy='18.5' r='3' fill='${color}'/>
      <circle cx='16' cy='15.5' r='2.6' fill='${color}'/>
    </g>`;
  }
  if (kind === 'star') {
    return `<path transform='${t}' fill='${color}' d='M12 3l2.6 5.6 6 .7-4.4 4.1 1.2 5.9L12 16.4l-5.4 2.9 1.2-5.9L3.4 9.3l6-.7z'/>`;
  }
  if (kind === 'check') {
    return `<path transform='${t}' fill='none' stroke='${color}' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round' d='M5 12.5l4.5 4.5L19 7'/>`;
  }
  // dot (default)
  return `<circle cx='${cx}' cy='${cy}' r='4.5' fill='${color}'/>`;
}

function text(
  x: number,
  y: number,
  str: string,
  opts: {
    size?: number;
    weight?: number;
    fill?: string;
    anchor?: 'start' | 'middle' | 'end';
  } = {},
): string {
  const { size = 13, weight = 600, fill = C.ink, anchor = 'middle' } = opts;
  return `<text x='${x}' y='${y}' ${FONT} font-size='${size}' font-weight='${weight}' fill='${fill}' text-anchor='${anchor}'>${esc(str)}</text>`;
}

/** One item chip (white, rounded, subtle shadow) centred at (cx, cy). */
function itemChip(item: DiagramItem, cx: number, cy: number, accent: string): string {
  const w = 116;
  const h = 44;
  const x = cx - w / 2;
  const y = cy - h / 2;
  const label = clamp(item.label ?? '', 10);
  return `
    <g>
      <rect x='${x + 2}' y='${y + 3}' width='${w}' height='${h}' rx='12' fill='rgba(37,37,37,0.08)'/>
      <rect x='${x}' y='${y}' width='${w}' height='${h}' rx='12' fill='${C.white}' stroke='${C.border}' stroke-width='1.5'/>
      <rect x='${x}' y='${y}' width='6' height='${h}' rx='3' fill='${accent}'/>
      ${icon(item.icon, x + 26, cy, accent)}
      ${text(x + 68, cy + 4.5, label, { size: 13, weight: 700, anchor: 'middle' })}
    </g>`;
}

/**
 * set / generic container — the canonical "playlist as a set" illustration:
 * a large rounded container, item chips inside, Set/Elements callouts with
 * pointer arrows, and the caption formula.
 */
function setSvg(spec: DiagramSpec): string {
  const items = (spec.items ?? []).slice(0, 6);
  const callouts = spec.callouts ?? [];
  const title = clamp(spec.title ?? 'Set', 24);
  const W = 680;
  const calloutRows = callouts.length;
  const H = 132 + 132 + calloutRows * 30 + (spec.caption ? 44 : 8);

  // Container.
  const boxX = 60;
  const boxY = 64;
  const boxW = 560;
  const boxH = 150;
  let s = `
    <rect x='${boxX}' y='${boxY}' width='${boxW}' height='${boxH}' rx='20' fill='${C.blueSoft}' stroke='${C.blue}' stroke-width='2'/>
    ${text(boxX + boxW / 2, boxY + 26, title, { size: 15, weight: 800, fill: C.ink })}`;

  // Items — single row up to 4, two rows beyond.
  const acc = [C.orange, C.purple, C.blue, C.orangeDeep, C.purple, C.blue];
  if (items.length <= 4) {
    const n = Math.max(items.length, 1);
    const gap = boxW / n;
    items.forEach((it, i) => {
      s += itemChip(it, boxX + gap * (i + 0.5), boxY + 92, acc[i % acc.length]);
    });
  } else {
    const colW = boxW / 3;
    items.forEach((it, i) => {
      const row = Math.floor(i / 3);
      const col = i % 3;
      s += itemChip(
        it,
        boxX + colW * (col + 0.5),
        boxY + 66 + row * 58,
        acc[i % acc.length],
      );
    });
  }

  // Callouts with pointer arrows.
  let cy = boxY + boxH + 34;
  callouts.forEach((c) => {
    const target =
      c.target === 'items' ? 'an element (a song chip)' : 'the whole container';
    s += `
      <path d='M ${boxX + 40} ${cy - 16} L ${boxX + 40} ${boxY + boxH + 4}' stroke='${C.muted}' stroke-width='1.5' stroke-dasharray='3 3'/>
      <path d='M ${boxX + 40} ${boxY + boxH + 4} l -4 -7 h 8 z' fill='${C.muted}'/>
      <rect x='${boxX + 58}' y='${cy - 16}' width='${boxW - 58}' height='26' rx='9' fill='${C.purpleSoft}'/>
      ${text(boxX + 72, cy + 2, clamp(c.label ?? '', 12), { size: 12.5, weight: 800, fill: '#6B4FA3', anchor: 'start' })}
      <text x='${boxX + 72 + (clamp(c.label ?? '', 12).length * 7.6 + 14)}' y='${cy + 2}' ${FONT} font-size='12' font-weight='500' fill='${C.ink}' text-anchor='start'>${esc(clamp(c.text ?? '', 64))} <tspan fill='${C.muted}'>(points to ${esc(target)})</tspan></text>`;
    cy += 30;
  });

  if (spec.caption) {
    s += `
      <rect x='${boxX}' y='${cy - 8}' width='${boxW}' height='34' rx='10' fill='${C.orangeSoft}' stroke='#FFD9B0' stroke-width='1.5'/>
      ${text(W / 2, cy + 14, clamp(spec.caption, 58), { size: 13.5, weight: 800, fill: C.orangeDeep })}`;
  }
  return svgWrap(W, H, spec, s);
}

/** flow — ordered steps joined by arrows (2 rows × up to 3 steps). */
function flowSvg(spec: DiagramSpec): string {
  const steps = (spec.steps ?? spec.items?.map((i) => i.label) ?? [])
    .slice(0, 6)
    .map((st) => clamp(String(st), 16));
  const n = Math.max(steps.length, 1);
  const cols = Math.min(n, 3);
  const rows = Math.ceil(n / cols);
  const bw = 178;
  const bh = 56;
  const gapX = 34;
  const W = cols * bw + (cols - 1) * gapX + 48;
  const H = rows * (bh + 44) + 36;
  let s = '';
  steps.forEach((label, i) => {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x = 24 + col * (bw + gapX);
    const y = 24 + row * (bh + 44);
    const accent = i % 2 === 0 ? C.orange : C.purple;
    s += `
      <rect x='${x + 2}' y='${y + 3}' width='${bw}' height='${bh}' rx='14' fill='rgba(37,37,37,0.08)'/>
      <rect x='${x}' y='${y}' width='${bw}' height='${bh}' rx='14' fill='${C.white}' stroke='${accent}' stroke-width='2'/>
      <circle cx='${x + 22}' cy='${y + bh / 2}' r='12' fill='${accent}'/>
      ${text(x + 22, y + bh / 2 + 4.5, String(i + 1), { size: 13, weight: 800, fill: C.white })}
      ${text(x + bw / 2 + 12, y + bh / 2 + 4.5, label, { size: 13, weight: 700 })}`;
    const nextInRow = (i + 1) % cols !== 0 && i + 1 < n;
    if (nextInRow) {
      const ax = x + bw + 5;
      const ay = y + bh / 2;
      s += `<path d='M ${ax} ${ay} h ${gapX - 12}' stroke='${C.muted}' stroke-width='2' stroke-linecap='round'/><path d='M ${ax + gapX - 12} ${ay} l -7 -5 v 10 z' fill='${C.muted}'/>`;
    } else if (i + 1 < n) {
      const ny = y + bh + 44;
      s += `<path d='M ${x + bw / 2} ${y + bh + 6} V ${ny - 12}' stroke='${C.muted}' stroke-width='2' stroke-linecap='round'/><path d='M ${x + bw / 2} ${ny - 8} l -5 -7 h 10 z' fill='${C.muted}'/>`;
    }
  });
  return svgWrap(W, H, spec, s);
}

/** numberline — a labelled line with marked points (fractions, ranges). */
function numberlineSvg(spec: DiagramSpec): string {
  const min = spec.min ?? 0;
  const max = spec.max ?? 1;
  const span = max - min || 1;
  const marks = (spec.marks ?? []).slice(0, 8);
  const W = 640;
  const H = 132;
  const x0 = 56;
  const x1 = W - 40;
  const y = 66;
  let s = `
    <line x1='${x0 - 18}' y1='${y}' x2='${x1 + 18}' y2='${y}' stroke='${C.ink}' stroke-width='2.5' stroke-linecap='round'/>
    <path d='M ${x1 + 18} ${y} l -10 -6 v 12 z' fill='${C.ink}'/>
    ${text(x0 - 24, y + 5, String(min), { size: 12, weight: 700, fill: C.muted })}
    ${text(x1 + 24, y + 5, String(max), { size: 12, weight: 700, fill: C.muted, anchor: 'start' })}`;
  marks.forEach((m, i) => {
    const x = x0 + ((m.at - min) / span) * (x1 - x0);
    const accent = i % 2 === 0 ? C.orange : C.purple;
    s += `
      <line x1='${x}' y1='${y - 10}' x2='${x}' y2='${y + 10}' stroke='${accent}' stroke-width='3' stroke-linecap='round'/>
      <circle cx='${x}' cy='${y}' r='5.5' fill='${C.white}' stroke='${accent}' stroke-width='2.5'/>
      ${m.label ? text(x, y - 20, clamp(m.label, 8), { size: 12.5, weight: 800, fill: accent }) : ''}
      ${m.label ? text(x, y + 26, String(m.at), { size: 11, weight: 600, fill: C.muted }) : ''}`;
  });
  if (spec.title)
    s += text(W / 2, 24, clamp(spec.title, 30), { size: 13, weight: 700, fill: C.muted });
  return svgWrap(W, H, spec, s);
}

/** triangle — a labeled right-angle triangle (trigonometry, geometry). */
function triangleSvg(spec: DiagramSpec): string {
  const [a, b, c] = spec.labels ?? ['Opposite', 'Adjacent', 'Hypotenuse'];
  const W = 620;
  const H = spec.caption ? 300 : 262;
  const p1 = { x: 120, y: 250 };
  const p2 = { x: 470, y: 250 };
  const p3 = { x: 120, y: 60 };
  const mA = { x: (p2.x + p3.x) / 2, y: (p2.y + p3.y) / 2 };
  let s = `
    <polygon points='${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}' fill='${C.blueSoft}' stroke='${C.blue}' stroke-width='2.5' stroke-linejoin='round'/>
    <rect x='${p1.x}' y='${p1.y - 26}' width='26' height='26' fill='none' stroke='${C.muted}' stroke-width='2'/>
    <circle cx='${p2.x}' cy='${p2.y}' r='9' fill='${C.orange}'/>
    <text x='${p2.x - 16}' y='${p2.y - 14}' ${FONT} font-size='13' font-weight='800' fill='${C.orangeDeep}'>θ</text>
    ${text(mA.x + 16, mA.y - 10, clamp(c, 14), { size: 13.5, weight: 800, fill: C.ink })}
    ${text(p1.x - 14, (p1.y + p3.y) / 2, clamp(b, 12), { size: 13.5, weight: 800, fill: C.ink, anchor: 'end' })}
    ${text((p1.x + p2.x) / 2, p1.y + 30, clamp(a, 12), { size: 13.5, weight: 800, fill: C.ink })}`;
  if (spec.title)
    s =
      text(W / 2, 26, clamp(spec.title, 34), { size: 13, weight: 700, fill: C.muted }) +
      s;
  if (spec.caption) {
    s += `
    <rect x='80' y='${H - 44}' width='${W - 160}' height='32' rx='9' fill='${C.orangeSoft}' stroke='#FFD9B0' stroke-width='1.5'/>
    ${text(W / 2, H - 22, clamp(spec.caption, 52), { size: 13, weight: 800, fill: C.orangeDeep })}`;
  }
  return svgWrap(W, H, spec, s);
}

/** array — a row of labeled boxes with index numbers (data structures). */
function arraySvg(spec: DiagramSpec): string {
  const cells = (
    spec.cells ??
    spec.items?.map((i) => ({ value: i.label, index: undefined })) ??
    []
  ).slice(0, 7);
  const n = Math.max(cells.length, 1);
  const bw = 72;
  const gap = 8;
  const W = n * bw + (n - 1) * gap + 56;
  const H = spec.caption ? 150 : 118;
  const x0 = 28;
  let s = '';
  cells.forEach((cell, i) => {
    const x = x0 + i * (bw + gap);
    const accent = i % 2 === 0 ? C.orange : C.purple;
    s += `
      <rect x='${x + 2}' y='57' width='${bw}' height='52' rx='10' fill='rgba(37,37,37,0.08)'/>
      <rect x='${x}' y='54' width='${bw}' height='52' rx='10' fill='${C.white}' stroke='${accent}' stroke-width='2'/>
      ${text(x + bw / 2, 86, clamp(String(cell.value), 6), { size: 16, weight: 800 })}
      ${text(x + bw / 2, 120, String(cell.index ?? i), { size: 11.5, weight: 700, fill: C.muted })}`;
  });
  // Axis label under the row.
  s += text(x0 + (n * bw + (n - 1) * gap) / 2, 136, 'index', {
    size: 10.5,
    weight: 600,
    fill: C.muted,
  });
  if (spec.title)
    s =
      text(W / 2, 26, clamp(spec.title, 34), { size: 13, weight: 700, fill: C.muted }) +
      s;
  if (spec.caption) {
    s += `
    <rect x='20' y='${H - 36}' width='${W - 40}' height='30' rx='9' fill='${C.orangeSoft}' stroke='#FFD9B0' stroke-width='1.5'/>
    ${text(W / 2, H - 15, clamp(spec.caption, 56), { size: 12.5, weight: 800, fill: C.orangeDeep })}`;
  }
  return svgWrap(W, H, spec, s);
}

function svgWrap(W: number, H: number, spec: DiagramSpec, inner: string): string {
  const alt = [
    spec.title ? spec.title : 'Diagram',
    spec.caption,
    (spec.items ?? []).map((i) => i.label).join(', '),
    (spec.callouts ?? []).map((c) => `${c.label}: ${c.text}`).join(' '),
  ]
    .filter(Boolean)
    .join(' — ');
  return `<svg class='lws-diagram-svg' viewBox='0 0 ${W} ${H}' role='img' aria-label='${esc(clamp(alt, 160))}' xmlns='http://www.w3.org/2000/svg'>${inner}</svg>`;
}

/** Validate + render a diagram spec; null when the JSON is unusable (caller
 *  then shows the clean styled fallback — never a black code block). */
export function diagramSvg(raw: string): string | null {
  let spec: DiagramSpec;
  try {
    spec = JSON.parse(raw) as DiagramSpec;
  } catch {
    return null;
  }
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return null;
  if (
    !spec.title &&
    !spec.items?.length &&
    !spec.steps?.length &&
    !spec.marks?.length &&
    !spec.labels &&
    !spec.cells?.length
  )
    return null;
  switch (spec.type) {
    case 'flow':
      return flowSvg(spec);
    case 'numberline':
      return numberlineSvg(spec);
    case 'triangle':
      return triangleSvg(spec);
    case 'array':
      return arraySvg(spec);
    case 'set':
    default:
      return setSvg(spec);
  }
}

/** Human-friendly fallback when the AI's diagram JSON can't be parsed —
 *  a clean annotated panel, not a black terminal box. */
export function diagramFallbackSvg(raw: string): string {
  const shown = clamp(raw.replace(/\s+/g, ' ').trim(), 90);
  return svgWrap(
    680,
    96,
    { title: 'Diagram' },
    `
    <rect x='12' y='12' width='656' height='72' rx='16' fill='${C.white}' stroke='${C.border}' stroke-width='1.5'/>
    <circle cx='44' cy='48' r='14' fill='${C.orangeSoft}'/>
    <path d='M38 48l4 4 8-9' stroke='${C.orangeDeep}' stroke-width='2.4' fill='none' stroke-linecap='round' stroke-linejoin='round'/>
    <text x='70' y='44' ${FONT} font-size='13' font-weight='800' fill='${C.ink}' text-anchor='start'>Diagram couldn't be drawn</text>
    <text x='70' y='64' ${FONT} font-size='11.5' font-weight='500' fill='${C.muted}' text-anchor='start'>${esc(shown)}</text>`,
  );
}

/** Remove ```diagram fences from lesson text before speaking/simplifying. */
export function stripDiagrams(text: string): string {
  return text.replace(/```diagram[\s\S]*?```/g, '').trim();
}
