/**
 * Pose director — pure composition of Sasha's target pose for one frame.
 *
 * Layers are additive, applied in order:
 *   base      anchor fit (position + scale)
 *   + idle    breathe, sway, pointer tracking
 *   + mood    wave | thinking | attentive | celebrate | shake
 *   + voice   TTS-amplitude wobble
 *
 * IMPORTANT: every layer is a whole-model transform. The GLB has no skeleton
 * and no clips; manipulating child nodes pulls the head out of place (see
 * commit 15e26e4). Do not add per-bone or per-mesh motion here.
 */
import type { AnchorFit, ModelMetrics, PoseInput, TargetPose } from './types';

/**
 * Designated final resting offset (in stage world units relative to the
 * responsive hero anchor) where Sasha settles after entrance.
 */
export const SASHA_HERO_FINAL_OFFSET = { x: 0, y: 0, z: 0 } as const;

/**
 * Initial entrance offset calculated relative to SASHA_HERO_FINAL_OFFSET
 * (same horizontal X/Z, vertically above near the upper camera frustum).
 */
export const SASHA_ENTRANCE_START_OFFSET = {
  x: SASHA_HERO_FINAL_OFFSET.x,
  y: SASHA_HERO_FINAL_OFFSET.y + 2.15,
  z: SASHA_HERO_FINAL_OFFSET.z,
} as const;

/** Stage 1 initial pause above the classroom before descent begins (seconds). */
export const SASHA_ENTRANCE_PAUSE = 0.4;

/**
 * Total 4-stage entrance duration in seconds:
 * 0.4s initial pause + ~2.5s slow descent + ~0.8s final deceleration + ~0.5s settling.
 */
export const SASHA_ENTRANCE_DURATION = 4.2;

/**
 * Computes the camera-framing-aware vertical start offset relative to
 * SASHA_HERO_FINAL_OFFSET (wide shot z=6.4 vs three-quarter shot z=5.4 <= 768px).
 */
export function responsiveEntranceStartY(viewportWidth: number): number {
  return viewportWidth <= 768
    ? SASHA_HERO_FINAL_OFFSET.y + 1.85
    : SASHA_ENTRANCE_START_OFFSET.y;
}

/**
 * Computes Sasha's vertical entrance offset across all 4 stages:
 *   - Stage 1 (0..0.4s): stationary initial pause at startY
 *   - Stages 2–4 (0.4..4.2s): smooth-departure, long-deceleration curve
 *     with zero velocity at both ends (zero overshoot, zero bounce, zero snap).
 */
export function entranceOffsetY(
  elapsed: number,
  duration = SASHA_ENTRANCE_DURATION,
  startY = SASHA_ENTRANCE_START_OFFSET.y,
  finalY = SASHA_HERO_FINAL_OFFSET.y,
): number {
  if (duration <= 0 || elapsed >= duration) return finalY;
  if (elapsed <= SASHA_ENTRANCE_PAUSE) return startY;
  const moveDuration = Math.max(0.001, duration - SASHA_ENTRANCE_PAUSE);
  const p = Math.min(1, (elapsed - SASHA_ENTRANCE_PAUSE) / moveDuration);
  const s = p * p * (3 - 2 * p);
  const eased = 1 - Math.pow(1 - s, 2);
  return startY + (finalY - startY) * eased;
}

/** Used when a screen has not registered an anchor yet. */
export const FALLBACK_ANCHOR: AnchorFit = {
  center: { x: 0, y: 0, z: 0 },
  scale: 1,
  visible: true,
};

/** Amplitude below this is treated as silence. */
const AMPLITUDE_FLOOR = 0.02;

export function pose(input: PoseInput, metrics: ModelMetrics): TargetPose {
  const anchor = input.anchor ?? FALLBACK_ANCHOR;
  const t = input.elapsed;
  const still = input.reducedMotion;

  // --- base ---------------------------------------------------------------
  // A gentle scale pulse reads as "alive" without moving the silhouette.
  // All motion frequencies sit on one relaxed tempo (~0.3–2.5 rad/s) so
  // idle, moods and voice all read at the same unhurried pace.
  const pulse = still ? 1 : 1 + Math.sin(t * 1.0) * 0.012;
  const scale = metrics.baseScale * anchor.scale * pulse;

  let x = anchor.center.x;
  let y = anchor.center.y;
  const z = anchor.center.z;
  let rotX = 0;
  let rotY = 0;
  let rotZ = 0;

  if (!still) {
    // --- idle -------------------------------------------------------------
    y += Math.sin(t * 0.9) * 0.04; // breathe — slow, deep
    rotY += Math.sin(t * 0.35) * 0.05; // sway — lazy
    rotY += input.pointer.x * 0.18; // pointer yaw
    rotX += input.pointer.y * 0.04; // whisper of pointer pitch

    // --- mood -------------------------------------------------------------
    switch (input.mood) {
      case 'wave':
        // The greeting "dance": a slow, groovy side-to-side roll.
        rotZ += Math.sin(t * 2.2) * 0.11;
        break;
      case 'thinking':
        rotZ += 0.12 + Math.sin(t * 0.8) * 0.05;
        rotX += 0.18 + Math.max(0, Math.sin(t * 1.6)) * 0.06;
        rotY += Math.sin(t * 0.6) * 0.08;
        y += Math.sin(t * 1.0) * 0.015;
        break;
      case 'attentive':
        rotX += 0.12;
        rotY += input.pointer.x * 0.12;
        y += Math.sin(t * 1.5) * 0.01;
        break;
      case 'celebrate':
        // A buoyant, unhurried hop.
        y += Math.abs(Math.sin(t * 3.2)) * 0.08;
        rotZ += Math.sin(t * 2.0) * 0.06;
        break;
      case 'shake':
        // Still reads as a head-shake, minus the frantic tempo.
        rotY += Math.sin(t * 12) * 0.08;
        break;
      case 'idle':
      case 'talking':
        break;
    }

    // --- voice ------------------------------------------------------------
    const amp = input.amplitude;
    if (amp > AMPLITUDE_FLOOR) {
      rotY += Math.sin(t * 6) * amp * 0.05;
      rotZ += Math.sin(t * 5) * amp * 0.02;
      y += amp * 0.02;
    }
  }

  // Re-centre: the anchor centres the model's bounding box, so subtract the
  // scaled local centre. Done last so it tracks the final scale.
  x -= metrics.center.x * scale;
  y -= metrics.center.y * scale;

  const visible = input.mode !== 'hidden' && anchor.visible;

  return {
    position: { x, y, z: z - metrics.center.z * scale },
    scale,
    rotation: { x: rotX, y: rotY, z: rotZ },
    opacity: visible ? 1 : 0,
  };
}
