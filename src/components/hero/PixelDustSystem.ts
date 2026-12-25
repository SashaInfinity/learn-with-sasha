/**
 * PixelDustSystem — Shared mathematical sprite atlas (0-9, math operators,
 * and solid pixel block), GPU-only morphing ShaderMaterial, and deterministic
 * surface/edge particle samplers.
 *
 * Zero per-frame JS loops over particles: assembly, idle shimmer, pointer
 * turbulence, and scroll-dissolve are all evaluated on the GPU via uniforms.
 */
import * as THREE from 'three';

export type ViewportTier = 'desktop' | 'tablet' | 'mobile';

export interface ParticleSeed {
  start: [number, number, number];
  target: [number, number, number];
  digit: number; // 0..9 digits, 10..14 math symbols, 15 = solid pixel block
  colorType: 0 | 1 | 2; // 0 = #FFFFFF, 1 = #FF7A00, 2 = #FFB15E
  seed: number;
  size: number;
  animMode?: number; // 0=board spiral, 1=wall curve, 2=floor coord, 3=ceiling trail, 4=furniture edge
}

export function getViewportTier(width: number): ViewportTier {
  if (width >= 1024) return 'desktop';
  if (width >= 768) return 'tablet';
  return 'mobile';
}

export function getTierScale(tier: ViewportTier): number {
  if (tier === 'desktop') return 1.0;
  if (tier === 'tablet') return 0.55;
  return 0.3;
}

/** Deterministic PRNG (Mulberry32) for reproducible classroom geometry. */
export function createRng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const ATLAS_GLYPHS = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '+',
  '−',
  '×',
  'π',
  '∑',
];
const EXTRA_SCIENTIFIC_GLYPHS = ['φ', '√', 'θ', '='];

/**
 * Generates a single offscreen <canvas> 4x5 sprite atlas (256x320):
 * cells 0..9 = digits, 10..14 = math operators/symbols (+, −, ×, π, ∑),
 * cell 15 = pixel block, cells 16..19 = scientific symbols (φ, √, θ, =).
 */
