/**
 * SashaStage — the one and only Sasha.
 *
 * A thin wrapper: it owns the canvas, the rAF loop and the eased interpolation
 * between frames. All decisions (where she sits, how she moves, which camera
 * shot) come from the pure modules in src/stage/.
 *
 * Mounted once in AppShell and never unmounted, so navigating between
 * Landing / Auth / Chat glides the same model between anchors.
 */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createStage } from '../stage/renderer';
import { loadSashaModel, setModelOpacity } from '../stage/loadModel';
import { detectTier, prefersReducedMotion } from '../stage/quality';
import { activeAnchorRect, activeAnchorOptions } from '../stage/anchorRegistry';
import {
  rectCenterToNdc,
  rectVisible,
  fitScale,
  anchorToWorld,
  worldPerPixel,
} from '../stage/anchors';
import {
  entranceOffsetY,
  pose,
  responsiveEntranceStartY,
  SASHA_ENTRANCE_DURATION,
  SASHA_HERO_FINAL_OFFSET,
} from '../stage/poseDirector';
import { SHOTS, shotFor, withDrift } from '../stage/cameraDirector';
import type { AnchorFit, ModelMetrics, StageMode } from '../stage/types';
import { getVoiceAmplitude } from '../context/VoiceContext';
import type { SashaMood } from '../context/VoiceContext';
import SashaFallback from './SashaFallback';

export type { StageMode };

interface SashaStageProps {
  mode: StageMode;
  mood?: SashaMood;
}

/** Metrics used before the model resolves, so the first frames are sane. */
const PLACEHOLDER_METRICS: ModelMetrics = {
  center: { x: 0, y: 0, z: 0 },
  size: { x: 1, y: 1, z: 1 },
  baseScale: 1,
};

