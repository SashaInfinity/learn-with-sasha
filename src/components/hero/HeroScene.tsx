/**
 * HeroScene (Level 1 Foundation) — Coherent 3D structural classroom behind
 * the original Sasha GLB model (SashaStage at z-index 2).
 *
 * Includes all 9 required structural elements (left/right/rear walls, floor,
 * ceiling, educational board, notice board, desk, bench) in #FF7A00, #E86500,
 * #FFF8F0, #FFFFFF. No particle effects or complex math patterns yet.
 */
import { memo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getViewportTier, type SharedDustUniforms } from './PixelDustSystem';
import { createClassroomEnvironment } from './ClassroomEnvironment';
import { createEducationalBoard } from './EducationalBoard';
import { createNoticeBoard, type NoticeBoardState } from './NoticeBoard';
import { createClassroomFurniture } from './ClassroomFurniture';
import { createNumericalArchitecture } from './NumericalArchitecture';
import { CameraController } from './CameraController';

function WebGLFallback() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none overflow-hidden bg-[#FFF8F0]"
    >
      <svg
        viewBox="0 0 1200 720"
        className="w-full h-full"
        preserveAspectRatio="xMidYMid slice"
      >
        <rect width="1200" height="720" fill="#FFF8F0" />
        <rect x="0" y="0" width="1200" height="460" fill="#FFFFFF" />
        <line x1="0" y1="460" x2="1200" y2="460" stroke="#FF7A00" strokeWidth="4" />
        <rect
          x="330"
          y="100"
          width="540"
          height="260"
          rx="12"
          fill="#FFFFFF"
          stroke="#FF7A00"
          strokeWidth="6"
        />
        <text
          x="600"
          y="235"
          textAnchor="middle"
          fill="#FF7A00"
          fontSize="40"
          fontWeight="800"
          fontFamily="system-ui, sans-serif"
        >
          LEARN WITH SASHA
        </text>
      </svg>
    </div>
  );
}

export interface NoticeBoardControlsHandle {
  prev: () => void;
  next: () => void;
  togglePause: () => void;
}

interface HeroSceneProps {
  heroRef: React.RefObject<HTMLElement | null>;
  noticeControlsRef?: React.MutableRefObject<NoticeBoardControlsHandle | null>;
  onNoticeStateChange?: (state: NoticeBoardState) => void;
}