export function createDigitAtlas(): THREE.CanvasTexture {
  const cell = 64;
  const cols = 4;
  const rows = 5;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font =
      '700 42px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

    for (let i = 0; i < ATLAS_GLYPHS.length; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = col * cell + cell * 0.5;
      const cy = row * cell + cell * 0.52;
      ctx.fillText(ATLAS_GLYPHS[i], cx, cy);
    }

    // Cell 15: crisp square pixel block
    const bCol = 15 % cols;
    const bRow = Math.floor(15 / cols);
    const pad = 14;
    ctx.fillRect(bCol * cell + pad, bRow * cell + pad, cell - pad * 2, cell - pad * 2);

    // Cells 16..19: additional scientific symbols
    for (let j = 0; j < EXTRA_SCIENTIFIC_GLYPHS.length; j++) {
      const idx = 16 + j;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = col * cell + cell * 0.5;
      const cy = row * cell + cell * 0.52;
      ctx.fillText(EXTRA_SCIENTIFIC_GLYPHS[j], cx, cy);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export interface SharedDustUniforms {
  uTime: { value: number };
  uProgress: { value: number };
  uScrollDissolve: { value: number };
  uPointer: { value: THREE.Vector2 };
  uPixelRatio: { value: number };
}

export function createPixelDustMaterial(
  atlas: THREE.Texture,
  shared: SharedDustUniforms,
  assemblyWindow: [number, number],
  opts: {
    baseOpacity?: number;
    pointScale?: number;
    driftScale?: number;
    fogDensity?: number;
  } = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uAtlas: { value: atlas },
      uTime: shared.uTime,
      uProgress: shared.uProgress,
      uScrollDissolve: shared.uScrollDissolve,
      uPointer: shared.uPointer,
      uPixelRatio: shared.uPixelRatio,
      uAssemblyWindow: { value: new THREE.Vector2(assemblyWindow[0], assemblyWindow[1]) },
      uFogColor: { value: new THREE.Color(0xfff8f0) },
      uFogDensity: { value: opts.fogDensity ?? 0.045 },
      uBaseOpacity: { value: opts.baseOpacity ?? 0.94 },
      uPointScale: { value: opts.pointScale ?? 1.0 },
      uDriftScale: { value: opts.driftScale ?? 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aStartPos;
      attribute vec3 aTargetPos;
      attribute float aDigitIndex;
      attribute float aColorType;
      attribute float aSeed;
      attribute float aSize;
      attribute float aAnimMode;

      uniform float uTime;
      uniform float uProgress;
      uniform float uScrollDissolve;
      uniform vec2 uPointer;
      uniform float uPixelRatio;
      uniform vec2 uAssemblyWindow;
      uniform float uPointScale;
      uniform float uDriftScale;

      varying float vDigit;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vFogDepth;

      void main() {
        float span = max(0.001, uAssemblyWindow.y - uAssemblyWindow.x);
        float stagger = aSeed * 0.22;
        float rawT = clamp((uProgress - uAssemblyWindow.x - stagger * span) / (span * 0.78), 0.0, 1.0);
        float ease = rawT * rawT * (3.0 - 2.0 * rawT);

        // Controlled mathematical motion per architectural system (Phase 10)
        float phase = aSeed * 6.28318;
        vec3 mathMotion = vec3(0.0);
        if (aAnimMode < 0.5) {
          // Mode 0 (Main Board & Noticeboard): Slow Fibonacci spiral arc along outer frame
          float theta = uTime * 0.3 + phase;
          float r = 0.008 * (0.65 + 0.35 * sin(uTime * 0.2 + phase));
          mathMotion = vec3(cos(theta) * r, sin(theta) * r, sin(theta * 0.5) * 0.004);
        } else if (aAnimMode < 1.5) {
          // Mode 1 (Walls): Slow parametric vector-field glide along architectural curves
          float wt = uTime * 0.22 + phase;
          mathMotion = vec3(sin(wt) * 0.024, cos(wt * 1.5) * 0.018, sin(wt) * 0.008);
        } else if (aAnimMode < 2.5) {
          // Mode 2 (Floor): Restrained coordinate intersection pulse
          float pulse = smoothstep(0.5, 1.0, sin(uTime * 0.42 + phase * 2.0));
          mathMotion = vec3(0.0, pulse * 0.012, 0.0);
        } else if (aAnimMode < 3.5) {
          // Mode 3 (Ceiling): Smooth geometric sequence trail along coffer paths
          float ct = uTime * 0.24 + phase;
          mathMotion = vec3(sin(ct) * 0.045, 0.0, cos(ct) * 0.026);
        } else {
          // Mode 4 (Furniture): Subtle edge-following coordinate pulse
          float gate = smoothstep(0.45, 0.95, sin(uTime * 0.24 + phase));
          mathMotion = vec3(sin(uTime * 0.38 + phase) * 0.016 * gate, gate * 0.005, 0.0);
        }

        // Calm-zone damping near Sasha's stance (0, y, 0) to prevent distracting motion
        float sashaDist = length(aTargetPos.xz);
        float calmFactor = smoothstep(0.85, 1.75, sashaDist);

        // Subtle idle numerical harmonic drift
        float idlePhase = uTime * 1.05 + aSeed * 6.28318;
        vec3 idleDrift = (vec3(
          sin(idlePhase) * 0.01,
          cos(idlePhase * 0.85) * 0.012,
          sin(idlePhase * 1.15) * 0.008
        ) * uDriftScale + mathMotion) * ease * (0.35 + 0.65 * calmFactor);

        vec3 worldApprox = mix(aStartPos, aTargetPos, ease) + idleDrift;

        // Subtle pointer turbulence (restrained near Sasha & boards)
        vec2 toPtr = worldApprox.xy - vec2(uPointer.x * 3.8, uPointer.y * 2.2 + 0.4);
        float ptrDist = length(toPtr);
        float ptrForce = smoothstep(2.2, 0.0, ptrDist) * 0.085 * ease * uDriftScale * calmFactor;
        worldApprox.xy += normalize(toPtr + vec2(0.0001)) * ptrForce;

        // Scroll-linked reorganisation along controlled parametric wave paths (no explosion)
        float dSeed = aSeed * 6.28318;
        float dissolve = uScrollDissolve * uScrollDissolve;
        vec3 disperseDir = vec3(
          sin(dSeed * 2.0 + uTime * 0.35) * 0.45,
          0.75 + fract(aSeed * 5.0) * 1.15,
          cos(dSeed) * 0.35
        );
        worldApprox += disperseDir * dissolve;

        vec4 mvPos = modelViewMatrix * vec4(worldApprox, 1.0);
        gl_Position = projectionMatrix * mvPos;

        vFogDepth = -mvPos.z;
        vDigit = aDigitIndex;

        // Strict palette: 0 = #FFFFFF, 1 = #FF7A00, 2 = #FFB15E
        if (aColorType < 0.5) {
          vColor = vec3(1.0, 1.0, 1.0);
        } else if (aColorType < 1.5) {
          vColor = vec3(1.0, 0.4784, 0.0);
        } else {
          vColor = vec3(1.0, 0.6941, 0.3686);
        }

        float shimmerAlpha = 0.86 + 0.14 * sin(uTime * 1.8 + aSeed * 12.0);
        float fadeIn = smoothstep(0.0, 0.25, max(rawT, step(0.999, uProgress)));
        vAlpha = shimmerAlpha * fadeIn * (1.0 - dissolve * 0.78);

        float distScale = 230.0 / max(1.0, -mvPos.z);
        gl_PointSize = clamp(aSize * uPointScale * uPixelRatio * distScale, 2.0, 44.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uBaseOpacity;

      varying float vDigit;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vFogDepth;

      void main() {
        float idx = floor(vDigit + 0.5);
        float col = mod(idx, 4.0);
        float row = floor(idx / 4.0);

        vec2 cellUv = vec2(
          (col + gl_PointCoord.x) / 4.0,
          1.0 - (row + gl_PointCoord.y) / 5.0
        );

        vec4 tex = texture2D(uAtlas, cellUv);
        float alpha = tex.a * vAlpha * uBaseOpacity;
        if (alpha < 0.03) discard;

        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        vec3 finalColor = mix(vColor, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(finalColor, alpha);
      }
    `,
  });
}

export function buildPixelDustGeometry(particles: ParticleSeed[]): THREE.BufferGeometry {
  const count = particles.length;
  const startArr = new Float32Array(count * 3);
  const targetArr = new Float32Array(count * 3);
  const digitArr = new Float32Array(count);
  const colorArr = new Float32Array(count);
  const seedArr = new Float32Array(count);
  const sizeArr = new Float32Array(count);
  const animModeArr = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const p = particles[i];
    const i3 = i * 3;
    startArr[i3] = p.start[0];
    startArr[i3 + 1] = p.start[1];
    startArr[i3 + 2] = p.start[2];

    targetArr[i3] = p.target[0];
    targetArr[i3 + 1] = p.target[1];
    targetArr[i3 + 2] = p.target[2];

    digitArr[i] = p.digit;
    colorArr[i] = p.colorType;
    seedArr[i] = p.seed;
    sizeArr[i] = p.size;
    animModeArr[i] = p.animMode ?? 0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(targetArr, 3));
  geo.setAttribute('aStartPos', new THREE.BufferAttribute(startArr, 3));
  geo.setAttribute('aTargetPos', new THREE.BufferAttribute(targetArr, 3));
  geo.setAttribute('aDigitIndex', new THREE.BufferAttribute(digitArr, 1));
  geo.setAttribute('aColorType', new THREE.BufferAttribute(colorArr, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seedArr, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
  geo.setAttribute('aAnimMode', new THREE.BufferAttribute(animModeArr, 1));
  geo.computeBoundingSphere();
  return geo;
}

function pickGlyph(rand: () => number, blockChance: number): number {
  const r = rand();
  if (r < blockChance) return 15;
  if (r < blockChance + 0.18) return 10 + Math.floor(rand() * 5);
  return Math.floor(rand() * 10);
}

/** Sample particles onto the 6 faces of an axis-aligned box. */
export function sampleBoxParticles(
  out: ParticleSeed[],
  rand: () => number,
  opts: {
    center: [number, number, number];
    size: [number, number, number];
    count: number;
    colorWeights?: [number, number, number];
    particleSize?: number;
    digitBias?: number;
    scatterRadius?: number;
  },
) {
  const [cx, cy, cz] = opts.center;
  const [sx, sy, sz] = opts.size;
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const weights = opts.colorWeights ?? [0.35, 0.45, 0.2];
  const pSize = opts.particleSize ?? 0.34;
  const blockChance = opts.digitBias ?? 0.3;
  const scatter = opts.scatterRadius ?? 6.5;

  for (let i = 0; i < opts.count; i++) {
    const face = Math.floor(rand() * 6);
    const u = (rand() - 0.5) * 2;
    const v = (rand() - 0.5) * 2;
    let x = cx;
    let y = cy;
    let z = cz;

    if (face === 0) {
      x += hx;
      y += u * hy;
      z += v * hz;
    } else if (face === 1) {
      x -= hx;
      y += u * hy;
      z += v * hz;
    } else if (face === 2) {
      y += hy;
      x += u * hx;
      z += v * hz;
    } else if (face === 3) {
      y -= hy;
      x += u * hx;
      z += v * hz;
    } else if (face === 4) {
      z += hz;
      x += u * hx;
      y += v * hy;
    } else {
      z -= hz;
      x += u * hx;
      y += v * hy;
    }

    const rColor = rand();
    const colorType: 0 | 1 | 2 =
      rColor < weights[0] ? 0 : rColor < weights[0] + weights[1] ? 1 : 2;

    out.push({
      start: [
        (rand() - 0.5) * scatter * 2,
        (rand() - 0.5) * scatter + 0.8,
        (rand() - 0.5) * scatter * 1.4 - 1.0,
      ],
      target: [x, y, z],
      digit: pickGlyph(rand, blockChance),
      colorType,
      seed: rand(),
      size: pSize * (0.85 + rand() * 0.35),
    });
  }
}

/** Sample particles along a parametric 3D curve (e.g., spirals, sine waves, Lissajous). */
export function sampleCurveParticles(
  out: ParticleSeed[],
  rand: () => number,
  opts: {
    count: number;
    pointAt: (t: number) => [number, number, number];
    colorWeights?: [number, number, number];
    particleSize?: number;
    jitter?: number;
  },
) {
  const weights = opts.colorWeights ?? [0.2, 0.55, 0.25];
  const pSize = opts.particleSize ?? 0.28;
  const jitter = opts.jitter ?? 0.04;

  for (let i = 0; i < opts.count; i++) {
    const t = i / Math.max(1, opts.count - 1);
    const [tx, ty, tz] = opts.pointAt(t);
    const rColor = rand();
    const colorType: 0 | 1 | 2 =
      rColor < weights[0] ? 0 : rColor < weights[0] + weights[1] ? 1 : 2;

    out.push({
      start: [(rand() - 0.5) * 12, (rand() - 0.5) * 6 + 1.0, (rand() - 0.5) * 9 - 1.0],
      target: [
        tx + (rand() - 0.5) * jitter,
        ty + (rand() - 0.5) * jitter,
        tz + (rand() - 0.5) * jitter,
      ],
      digit: pickGlyph(rand, 0.25),
      colorType,
      seed: rand(),
      size: pSize * (0.85 + rand() * 0.35),
    });
  }
}
