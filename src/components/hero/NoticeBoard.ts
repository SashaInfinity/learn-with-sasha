/**
 * NoticeBoard (Phase 4 — Animated Mathematical Noticeboard)
 *
 * Secondary right-side architectural mathematical display at [5.22, 1.65, -4.98]
 * complementing the main EducationalBoard without competing with it:
 *   Layer 1: Thick beveled outer architectural frame (ExtrudeGeometry)
 *   Layer 2: Secondary deep-orange geometric frame + instanced subdivisions
 *   Layer 3: Thin orange mathematical border with engraved pi & Fibonacci ticks
 *   Layer 4: Recessed low-glare animated display (1024x768) presenting one
 *            primary mathematical concept at a time through a coordinated
 *            5-stage educational timeline:
 *            INTRODUCTION -> CONSTRUCTION -> EXPLANATION -> DISPLAY -> TRANSITION
 *
 * Preserves the physical frame, Sasha, and all other classroom components.
 */
import * as THREE from 'three';

export type NoticeStage =
  'INTRODUCTION' | 'CONSTRUCTION' | 'EXPLANATION' | 'DISPLAY' | 'TRANSITION';

export type NoticeTransitionBehaviour =
  'crossfade-slide' | 'wipe-grid' | 'radial-dissolve';

export interface NoticeAnimationStep {
  id: string;
  label: string;
  start: number;
  end: number;
}

export interface NoticeStageDurations {
  introduction: number;
  construction: number;
  explanation: number;
  display: number;
  transition: number;
}

export interface NoticeConcept {
  id: 'pythagoras' | 'coordinate' | 'fibonacci' | 'trigonometry' | 'algebra';
  indexLabel: string;
  title: string;
  shortTitle: string;
  formula: string;
  secondaryFormula: string;
  annotation: string;
  animationSequence: readonly NoticeAnimationStep[];
  stageDurations: NoticeStageDurations;
  transitionBehaviour: NoticeTransitionBehaviour;
}

export interface NoticeBoardState {
  index: number;
  total: number;
  conceptId: NoticeConcept['id'];
  title: string;
  shortTitle: string;
  stage: NoticeStage;
  paused: boolean;
}

export interface NoticeBoardHandle {
  group: THREE.Group;
  update: (dt: number, reducedMotion: boolean) => void;
  next: () => void;
  prev: () => void;
  setPaused: (paused: boolean) => void;
  togglePause: () => void;
  getState: () => NoticeBoardState;
  subscribe: (listener: (state: NoticeBoardState) => void) => () => void;
  dispose: () => void;
}

const DEFAULT_STAGE_DURATIONS: NoticeStageDurations = {
  introduction: 0.85,
  construction: 4.4,
  explanation: 1.15,
  display: 4.2,
  transition: 0.75,
};

export const NOTICE_CONCEPTS: readonly NoticeConcept[] = [
  {
    id: 'pythagoras',
    indexLabel: '01',
    title: '01 · PYTHAGOREAN THEOREM',
    shortTitle: 'Pythagoras',
    formula: 'a² + b² = c²',
    secondaryFormula: 'A = ½ · a · b',
    annotation:
      'Right triangle: square on hypotenuse c equals sum of squares on legs a, b',
    animationSequence: [
      { id: 'outline', label: '1. Construct right triangle', start: 0.0, end: 0.34 },
      { id: 'labels', label: '2. Label sides a, b, c', start: 0.3, end: 0.56 },
      { id: 'rightAngle', label: '3. Highlight 90° right angle', start: 0.52, end: 0.78 },
      { id: 'formula', label: '4. Derive a² + b² = c²', start: 0.74, end: 1.0 },
    ],
    stageDurations: { ...DEFAULT_STAGE_DURATIONS },
    transitionBehaviour: 'crossfade-slide',
  },
  {
    id: 'coordinate',
    indexLabel: '02',
    title: '02 · COORDINATE GEOMETRY',
    shortTitle: 'Coordinates',
    formula: 'y = x + 1',
    secondaryFormula: 'm = Δy / Δx = 1',
    annotation:
      'Cartesian plane: linear relation traced through (-2, -1), (0, 1), and (2, 3)',
    animationSequence: [
      { id: 'axes', label: '1. Draw X and Y axes', start: 0.0, end: 0.24 },
      { id: 'grid', label: '2. Subdivide coordinate grid', start: 0.2, end: 0.44 },
      { id: 'points', label: '3. Plot ordered pairs', start: 0.4, end: 0.64 },
      { id: 'line', label: '4. Trace connecting line', start: 0.6, end: 0.84 },
      { id: 'labels', label: '5. Label coordinates', start: 0.8, end: 1.0 },
    ],
    stageDurations: { ...DEFAULT_STAGE_DURATIONS },
    transitionBehaviour: 'wipe-grid',
  },
  {
    id: 'fibonacci',
    indexLabel: '03',
    title: '03 · FIBONACCI SEQUENCE',
    shortTitle: 'Fibonacci',
    formula: '1, 1, 2, 3, 5, 8, 13...',
    secondaryFormula: 'Fₙ = Fₙ₋₁ + Fₙ₋₂  (φ ≈ 1.618)',
    annotation: 'Recursive growth forms tiled squares and a golden-ratio spiral',
    animationSequence: [
      { id: 'sequence', label: '1. Reveal number sequence', start: 0.0, end: 0.34 },
      { id: 'squares', label: '2. Build geometric squares', start: 0.3, end: 0.66 },
      { id: 'spiral', label: '3. Trace Fibonacci spiral', start: 0.62, end: 1.0 },
    ],
    stageDurations: { ...DEFAULT_STAGE_DURATIONS },
    transitionBehaviour: 'radial-dissolve',
  },
  {
    id: 'trigonometry',
    indexLabel: '04',
    title: '04 · TRIGONOMETRY',
    shortTitle: 'Trigonometry',
    formula: 'sin²θ + cos²θ = 1',
    secondaryFormula: 'P(θ) = (cos θ, sin θ)',
    annotation:
      'Unit circle (r = 1): angle θ projects onto horizontal cos θ and vertical sin θ',
    animationSequence: [
      { id: 'circle', label: '1. Draw unit circle (r = 1)', start: 0.0, end: 0.26 },
      { id: 'radius', label: '2. Draw radius vector', start: 0.22, end: 0.44 },
      { id: 'angle', label: '3. Highlight angle θ', start: 0.4, end: 0.62 },
      { id: 'projections', label: '4. Project sin θ & cos θ', start: 0.58, end: 0.84 },
      { id: 'labels', label: '5. Label trigonometric ratios', start: 0.8, end: 1.0 },
    ],
    stageDurations: { ...DEFAULT_STAGE_DURATIONS },
    transitionBehaviour: 'crossfade-slide',
  },
  {
    id: 'algebra',
    indexLabel: '05',
    title: '05 · ALGEBRA',
    shortTitle: 'Algebra',
    formula: '2x + 4 = 10',
    secondaryFormula: 'x = 3',
    annotation:
      'Balanced inverse operations preserve equality at every transformation step',
    animationSequence: [
      { id: 'step1', label: '1. Given: 2x + 4 = 10', start: 0.0, end: 0.24 },
      { id: 'step2', label: '2. Subtract 4 from both sides', start: 0.22, end: 0.5 },
      { id: 'step3', label: '3. Simplify to 2x = 6', start: 0.46, end: 0.74 },
      { id: 'step4', label: '4. Divide by 2 → x = 3', start: 0.7, end: 1.0 },
    ],
    stageDurations: { ...DEFAULT_STAGE_DURATIONS, construction: 4.8 },
    transitionBehaviour: 'wipe-grid',
  },
];

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function stepProgress(
  constructionProgress: number,
  steps: readonly NoticeAnimationStep[],
  id: string,
): number {
  const found = steps.find((s) => s.id === id);
  if (!found) return 1;
  const span = Math.max(0.001, found.end - found.start);
  return easeOutCubic((constructionProgress - found.start) / span);
}