export default function SashaStage({ mode, mood = 'idle' }: SashaStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // The render loop reads mode/mood through refs so prop changes re-target the
  // running loop instead of rebuilding the WebGL context.
  const modeRef = useRef<StageMode>(mode);
  const moodRef = useRef<SashaMood>(mood);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const tier = detectTier();
    const reducedMotion = prefersReducedMotion();
    const created = createStage(canvas, tier);
    if (!created) {
      setFailed(true);
      return;
    }
    // Re-bound after the guard: `frame` is a hoisted function declaration, so
    // TypeScript will not carry the narrowing of `created` into it.
    const stage = created;

    let model: THREE.Object3D | null = null;
    let metrics = PLACEHOLDER_METRICS;

    // Dedicated parent transform for the cinematic vertical entrance descent.
    // Owned exclusively by the time-based entrance timeline so pose() / curPos
    // never compete for the same transform.
    const startY = reducedMotion
      ? SASHA_HERO_FINAL_OFFSET.y
      : responsiveEntranceStartY(window.innerWidth);
    const entranceGroup = new THREE.Group();
    entranceGroup.position.set(
      SASHA_HERO_FINAL_OFFSET.x,
      startY,
      SASHA_HERO_FINAL_OFFSET.z,
    );
    stage.scene.add(entranceGroup);
    let entranceElapsed = 0;
    let entranceDone = reducedMotion;

    // Frame timing via performance.now — THREE.Clock is deprecated in
    // favor of THREE.Timer; this gives identical semantics (real elapsed
    // time + clamped delta) without the deprecation warning.
    const startedAt = performance.now();
    let lastFrame = performance.now();
    let animId = 0;
    let disposed = false;

    void loadSashaModel()
      .then((loaded) => {
        if (disposed) return;
        model = loaded.object;
        metrics = loaded.metrics;
        setModelOpacity(model, 0);
        // Re-seed pose interpolation with true model metrics so there is no
        // one-frame scale/position flash at the final destination.
        seeded = false;
        entranceGroup.add(model);
      })
      .catch((err) => {
        console.warn('SashaStage: model failed to load', err);
        if (!disposed) setFailed(true);
      });

    // Pointer tracking, smoothed in the loop.
    let pointerX = 0;
    let pointerY = 0;
    let targetPointerX = 0;
    let targetPointerY = 0;
    const onPointerMove = (e: MouseEvent) => {
      targetPointerX = (e.clientX / window.innerWidth) * 2 - 1;
      targetPointerY = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('mousemove', onPointerMove);

    // Eased pose state carried across frames.
    const curPos = new THREE.Vector3();
    const curScale = new THREE.Vector3(1, 1, 1);
    let curRotX = 0;
    let curRotY = 0;
    let curRotZ = 0;
    let curOpacity = 0;
    let seeded = false;

    const camPos = new THREE.Vector3().copy(stage.camera.position);
    const camTarget = new THREE.Vector3(0, 0.6, 0);

    function frame() {
      animId = requestAnimationFrame(frame);
      const now = performance.now();
      const delta = Math.min((now - lastFrame) / 1000, 0.05);
      lastFrame = now;
      const elapsed = (now - startedAt) / 1000;

      pointerX += (targetPointerX - pointerX) * 0.05;
      pointerY += (targetPointerY - pointerY) * 0.05;

      // --- resolve the active anchor into world space ---------------------
      const currentMode = modeRef.current;
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      const rect = activeAnchorRect();
      let anchor: AnchorFit | null = null;
      if (rect) {
        const ndc = rectCenterToNdc(rect, viewport);
        const center = anchorToWorld(stage.camera, ndc.x, ndc.y);
        const wpp = worldPerPixel(stage.camera, viewport.height);
        const scale = fitScale(
          rect,
          metrics.size.y * metrics.baseScale,
          metrics.size.x * metrics.baseScale,
          wpp,
          activeAnchorOptions(),
        );
        anchor = { center, scale, visible: rectVisible(rect, viewport) };
      }

      const target = pose(
        {
          mode: currentMode,
          mood: moodRef.current,
          elapsed,
          pointer: { x: pointerX, y: pointerY },
          anchor,
          amplitude: getVoiceAmplitude(),
          reducedMotion,
        },
        metrics,
      );

      // Seed on the first pose so the model doesn't fly in from the origin,
      // and snap the camera to its first shot so there is no camera fly-in.
      if (!seeded) {
        curPos.set(target.position.x, target.position.y, target.position.z);
        curScale.setScalar(target.scale);
        const firstShot = withDrift(
          SHOTS[shotFor(currentMode, viewport.width)],
          elapsed,
          reducedMotion,
        );
        camPos.set(firstShot.position.x, firstShot.position.y, firstShot.position.z);
        camTarget.set(firstShot.target.x, firstShot.target.y, firstShot.target.z);
        seeded = true;
      }

      // Ease toward targets at a relaxed tempo (≈3/s): quick enough to feel
      // responsive, slow enough that every motion — idle, moods, voice —
      // reads smooth and natural rather than snappy.
      const easeK = Math.min(delta * 3, 1);
      curPos.lerp(
        new THREE.Vector3(target.position.x, target.position.y, target.position.z),
        easeK,
      );
      curScale.lerp(new THREE.Vector3(target.scale, target.scale, target.scale), easeK);
      curRotX += (target.rotation.x - curRotX) * easeK;
      curRotY += (target.rotation.y - curRotY) * easeK;
      curRotZ += (target.rotation.z - curRotZ) * easeK;
      curOpacity += (target.opacity - curOpacity) * easeK;

      if (model) {
        if (!entranceDone) {
          if (currentMode !== 'hero' || reducedMotion) {
            entranceDone = true;
            entranceGroup.position.set(
              SASHA_HERO_FINAL_OFFSET.x,
              SASHA_HERO_FINAL_OFFSET.y,
              SASHA_HERO_FINAL_OFFSET.z,
            );
          } else {
            entranceElapsed += delta;
            entranceGroup.position.y = entranceOffsetY(
              entranceElapsed,
              SASHA_ENTRANCE_DURATION,
              responsiveEntranceStartY(viewport.width),
              SASHA_HERO_FINAL_OFFSET.y,
            );
            if (entranceElapsed >= SASHA_ENTRANCE_DURATION) {
              entranceDone = true;
              entranceGroup.position.set(
                SASHA_HERO_FINAL_OFFSET.x,
                SASHA_HERO_FINAL_OFFSET.y,
                SASHA_HERO_FINAL_OFFSET.z,
              );
            }
          }
        }
        model.position.copy(curPos);
        model.scale.copy(curScale);
        model.rotation.set(curRotX, curRotY, curRotZ);
        setModelOpacity(model, curOpacity);
      }

      stage.setGroundOpacity(
        (reducedMotion ? 0.05 : 0.05 + Math.sin(elapsed * 1.0) * 0.02) * curOpacity,
      );

      // --- camera ---------------------------------------------------------
      const shot = withDrift(
        SHOTS[shotFor(currentMode, viewport.width)],
        elapsed,
        reducedMotion,
      );
      camPos.lerp(
        new THREE.Vector3(shot.position.x, shot.position.y, shot.position.z),
        easeK * 0.6,
      );
      camTarget.lerp(
        new THREE.Vector3(shot.target.x, shot.target.y, shot.target.z),
        easeK * 0.6,
      );
      stage.camera.position.copy(camPos);
      stage.camera.lookAt(camTarget);

      // --- clip stage drawing to the anchor's rect ------------------------
      // The canvas is a full-viewport overlay (fixed, z-index 2) so it paints
      // above non-positioned app chrome — the toolbar, the message list, the
      // composer. The model is FITTED to its dock, but the entrance descent,
      // celebrate/pointer sweeps and the landing dust ring all extend past
      // the dock box; on narrow screens the dock sits right below the
      // composer, so that overshoot landed ON the message box. A scissor
      // rect around the (padded) anchor makes it impossible for ANY stage
      // pixel to render outside Sasha's own box. setScissor takes CSS
      // pixels (the renderer scales by its pixel ratio), y flipped.
      if (rect && anchor?.visible) {
        const pad = Math.max(14, Math.min(rect.width, rect.height) * 0.16);
        const scissorY = Math.max(0, viewport.height - (rect.top + rect.height) - pad);
        // Keep the upper frustum unclipped while Sasha is at his above-classroom start offset
        // (and below the 64px top navbar so he never overlaps navigation).
        const navClearance = currentMode === 'hero' ? 68 : 0;
        const scissorH =
          !entranceDone && currentMode === 'hero' && !reducedMotion
            ? Math.max(0, viewport.height - navClearance - scissorY)
            : rect.height + pad * 2;
        stage.renderer.setScissorTest(true);
        stage.renderer.setScissor(
          rect.left - pad,
          scissorY,
          rect.width + pad * 2,
          scissorH,
        );
        stage.renderer.render(stage.scene, stage.camera);
      } else {
        // No anchor on screen: clear the overlay (autoClear is scoped to the
        // scissor region, so stale pixels would otherwise persist forever).
        stage.renderer.setScissorTest(false);
        stage.renderer.clear();
      }
    }

    // Pause the loop in background tabs — the old implementation ran forever.
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(animId);
      } else {
        lastFrame = performance.now(); // discard the gap so nothing jumps
        animId = requestAnimationFrame(frame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onResize = () => stage.resize(window.innerWidth, window.innerHeight);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);

    frame();

    return () => {
      disposed = true;
      cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      entranceGroup.clear();
      stage.scene.remove(entranceGroup);
      stage.dispose();
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          zIndex: 2,
          pointerEvents: 'none',
        }}
      />
      <SashaFallback visible={failed} />
    </>
  );
}