const HeroScene = memo(function HeroScene({
  heroRef,
  noticeControlsRef,
  onNoticeStateChange,
}: HeroSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const noticeStateCbRef = useRef(onNoticeStateChange);
  noticeStateCbRef.current = onNoticeStateChange;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = Boolean(motionQuery?.matches);

    const tier = getViewportTier(window.innerWidth);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: tier !== 'mobile',
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, tier === 'mobile' ? 1.5 : 2);
    const width = canvas.clientWidth || window.innerWidth;
    const height = Math.max(1, canvas.clientHeight || window.innerHeight);

    renderer.setClearColor(0xfff8f0, 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.shadowMap.enabled = tier !== 'mobile';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xfff8f0, 0.019);

    // Soft ambient + hemisphere room bounce (prevents crushed shadows or washed-out whites)
    const ambientLight = new THREE.AmbientLight(0xfff8f0, 0.18);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xf3dec4, 0.78);
    scene.add(hemiLight);

    // Crisp warm directional key light with high-density soft contact shadows
    const keyLight = new THREE.DirectionalLight(0xfff9f2, 1.28);
    keyLight.position.set(3.8, 7.6, 5.8);
    if (tier !== 'mobile') {
      keyLight.castShadow = true;
      const shadowRes = tier === 'desktop' ? 2048 : 1024;
      keyLight.shadow.mapSize.set(shadowRes, shadowRes);
      keyLight.shadow.camera.near = 1.5;
      keyLight.shadow.camera.far = 22;
      keyLight.shadow.camera.left = -6.8;
      keyLight.shadow.camera.right = 6.8;
      keyLight.shadow.camera.top = 5.4;
      keyLight.shadow.camera.bottom = -3.2;
      keyLight.shadow.bias = -0.0003;
      keyLight.shadow.normalBias = 0.018;
      keyLight.shadow.radius = 2.8;
    }
    scene.add(keyLight);

    // Gentle opposite-side fill light to reveal wall & furniture reliefs
    const fillLight = new THREE.DirectionalLight(0xfff4e8, 0.48);
    fillLight.position.set(-5.2, 3.6, 3.4);
    scene.add(fillLight);

    // Subtle grazing architectural rim light for frame bevels & floor tile joints
    if (tier !== 'mobile') {
      const rimLight = new THREE.DirectionalLight(0xffe9d2, 0.24);
      rimLight.position.set(-3.2, 4.8, -2.5);
      scene.add(rimLight);
    }

    // Controlled warm-orange architectural accent lights (no glare or oversaturation)
    if (tier !== 'mobile') {
      const boardAccent = new THREE.PointLight(0xff9a3c, 0.52, 7.2, 1.8);
      boardAccent.position.set(0, 3.55, -3.9);
      const noticeAccent = new THREE.PointLight(0xffb15e, 0.34, 6.2, 1.8);
      noticeAccent.position.set(5.22, 2.85, -3.9);
      const furnitureAccent = new THREE.PointLight(0xff9d42, 0.36, 6.5, 1.8);
      furnitureAccent.position.set(2.58, 0.25, 1.78);
      scene.add(boardAccent, noticeAccent, furnitureAccent);
    }

    const cameraCtrl = new CameraController(width / height, tier);

    const env = createClassroomEnvironment();
    const board = createEducationalBoard();
    const notice = createNoticeBoard();
    const furniture = createClassroomFurniture();

    const sharedDustUniforms: SharedDustUniforms = {
      uTime: { value: 0 },
      uProgress: { value: reducedMotion ? 1 : 0 },
      uScrollDissolve: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uPixelRatio: { value: dpr },
    };
    const numericalArch = createNumericalArchitecture(sharedDustUniforms, tier);
    furniture.group.add(numericalArch.furniturePoints);

    const showNotice = tier !== 'mobile' && width / height >= 0.95;
    notice.group.visible = showNotice;
    if (tier === 'mobile') {
      furniture.group.position.set(1.9, -1.6, 1.55);
    }

    scene.add(
      env.group,
      board.group,
      notice.group,
      furniture.group,
      numericalArch.roomPoints,
    );

    // Freeze static architectural matrices to avoid per-frame matrix updates
    for (const staticGroup of [env.group, board.group, notice.group]) {
      staticGroup.updateMatrixWorld(true);
      staticGroup.traverse((obj) => {
        obj.matrixAutoUpdate = false;
      });
    }

    let pointerTargetX = 0;
    let pointerTargetY = 0;
    let pointerX = 0;
    let pointerY = 0;
    let scrollTarget = 0;
    let scrollCurrent = 0;
    let inViewport = true;
    let rafId = 0;
    let isRunning = false;

    const updateScroll = () => {
      const heroEl = heroRef.current;
      if (!heroEl) {
        scrollTarget = Math.min(
          1,
          Math.max(0, window.scrollY / Math.max(1, window.innerHeight)),
        );
        return;
      }
      const rect = heroEl.getBoundingClientRect();
      const totalTravel = Math.max(1, rect.height);
      scrollTarget = Math.min(1, Math.max(0, -rect.top / totalTravel));
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerTargetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerTargetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    const onPointerLeave = () => {
      pointerTargetX = 0;
      pointerTargetY = 0;
    };

    const onResize = () => {
      const w = canvas.clientWidth || window.innerWidth;
      const h = Math.max(1, canvas.clientHeight || window.innerHeight);
      const nextTier = getViewportTier(window.innerWidth);
      const nextDpr = Math.min(
        window.devicePixelRatio || 1,
        nextTier === 'mobile' ? 1.5 : 2,
      );
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(w, h, false);
      renderer.shadowMap.enabled = nextTier !== 'mobile';
      notice.group.visible = nextTier !== 'mobile' && w / h >= 0.95;
      furniture.group.position.set(
        nextTier === 'mobile' ? 1.9 : 2.58,
        -1.6,
        nextTier === 'mobile' ? 1.55 : 1.08,
      );
      sharedDustUniforms.uPixelRatio.value = nextDpr;
      cameraCtrl.resize(w / h, nextTier);
      if (reducedMotion) {
        if (notice.group.visible) notice.update(0, true);
        renderer.render(scene, cameraCtrl.instance);
      }
    };

    let lastFrameTime = performance.now();
    let simTime = 0;

    const renderFrame = (dt: number) => {
      if (!reducedMotion) {
        simTime += dt;
      }
      const scrollDamp = 1 - Math.exp(-5.5 * dt);
      const ptrDamp = 1 - Math.exp(-4.5 * dt);
      scrollCurrent += (scrollTarget - scrollCurrent) * scrollDamp;
      pointerX += (pointerTargetX - pointerX) * ptrDamp;
      pointerY += (pointerTargetY - pointerY) * ptrDamp;

      sharedDustUniforms.uTime.value = reducedMotion ? 0 : simTime;
      sharedDustUniforms.uProgress.value = reducedMotion ? 1 : Math.min(1, simTime / 2.2);
      sharedDustUniforms.uScrollDissolve.value = scrollCurrent;
      sharedDustUniforms.uPointer.value.set(pointerX, pointerY);

      if (notice.group.visible) {
        notice.update(dt, reducedMotion);
      }
      cameraCtrl.update(pointerX, pointerY, scrollCurrent, reducedMotion, dt);
      renderer.render(scene, cameraCtrl.instance);
    };

    const tick = (now: number) => {
      if (!isRunning) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) * 0.001));
      lastFrameTime = now;
      renderFrame(dt);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (isRunning || reducedMotion || document.hidden || !inViewport) return;
      isRunning = true;
      lastFrameTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      isRunning = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stopLoop();
        renderFrame(0);
      } else {
        startLoop();
      }
    };

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          inViewport = entries[0]?.isIntersecting ?? true;
          if (inViewport) startLoop();
          else stopLoop();
        },
        { threshold: 0.02 },
      );
      observer.observe(canvas);
    }

    const unsubscribeNotice = notice.subscribe((nextState) => {
      noticeStateCbRef.current?.(nextState);
    });

    if (noticeControlsRef) {
      noticeControlsRef.current = {
        prev: () => {
          notice.prev();
          if (reducedMotion || !isRunning) {
            notice.update(0, reducedMotion);
            renderer.render(scene, cameraCtrl.instance);
          }
        },
        next: () => {
          notice.next();
          if (reducedMotion || !isRunning) {
            notice.update(0, reducedMotion);
            renderer.render(scene, cameraCtrl.instance);
          }
        },
        togglePause: () => {
          notice.togglePause();
          if (reducedMotion || !isRunning) {
            notice.update(0, reducedMotion);
            renderer.render(scene, cameraCtrl.instance);
          }
        },
      };
    }

    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    motionQuery?.addEventListener?.('change', onMotionChange);

    if (reducedMotion) {
      renderFrame(0);
    } else {
      startLoop();
    }

    return () => {
      unsubscribeNotice();
      if (noticeControlsRef) {
        noticeControlsRef.current = null;
      }
      stopLoop();
      observer?.disconnect();
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery?.removeEventListener?.('change', onMotionChange);
      env.dispose();
      board.dispose();
      notice.dispose();
      furniture.dispose();
      numericalArch.dispose();
      renderer.dispose();
    };
  }, [heroRef, noticeControlsRef]);

  if (webglFailed) {
    return <WebGLFallback />;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-0"
    />
  );
});

export default HeroScene;