function drawPartialPolyline(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<[number, number]>,
  progress: number,
  closed = false,
) {
  const p = clamp01(progress);
  if (p <= 0 || points.length < 2) return;

  const pts = closed ? [...points, points[0]] : points;
  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dy = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    totalLen += len;
  }
  if (totalLen <= 0) return;

  let remaining = totalLen * p;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (remaining <= 0) break;
    if (remaining >= segLen) {
      ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
      remaining -= segLen;
    } else {
      const ratio = remaining / segLen;
      const nx = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * ratio;
      const ny = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * ratio;
      ctx.lineTo(nx, ny);
      remaining = 0;
    }
  }
  ctx.stroke();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawPythagorasDiagram(
  ctx: CanvasRenderingContext2D,
  concept: NoticeConcept,
  cProg: number,
) {
  const outlineP = stepProgress(cProg, concept.animationSequence, 'outline');
  const labelsP = stepProgress(cProg, concept.animationSequence, 'labels');
  const rightAngleP = stepProgress(cProg, concept.animationSequence, 'rightAngle');

  // Triangle vertices centered optically inside diagram box [56..552, 196..626]
  const A: [number, number] = [148, 540]; // left acute
  const B: [number, number] = [452, 540]; // right angle
  const C: [number, number] = [452, 260]; // top acute

  // Subtle geometric fill once outline completes
  if (outlineP > 0.75) {
    ctx.save();
    ctx.globalAlpha = clamp01((outlineP - 0.75) / 0.25) * 0.08;
    ctx.fillStyle = '#FF7A00';
    ctx.beginPath();
    ctx.moveTo(A[0], A[1]);
    ctx.lineTo(B[0], B[1]);
    ctx.lineTo(C[0], C[1]);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Right-angle square highlight
  if (rightAngleP > 0) {
    ctx.save();
    const sq = 38;
    ctx.globalAlpha = rightAngleP;
    ctx.fillStyle = 'rgba(255, 122, 0, 0.22)';
    ctx.fillRect(B[0] - sq, B[1] - sq, sq, sq);
    ctx.strokeStyle = '#E86500';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(B[0] - sq, B[1]);
    ctx.lineTo(B[0] - sq, B[1] - sq);
    ctx.lineTo(B[0], B[1] - sq);
    ctx.stroke();

    ctx.fillStyle = '#E86500';
    ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('90°', B[0] - sq - 10, B[1] - 8);
    ctx.restore();
  }

  // Triangle outline
  ctx.save();
  ctx.strokeStyle = '#FF7A00';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawPartialPolyline(ctx, [A, B, C], outlineP, true);
  ctx.restore();

  // Side labels a, b, c
  if (labelsP > 0) {
    ctx.save();
    ctx.globalAlpha = labelsP;
    ctx.fillStyle = '#2A1F17';
    ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Base a
    ctx.fillText('a', (A[0] + B[0]) * 0.5, B[1] + 32);
    // Height b
    ctx.fillText('b', B[0] + 30, (B[1] + C[1]) * 0.5);
    // Hypotenuse c
    ctx.fillStyle = '#E86500';
    ctx.fillText('c', (A[0] + C[0]) * 0.5 - 26, (A[1] + C[1]) * 0.5 - 22);
    ctx.restore();
  }
}

function drawCoordinateDiagram(
  ctx: CanvasRenderingContext2D,
  concept: NoticeConcept,
  cProg: number,
) {
  const axesP = stepProgress(cProg, concept.animationSequence, 'axes');
  const gridP = stepProgress(cProg, concept.animationSequence, 'grid');
  const pointsP = stepProgress(cProg, concept.animationSequence, 'points');
  const lineP = stepProgress(cProg, concept.animationSequence, 'line');
  const labelsP = stepProgress(cProg, concept.animationSequence, 'labels');

  const ox = 304;
  const oy = 416;
  const unit = 54;
  const xMin = ox - 3.5 * unit;
  const xMax = ox + 3.5 * unit;
  const yMin = oy - 3.2 * unit;
  const yMax = oy + 3.0 * unit;

  // Grid lines
  if (gridP > 0) {
    ctx.save();
    ctx.strokeStyle = '#EAEAEA';
    ctx.lineWidth = 2;
    ctx.globalAlpha = gridP;
    for (let gx = -3; gx <= 3; gx++) {
      if (gx === 0) continue;
      const px = ox + gx * unit;
      ctx.beginPath();
      ctx.moveTo(px, yMin);
      ctx.lineTo(px, yMin + (yMax - yMin) * gridP);
      ctx.stroke();
    }
    for (let gy = -2; gy <= 3; gy++) {
      if (gy === 0) continue;
      const py = oy - gy * unit;
      ctx.beginPath();
      ctx.moveTo(xMin, py);
      ctx.lineTo(xMin + (xMax - xMin) * gridP, py);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Axes with arrowheads & tick marks
  if (axesP > 0) {
    ctx.save();
    ctx.strokeStyle = '#4A382B';
    ctx.fillStyle = '#4A382B';
    ctx.lineWidth = 3.5;
    const xEnd = xMin + (xMax - xMin) * axesP;
    const yEnd = yMax - (yMax - yMin) * axesP;
    // X axis
    ctx.beginPath();
    ctx.moveTo(xMin, oy);
    ctx.lineTo(xEnd, oy);
    ctx.stroke();
    // Y axis
    ctx.beginPath();
    ctx.moveTo(ox, yMax);
    ctx.lineTo(ox, yEnd);
    ctx.stroke();

    if (axesP > 0.85) {
      ctx.globalAlpha = clamp01((axesP - 0.85) / 0.15);
      // Arrowheads
      ctx.beginPath();
      ctx.moveTo(xMax + 8, oy);
      ctx.lineTo(xMax - 4, oy - 6);
      ctx.lineTo(xMax - 4, oy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ox, yMin - 8);
      ctx.lineTo(ox - 6, yMin + 4);
      ctx.lineTo(ox + 6, yMin + 4);
      ctx.closePath();
      ctx.fill();

      ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('X', xMax + 14, oy);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('Y', ox, yMin - 12);
    }
    ctx.restore();
  }

  // Line y = x + 1 bounded strictly inside grid [xMin..xMax, yMin..yMax]
  const lStart: [number, number] = [ox + -3.0 * unit, oy - -2.0 * unit];
  const lEnd: [number, number] = [ox + 2.2 * unit, oy - 3.2 * unit];
  if (lineP > 0) {
    ctx.save();
    ctx.strokeStyle = '#FF7A00';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    drawPartialPolyline(ctx, [lStart, lEnd], lineP, false);
    ctx.restore();
  }

  // Points (-2,-1), (0,1), (2,3)
  const coords: ReadonlyArray<{
    x: number;
    y: number;
    text: string;
    dx: number;
    dy: number;
  }> = [
    { x: -2, y: -1, text: '(−2, −1)', dx: 0, dy: 28 },
    { x: 0, y: 1, text: '(0, 1)', dx: 50, dy: 14 },
    { x: 2, y: 3, text: '(2, 3)', dx: 0, dy: -24 },
  ];

  if (pointsP > 0) {
    ctx.save();
    coords.forEach((pt, idx) => {
      const localP = clamp01((pointsP - idx * 0.22) / 0.45);
      if (localP <= 0) return;
      const px = ox + pt.x * unit;
      const py = oy - pt.y * unit;
      ctx.globalAlpha = localP;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#E86500';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(px, py, 9 * localP, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (labelsP > 0) {
        ctx.globalAlpha = labelsP;
        ctx.fillStyle = '#2A1F17';
        ctx.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pt.text, px + pt.dx, py + pt.dy);
      }
    });
    ctx.restore();
  }
}

function drawFibonacciDiagram(
  ctx: CanvasRenderingContext2D,
  concept: NoticeConcept,
  cProg: number,
) {
  const seqP = stepProgress(cProg, concept.animationSequence, 'sequence');
  const sqP = stepProgress(cProg, concept.animationSequence, 'squares');
  const spiralP = stepProgress(cProg, concept.animationSequence, 'spiral');

  // Top strip inside diagram area: progressive sequence 1, 1, 2, 3, 5, 8, 13...
  const terms = ['1', '1', '2', '3', '5', '8', '13', '...'];
  if (seqP > 0) {
    ctx.save();
    ctx.font = '800 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const startX = 122;
    const stepX = 52;
    for (let i = 0; i < terms.length; i++) {
      const tp = clamp01((seqP - i * 0.09) / 0.28);
      if (tp <= 0) continue;
      ctx.globalAlpha = tp;
      const bx = startX + i * stepX;
      const by = 224;
      ctx.fillStyle = i % 2 === 0 ? '#FFF8F0' : '#FFFFFF';
      ctx.strokeStyle = '#FFB15E';
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, bx - 22, by - 22, 44, 44, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = i >= 4 ? '#E86500' : '#2A1F17';
      ctx.fillText(terms[i], bx, by + 1);
    }
    ctx.restore();
  }

  // Exact Golden / Fibonacci tiling centered in diagram box [56..552, 196..626]
  const u = 26;
  const originX = 135;
  const originY = 308;
  // Classic 1, 1, 2, 3, 5, 8 tiling layout inside 13u x 8u rectangle
  const tiles: ReadonlyArray<{
    x: number;
    y: number;
    size: number;
    label: string;
    arcCx: number;
    arcCy: number;
    a0: number;
    a1: number;
  }> = [
    // 1x1 (top-right of inner 2x3 block)
    { x: 2, y: 1, size: 1, label: '1', arcCx: 2, arcCy: 2, a0: -Math.PI / 2, a1: 0 },
    // 1x1 (below first 1x1)
    { x: 2, y: 2, size: 1, label: '1', arcCx: 2, arcCy: 2, a0: 0, a1: Math.PI / 2 },
    // 2x2 (left of the two 1x1s)
    { x: 0, y: 1, size: 2, label: '2', arcCx: 2, arcCy: 1, a0: Math.PI / 2, a1: Math.PI },
    // 3x3 (above the 2x2 + 1x1s)
    {
      x: 0,
      y: -2,
      size: 3,
      label: '3',
      arcCx: 3,
      arcCy: 1,
      a0: Math.PI,
      a1: Math.PI * 1.5,
    },
    // 5x5 (to the right of the 3x5 block)
    { x: 3, y: -2, size: 5, label: '5', arcCx: 3, arcCy: 3, a0: -Math.PI / 2, a1: 0 },
    // 8x8 (below/right? Instead place 8x8 cleanly to the right or shift origin)
  ];

  // Shift tiling so 8x8 + 5x5 fit cleanly inside 13u x 8u:
  // Left 8x8 at (0,0), top-right 5x5 at (8,0), bottom-right 3x3 at (10,5), 2x2 at (8,6)...
  // Let's use the exact 13u x 8u spiral starting at center-right:
  const tilingRects: ReadonlyArray<{
    gx: number;
    gy: number;
    s: number;
    label: string;
    cx: number;
    cy: number;
    a0: number;
    a1: number;
  }> = [
    { gx: 9, gy: 5, s: 1, label: '1', cx: 10, cy: 6, a0: Math.PI, a1: Math.PI * 1.5 },
    { gx: 9, gy: 6, s: 1, label: '1', cx: 10, cy: 6, a0: Math.PI / 2, a1: Math.PI },
    { gx: 10, gy: 5, s: 2, label: '2', cx: 10, cy: 5, a0: 0, a1: Math.PI / 2 },
    { gx: 8, gy: 5, s: 3, label: '3', cx: 10, cy: 5, a0: Math.PI / 2, a1: Math.PI }, // Wait: 8..11 width 3, y=5..8 -> keep non-overlapping!
  ];
  void tiles;
  void tilingRects;

  // Clean non-overlapping 13 x 8 Fibonacci rectangle:
  // 8x8: x=0..8, y=0..8
  // 5x5: x=8..13, y=0..5
  // 3x3: x=10..13, y=5..8
  // 2x2: x=8..10, y=6..8
  // 1x1: x=8..9, y=5..6
  // 1x1: x=9..10, y=5..6
  const exactSquares = [
    { x: 9, y: 5, s: 1, label: '1', cx: 9, cy: 6, a0: -Math.PI / 2, a1: 0 },
    { x: 8, y: 5, s: 1, label: '1', cx: 9, cy: 6, a0: Math.PI, a1: Math.PI * 1.5 },
    { x: 8, y: 6, s: 2, label: '2', cx: 10, cy: 6, a0: Math.PI / 2, a1: Math.PI },
    { x: 10, y: 5, s: 3, label: '3', cx: 10, cy: 5, a0: 0, a1: Math.PI / 2 },
    { x: 8, y: 0, s: 5, label: '5', cx: 8, cy: 5, a0: -Math.PI / 2, a1: 0 },
    { x: 0, y: 0, s: 8, label: '8', cx: 8, cy: 8, a0: Math.PI, a1: Math.PI * 1.5 },
  ];

  if (sqP > 0) {
    ctx.save();
    exactSquares.forEach((sq, idx) => {
      const localP = clamp01((sqP - idx * 0.12) / 0.35);
      if (localP <= 0) return;
      ctx.globalAlpha = localP;
      const rx = originX + sq.x * u;
      const ry = originY + sq.y * u;
      const rw = sq.s * u;
      ctx.fillStyle = idx % 2 === 0 ? '#FFF8F0' : '#FFFFFF';
      ctx.strokeStyle = '#FFB15E';
      ctx.lineWidth = 3;
      ctx.fillRect(rx, ry, rw, rw);
      ctx.strokeRect(rx, ry, rw, rw);

      if (sq.s >= 2) {
        ctx.fillStyle = '#4A382B';
        ctx.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sq.label, rx + rw * 0.5, ry + rw * 0.5);
      }
    });
    ctx.restore();
  }

  // Fibonacci spiral traced smoothly across all 6 arcs
  if (spiralP > 0) {
    ctx.save();
    ctx.strokeStyle = '#E86500';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    const count = exactSquares.length;
    const scaled = spiralP * count;
    for (let i = 0; i < count; i++) {
      const segP = clamp01(scaled - i);
      if (segP <= 0) break;
      const sq = exactSquares[i];
      ctx.beginPath();
      ctx.arc(
        originX + sq.cx * u,
        originY + sq.cy * u,
        sq.s * u,
        sq.a0,
        sq.a0 + (sq.a1 - sq.a0) * segP,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawTrigonometryDiagram(
  ctx: CanvasRenderingContext2D,
  concept: NoticeConcept,
  cProg: number,
) {
  const circleP = stepProgress(cProg, concept.animationSequence, 'circle');
  const radiusP = stepProgress(cProg, concept.animationSequence, 'radius');
  const angleP = stepProgress(cProg, concept.animationSequence, 'angle');
  const projP = stepProgress(cProg, concept.animationSequence, 'projections');
  const labelsP = stepProgress(cProg, concept.animationSequence, 'labels');

  const cx = 296;
  const cy = 412;
  const r = 148;
  const theta = (40 * Math.PI) / 180; // 40 degrees for clear cos/sin separation
  const px = cx + Math.cos(theta) * r;
  const py = cy - Math.sin(theta) * r;

  // Faint axes + Unit circle outline
  if (circleP > 0) {
    ctx.save();
    ctx.globalAlpha = circleP;
    ctx.strokeStyle = '#D9D9D9';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - r - 28, cy);
    ctx.lineTo(cx + r + 28, cy);
    ctx.moveTo(cx, cy - r - 28);
    ctx.lineTo(cx, cy + r + 28);
    ctx.stroke();

    ctx.strokeStyle = '#FF7A00';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2 * circleP);
    ctx.stroke();
    ctx.restore();
  }

  // Angle sector highlight
  if (angleP > 0) {
    ctx.save();
    ctx.globalAlpha = angleP;
    ctx.fillStyle = 'rgba(255, 122, 0, 0.18)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 46, 0, -theta * angleP, true);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#E86500';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, -theta * angleP, true);
    ctx.stroke();
    ctx.restore();
  }

  // Projections: cos(theta) horizontal + sin(theta) vertical
  if (projP > 0) {
    ctx.save();
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    // cos theta along X axis
    ctx.strokeStyle = '#2A1F17';
    drawPartialPolyline(
      ctx,
      [
        [cx, cy],
        [px, cy],
      ],
      projP,
      false,
    );
    // sin theta vertical
    ctx.strokeStyle = '#E86500';
    drawPartialPolyline(
      ctx,
      [
        [px, cy],
        [px, py],
      ],
      projP,
      false,
    );
    // Right-angle marker at (px, cy)
    if (projP > 0.85) {
      ctx.globalAlpha = clamp01((projP - 0.85) / 0.15);
      ctx.strokeStyle = '#4A382B';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px - 14, cy - 14, 14, 14);
    }
    ctx.restore();
  }

  // Radius vector
  if (radiusP > 0) {
    ctx.save();
    ctx.strokeStyle = '#FF7A00';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    drawPartialPolyline(
      ctx,
      [
        [cx, cy],
        [px, py],
      ],
      radiusP,
      false,
    );
    if (radiusP > 0.8) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#E86500';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(px, py, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Labels
  if (labelsP > 0) {
    ctx.save();
    ctx.globalAlpha = labelsP;
    ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#E86500';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('θ', cx + 54, cy - 22);
    ctx.fillText('r = 1', (cx + px) * 0.5 - 38, (cy + py) * 0.5 - 22);
    ctx.fillText('sin θ', px + 14, (cy + py) * 0.5);
    ctx.fillStyle = '#2A1F17';
    ctx.textAlign = 'center';
    ctx.fillText('cos θ', (cx + px) * 0.5, cy + 26);
    ctx.restore();
  }
}

function drawAlgebraDiagram(
  ctx: CanvasRenderingContext2D,
  concept: NoticeConcept,
  cProg: number,
) {
  const rows = [
    {
      id: 'step1',
      eq: '2x + 4 = 10',
      note: 'Initial equation',
      highlight: false,
    },
    {
      id: 'step2',
      eq: '2x + 4 − 4 = 10 − 4',
      note: 'Subtract 4 from both sides',
      highlight: false,
    },
    {
      id: 'step3',
      eq: '2x = 6',
      note: 'Simplify both sides',
      highlight: false,
    },
    {
      id: 'step4',
      eq: 'x = 3',
      note: 'Divide both sides by 2',
      highlight: true,
    },
  ];

  ctx.save();
  rows.forEach((row, idx) => {
    const p = stepProgress(cProg, concept.animationSequence, row.id);
    if (p <= 0) return;
    const rx = 68;
    const ry = 212 + idx * 96;
    const rw = 472;
    const rh = 78;
    const slideY = (1 - p) * 14;

    ctx.globalAlpha = p;
    ctx.fillStyle = row.highlight ? '#FFF0DF' : '#FFF8F0';
    ctx.strokeStyle = row.highlight ? '#FF7A00' : '#FFB15E';
    ctx.lineWidth = row.highlight ? 3.5 : 2;
    drawRoundedRect(ctx, rx, ry + slideY, rw, rh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = row.highlight ? '#E86500' : '#2A1F17';
    ctx.font = '800 28px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.eq, rx + 22, ry + slideY + 30);

    ctx.fillStyle = '#5C4738';
    ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(row.note, rx + 22, ry + slideY + 58);
  });
  ctx.restore();
}

function drawConceptDiagram(
  ctx: CanvasRenderingContext2D,
  concept: NoticeConcept,
  constructionProgress: number,
) {
  switch (concept.id) {
    case 'pythagoras':
      drawPythagorasDiagram(ctx, concept, constructionProgress);
      break;
    case 'coordinate':
      drawCoordinateDiagram(ctx, concept, constructionProgress);
      break;
    case 'fibonacci':
      drawFibonacciDiagram(ctx, concept, constructionProgress);
      break;
    case 'trigonometry':
      drawTrigonometryDiagram(ctx, concept, constructionProgress);
      break;
    case 'algebra':
      drawAlgebraDiagram(ctx, concept, constructionProgress);
      break;
  }
}

function fitMonospaceText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  weight: number,
  maxPx: number,
  minPx: number,
) {
  let size = maxPx;
  while (size > minPx) {
    ctx.font = `${weight} ${size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  ctx.font = `${weight} ${size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(text, x, y);
}

function renderNoticeCanvasFrame(
  ctx: CanvasRenderingContext2D,
  concept: NoticeConcept,
  conceptIndex: number,
  totalConcepts: number,
  stage: NoticeStage,
  stageProgress: number,
) {
  const w = 1178;
  const h = 768;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#FFF8F0';
  ctx.fillRect(0, 0, w, h);

  // Fine background grid
  ctx.strokeStyle = '#EAEAEA';
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Header strip
  ctx.fillStyle = '#FF7A00';
  ctx.fillRect(28, 24, w - 56, 62);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MATHEMATICAL NOTICEBOARD', 50, 55);

  ctx.textAlign = 'right';
  ctx.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `${String(conceptIndex + 1).padStart(2, '0')} / ${String(totalConcepts).padStart(2, '0')} · ${stage}`,
    w - 50,
    55,
  );

  // Compute per-stage opacities and construction progress
  let cardAlpha = 1;
  let slideOffset = 0;
  let constructionProgress = 1;
  let explanationAlpha = 1;

  if (stage === 'INTRODUCTION') {
    const e = easeOutCubic(stageProgress);
    cardAlpha = e;
    slideOffset = (1 - e) * 16;
    constructionProgress = 0;
    explanationAlpha = 0;
  } else if (stage === 'CONSTRUCTION') {
    cardAlpha = 1;
    constructionProgress = clamp01(stageProgress);
    explanationAlpha = clamp01((stageProgress - 0.72) / 0.28);
  } else if (stage === 'EXPLANATION') {
    cardAlpha = 1;
    constructionProgress = 1;
    explanationAlpha = easeOutCubic(stageProgress);
  } else if (stage === 'DISPLAY') {
    cardAlpha = 1;
    constructionProgress = 1;
    explanationAlpha = 1;
  } else {
    // TRANSITION out
    const e = easeInOutCubic(stageProgress);
    cardAlpha = 1 - e;
    if (concept.transitionBehaviour === 'crossfade-slide') {
      slideOffset = -e * 18;
    } else if (concept.transitionBehaviour === 'radial-dissolve') {
      slideOffset = e * 6;
    }
    constructionProgress = 1;
    explanationAlpha = 1 - e;
  }

  // Stable outer concept surface frame (stationary layout container)
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#FFB15E';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 28, 104, w - 56, h - 130, 14);
  ctx.fill();
  ctx.stroke();

  // Clip animated child content strictly inside the stable card frame
  ctx.save();
  drawRoundedRect(ctx, 28, 104, w - 56, h - 130, 14);
  ctx.clip();

  ctx.save();
  ctx.globalAlpha = clamp01(cardAlpha);
  ctx.translate(0, slideOffset);

  // Concept Title
  ctx.fillStyle = '#E86500';
  ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(concept.title, 56, 148);

  // Subtle divider under title
  ctx.strokeStyle = '#EAEAEA';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(56, 176);
  ctx.lineTo(w - 56, 176);
  ctx.stroke();

  // Subtle instrument bay border around the diagram container
  ctx.save();
  ctx.strokeStyle = '#EFE6DC';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 56, 196, 496, 430, 10);
  ctx.stroke();
  ctx.restore();

  // Left/Center Diagram clipped strictly to its [56..552, 196..626] container
  ctx.save();
  ctx.beginPath();
  ctx.rect(56, 196, 496, 430);
  ctx.clip();
  drawConceptDiagram(ctx, concept, constructionProgress);
  ctx.restore();

  // Right-hand Formula & Active Step Panel
  const fx = 576;
  const fw = 546;
  ctx.save();
  ctx.globalAlpha = clamp01(cardAlpha * Math.max(0.18, explanationAlpha));
  ctx.fillStyle = '#FFF8F0';
  ctx.strokeStyle = '#FFB15E';
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, fx, 210, fw, 270, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#E86500';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('KEY RELATIONSHIP', fx + 26, 246);

  ctx.fillStyle = '#2A1F17';
  fitMonospaceText(
    ctx,
    concept.formula,
    fx + 26,
    326,
    fw - 52,
    800,
    concept.formula.length > 16 ? 34 : 44,
    22,
  );

  ctx.fillStyle = '#FF7A00';
  fitMonospaceText(ctx, concept.secondaryFormula, fx + 26, 404, fw - 52, 700, 24, 16);
  ctx.restore();

  // Active construction step caption
  const activeStep =
    concept.animationSequence.find(
      (s) => constructionProgress >= s.start && constructionProgress <= s.end,
    ) ?? concept.animationSequence[concept.animationSequence.length - 1];

  ctx.fillStyle = '#5C4738';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  fitMonospaceText(
    ctx,
    stage === 'DISPLAY' ? 'Concept complete · Ready for next' : activeStep.label,
    fx,
    522,
    fw,
    700,
    19,
    14,
  );

  // Subtle step progress bar
  ctx.fillStyle = '#EAEAEA';
  drawRoundedRect(ctx, fx, 550, fw, 10, 5);
  ctx.fill();
  ctx.fillStyle = '#FF7A00';
  drawRoundedRect(ctx, fx, 550, Math.max(10, fw * constructionProgress), 10, 5);
  ctx.fill();

  // Bottom Explanatory Annotation aligned to shared 56..1122 inner card grid
  ctx.save();
  ctx.globalAlpha = clamp01(cardAlpha * Math.max(0.25, explanationAlpha));
  ctx.fillStyle = '#FFF8F0';
  ctx.fillRect(56, 646, w - 112, 68);
  ctx.fillStyle = '#FF7A00';
  ctx.fillRect(56, 646, 6, 68);
  ctx.fillStyle = '#2A1F17';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  fitMonospaceText(ctx, concept.annotation, 78, 680, w - 156, 600, 21, 15);
  ctx.restore();

  ctx.restore();

  // Wipe-grid transition overlay clipped inside the stable card frame
  if (stage === 'TRANSITION' && concept.transitionBehaviour === 'wipe-grid') {
    const e = easeInOutCubic(stageProgress);
    ctx.fillStyle = `rgba(255, 248, 240, ${e * 0.85})`;
    ctx.fillRect(28, 104, (w - 56) * e, h - 130);
  }

  ctx.restore();
}

function makeFrameShape(outerW: number, outerH: number, innerW: number, innerH: number) {
  const shape = new THREE.Shape();
  const ow = outerW * 0.5;
  const oh = outerH * 0.5;
  shape.moveTo(-ow, -oh);
  shape.lineTo(ow, -oh);
  shape.lineTo(ow, oh);
  shape.lineTo(-ow, oh);
  shape.closePath();

  const hole = new THREE.Path();
  const iw = innerW * 0.5;
  const ih = innerH * 0.5;
  hole.moveTo(-iw, -ih);
  hole.lineTo(iw, -ih);
  hole.lineTo(iw, ih);
  hole.lineTo(-iw, ih);
  hole.closePath();
  shape.holes.push(hole);
  return shape;
}

function createNoticeHorizontalRuler(): THREE.CanvasTexture {
  const w = 512;
  const h = 48;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#FF7A00';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#E86500';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    ctx.strokeStyle = '#FFFFFF';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const ticks = 16;
    const labels = ['0', 'π/2', 'π', '3π/2', '2π'];
    for (let i = 0; i <= ticks; i++) {
      const x = 24 + (i / ticks) * (w - 48);
      const isMajor = i % 4 === 0;
      const len = isMajor ? 13 : 6;
      ctx.lineWidth = isMajor ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, len);
      ctx.moveTo(x, h);
      ctx.lineTo(x, h - len);
      ctx.stroke();
      if (isMajor) {
        ctx.fillText(labels[i / 4] ?? '', x, h * 0.52);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createNoticeVerticalRuler(): THREE.CanvasTexture {
  const w = 48;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#FF7A00';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#E86500';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    ctx.strokeStyle = '#FFFFFF';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const fib = ['13', '8', '5', '3', '2', '1', '1'];
    for (let i = 0; i < fib.length; i++) {
      const y = 24 + (i / (fib.length - 1)) * (h - 48);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(10, y);
      ctx.moveTo(w, y);
      ctx.lineTo(w - 10, y);
      ctx.stroke();
      ctx.fillText(fib[i], w * 0.5, y);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function resolveStageAtTime(
  concept: NoticeConcept,
  elapsed: number,
): { stage: NoticeStage; progress: number; totalDuration: number } {
  const d = concept.stageDurations;
  const totalDuration =
    d.introduction + d.construction + d.explanation + d.display + d.transition;

  let t = elapsed;
  if (t < d.introduction) {
    return { stage: 'INTRODUCTION', progress: t / d.introduction, totalDuration };
  }
  t -= d.introduction;
  if (t < d.construction) {
    return { stage: 'CONSTRUCTION', progress: t / d.construction, totalDuration };
  }
  t -= d.construction;
  if (t < d.explanation) {
    return { stage: 'EXPLANATION', progress: t / d.explanation, totalDuration };
  }
  t -= d.explanation;
  if (t < d.display) {
    return { stage: 'DISPLAY', progress: t / d.display, totalDuration };
  }
  t -= d.display;
  return {
    stage: 'TRANSITION',
    progress: clamp01(t / d.transition),
    totalDuration,
  };
}

export function createNoticeBoard(): NoticeBoardHandle {
  const group = new THREE.Group();
  // Centered cleanly inside the lower right rear wall bay ([3.965, 6.475] x [0.675, 2.562])
  // with flush rear wall mount at z = -5.20
  group.position.set(5.22, 1.62, -5.0);
  group.scale.setScalar(0.9);

  const disposables: Array<{ dispose: () => void }> = [];

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.05,
  });
  const deepOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xe86500,
    roughness: 0.32,
    metalness: 0.48,
  });
  const primaryOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xff7a00,
    roughness: 0.34,
    metalness: 0.36,
  });
  const highlightOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xffb15e,
    roughness: 0.38,
    metalness: 0.28,
  });
  disposables.push(whiteMat, deepOrangeMat, primaryOrangeMat, highlightOrangeMat);

  // Layer 1: Beveled outer architectural frame
  const l1W = 2.36;
  const l1H = 1.72;
  const l1Geo = new THREE.ExtrudeGeometry(makeFrameShape(l1W, l1H, 2.08, 1.44), {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.024,
    bevelSegments: 2,
  });
  const layer1 = new THREE.Mesh(l1Geo, whiteMat);
  layer1.position.z = -0.02;
  layer1.castShadow = true;
  layer1.receiveShadow = true;
  group.add(layer1);
  disposables.push(l1Geo);

  // Layer 2: Secondary deep-orange geometric frame + instanced subdivisions
  const l2Geo = new THREE.ExtrudeGeometry(makeFrameShape(2.12, 1.48, 1.94, 1.3), {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  const layer2 = new THREE.Mesh(l2Geo, deepOrangeMat);
  layer2.position.z = -0.035;
  layer2.castShadow = true;
  group.add(layer2);
  disposables.push(l2Geo);

  const ribGeo = new THREE.BoxGeometry(0.026, 0.085, 0.03);
  const hCount = 9;
  const vCount = 5;
  const ribInstanced = new THREE.InstancedMesh(
    ribGeo,
    highlightOrangeMat,
    hCount * 2 + vCount * 2,
  );
  const dummy = new THREE.Object3D();
  let rIdx = 0;
  for (let i = 0; i < hCount; i++) {
    const x = -0.86 + (i / (hCount - 1)) * 1.72;
    for (const ySign of [-1, 1]) {
      dummy.position.set(x, ySign * 0.695, 0.025);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(i % 2 === 0 ? 1.3 : 1.0, 1.0, 1.0);
      dummy.updateMatrix();
      ribInstanced.setMatrixAt(rIdx++, dummy.matrix);
    }
  }
  for (let i = 0; i < vCount; i++) {
    const y = -0.5 + (i / (vCount - 1)) * 1.0;
    for (const xSign of [-1, 1]) {
      dummy.position.set(xSign * 1.015, y, 0.025);
      dummy.rotation.set(0, 0, Math.PI * 0.5);
      dummy.scale.set(i % 2 === 0 ? 1.3 : 1.0, 1.0, 1.0);
      dummy.updateMatrix();
      ribInstanced.setMatrixAt(rIdx++, dummy.matrix);
    }
  }
  ribInstanced.instanceMatrix.needsUpdate = true;
  group.add(ribInstanced);
  disposables.push(ribGeo);

  // Layer 3: Thin orange mathematical border with engraved pi & Fibonacci ticks
  const hRulerTex = createNoticeHorizontalRuler();
  const vRulerTex = createNoticeVerticalRuler();
  const hRulerMat = new THREE.MeshStandardMaterial({
    map: hRulerTex,
    roughness: 0.42,
    metalness: 0.14,
  });
  const vRulerMat = new THREE.MeshStandardMaterial({
    map: vRulerTex,
    roughness: 0.42,
    metalness: 0.14,
  });
  const topStripGeo = new THREE.BoxGeometry(1.96, 0.075, 0.025);
  const sideStripGeo = new THREE.BoxGeometry(0.075, 1.18, 0.025);

  const topStrip = new THREE.Mesh(topStripGeo, hRulerMat);
  topStrip.position.set(0, 0.627, -0.036);
  const botStrip = new THREE.Mesh(topStripGeo, hRulerMat);
  botStrip.position.set(0, -0.627, -0.036);
  const leftStrip = new THREE.Mesh(sideStripGeo, vRulerMat);
  leftStrip.position.set(-0.942, 0, -0.036);
  const rightStrip = new THREE.Mesh(sideStripGeo, vRulerMat);
  rightStrip.position.set(0.942, 0, -0.036);
  group.add(topStrip, botStrip, leftStrip, rightStrip);
  disposables.push(hRulerTex, vRulerTex, hRulerMat, vRulerMat, topStripGeo, sideStripGeo);

  // Layer 4: Recessed low-glare animated display canvas (1178x768 matching 1.81x1.18 inner opening)
  const displayCanvas = document.createElement('canvas');
  displayCanvas.width = 1178;
  displayCanvas.height = 768;
  const displayCtx = displayCanvas.getContext('2d');
  const displayTex = new THREE.CanvasTexture(displayCanvas);
  displayTex.colorSpace = THREE.SRGBColorSpace;
  displayTex.minFilter = THREE.LinearMipmapLinearFilter;
  displayTex.magFilter = THREE.LinearFilter;
  displayTex.generateMipmaps = true;
  displayTex.anisotropy = 8;

  const displayGeo = new THREE.PlaneGeometry(1.81, 1.18);
  const displayMat = new THREE.MeshStandardMaterial({
    map: displayTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const displayMesh = new THREE.Mesh(displayGeo, displayMat);
  displayMesh.position.z = -0.055;
  displayMesh.receiveShadow = true;

  // Rear wall-mount chassis connecting board flush to rear wall (z = -5.2)
  const mountGeo = new THREE.BoxGeometry(2.34, 1.7, 0.14);
  const mountMesh = new THREE.Mesh(mountGeo, whiteMat);
  mountMesh.position.z = -0.15;
  mountMesh.castShadow = true;
  mountMesh.receiveShadow = true;

  group.add(displayMesh, mountMesh);
  disposables.push(displayTex, displayGeo, displayMat, mountGeo);

  // Detailed corner brackets, deep-orange caps + precision hex bolts
  const bracketGeo = new THREE.BoxGeometry(0.22, 0.22, 0.13);
  const capGeo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
  const boltGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.03, 6);
  for (const cx of [-l1W * 0.5 + 0.09, l1W * 0.5 - 0.09]) {
    for (const cy of [-l1H * 0.5 + 0.09, l1H * 0.5 - 0.09]) {
      const bracket = new THREE.Mesh(bracketGeo, primaryOrangeMat);
      bracket.position.set(cx, cy, 0.025);
      const cap = new THREE.Mesh(capGeo, deepOrangeMat);
      cap.position.set(cx, cy, 0.028);
      const bolt = new THREE.Mesh(boltGeo, whiteMat);
      bolt.rotation.x = Math.PI * 0.5;
      bolt.position.set(cx, cy, 0.105);
      group.add(bracket, cap, bolt);
    }
  }

  // Lower architectural ledge
  const ledgeGeo = new THREE.BoxGeometry(1.6, 0.035, 0.12);
  const ledge = new THREE.Mesh(ledgeGeo, whiteMat);
  ledge.position.set(0, -l1H * 0.5 - 0.02, 0.06);
  ledge.castShadow = true;
  ledge.receiveShadow = true;
  group.add(ledge);

  disposables.push(bracketGeo, capGeo, boltGeo, ledgeGeo);

  // Coordinated single-timeline animation controller
  let conceptIndex = 0;
  let stageElapsed = 0;
  let paused = false;
  let dirty = true;
  let paintAccumulator = 0;
  let lastStage: NoticeStage = 'INTRODUCTION';
  const listeners = new Set<(state: NoticeBoardState) => void>();

  const getState = (): NoticeBoardState => {
    const c = NOTICE_CONCEPTS[conceptIndex];
    return {
      index: conceptIndex,
      total: NOTICE_CONCEPTS.length,
      conceptId: c.id,
      title: c.title,
      shortTitle: c.shortTitle,
      stage: lastStage,
      paused,
    };
  };

  const emitState = () => {
    const snapshot = getState();
    listeners.forEach((fn) => fn(snapshot));
  };

  const drawCurrent = (reducedMotion: boolean) => {
    if (!displayCtx) return;
    const concept = NOTICE_CONCEPTS[conceptIndex];
    const resolved = reducedMotion
      ? { stage: 'DISPLAY' as NoticeStage, progress: 1 }
      : resolveStageAtTime(concept, stageElapsed);

    if (resolved.stage !== lastStage) {
      lastStage = resolved.stage;
    }

    renderNoticeCanvasFrame(
      displayCtx,
      concept,
      conceptIndex,
      NOTICE_CONCEPTS.length,
      resolved.stage,
      resolved.progress,
    );
    displayTex.needsUpdate = true;
    dirty = false;
  };

  const jumpToConcept = (nextIdx: number) => {
    const total = NOTICE_CONCEPTS.length;
    conceptIndex = ((nextIdx % total) + total) % total;
    const d = NOTICE_CONCEPTS[conceptIndex].stageDurations;
    // Start cleanly at INTRODUCTION when playing, or DISPLAY when paused
    stageElapsed = paused ? d.introduction + d.construction + d.explanation : 0;
    paintAccumulator = 0;
    lastStage = paused ? 'DISPLAY' : 'INTRODUCTION';
    dirty = true;
    emitState();
  };

  // Initial synchronous render
  drawCurrent(false);

  return {
    group,
    update: (dt: number, reducedMotion: boolean) => {
      if (reducedMotion) {
        if (dirty) drawCurrent(true);
        return;
      }

      if (!paused) {
        stageElapsed += dt;
        const concept = NOTICE_CONCEPTS[conceptIndex];
        const { stage, totalDuration } = resolveStageAtTime(concept, stageElapsed);

        if (stageElapsed >= totalDuration) {
          stageElapsed -= totalDuration;
          conceptIndex = (conceptIndex + 1) % NOTICE_CONCEPTS.length;
          paintAccumulator = 0;
          lastStage = 'INTRODUCTION';
          dirty = true;
          emitState();
        } else if (stage !== 'DISPLAY') {
          paintAccumulator += dt;
          if (paintAccumulator >= 1 / 30) {
            paintAccumulator = 0;
            dirty = true;
          }
        } else if (lastStage !== 'DISPLAY') {
          dirty = true;
        }
      }

      if (dirty) {
        drawCurrent(false);
      }
    },
    next: () => jumpToConcept(conceptIndex + 1),
    prev: () => jumpToConcept(conceptIndex - 1),
    setPaused: (nextPaused: boolean) => {
      if (paused === nextPaused) return;
      paused = nextPaused;
      dirty = true;
      emitState();
    },
    togglePause: () => {
      paused = !paused;
      dirty = true;
      emitState();
    },
    getState,
    subscribe: (listener) => {
      listeners.add(listener);
      listener(getState());
      return () => {
        listeners.delete(listener);
      };
    },
    dispose: () => {
      listeners.clear();
      disposables.forEach((d) => d.dispose());
    },
  };
}
