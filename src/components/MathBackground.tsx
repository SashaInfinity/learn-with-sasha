/**
 * MathBackground — Procedural Three.js / WebGL mathematical particle engine.
 *
 * Renders a single fixed, full-bleed orange-and-white <canvas> behind the DOM
 * (pointer-events: none, z-index: 0). Zero external .glb/.gltf assets.
 *
 * Morphs smoothly between four mathematical formations as the user scrolls:
 *   0.00 (Hero)       — Logarithmic spiral / galaxy particle field
 *   0.35 (How)        — Parametric sine-wave topology grid
 *   0.70 (Topics)     — 3D Lissajous harmonic knot
 *   1.00 (About/CTA)  — Parametric (3,5) torus knot + geodesic wireframe
 *
 * Isolated via React.memo so parent UI re-renders never interrupt the 60fps loop.
 */
import { memo, useEffect, useRef } from 'react';
import * as THREE from 'three';

const DESKTOP_COUNT = 3200;
const MOBILE_COUNT = 1400;
const TAU = Math.PI * 2;

/** Deterministic PRNG (Mulberry32) so formations are crisp and reproducible. */
function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

interface Formations {
  spiral: Float32Array;
  wave: Float32Array;
  lissajous: Float32Array;
  torusKnot: Float32Array;
  colors: Float32Array;
}

/** Precompute all target coordinate buffers once — zero per-frame allocations. */
function buildFormations(count: number): Formations {
  const rand = mulberry32(20261218);
  const len = count * 3;
  const spiral = new Float32Array(len);
  const wave = new Float32Array(len);
  const lissajous = new Float32Array(len);
  const torusKnot = new Float32Array(len);
  const colors = new Float32Array(len);

  const gridSide = Math.ceil(Math.sqrt(count));

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const u = i / count;

    // 1. Logarithmic spiral / galaxy field (Hero)
    const arm = i % 3;
    const theta = u * TAU * 4.5 + (arm * TAU) / 3;
    const radius = 0.35 + Math.pow(u, 0.72) * 5.2;
    const spread = (rand() - 0.5) * (0.45 + u * 0.7);
    spiral[idx] = Math.cos(theta) * radius + spread;
    spiral[idx + 1] = (rand() - 0.5) * (1.2 - u * 0.7) + Math.sin(theta * 2) * 0.18;
    spiral[idx + 2] = Math.sin(theta) * radius + (rand() - 0.5) * 0.5;

    // 2. Parametric sine-wave topology grid (Mid-section 1)
    const gx = (i % gridSide) / (gridSide - 1) - 0.5;
    const gz = Math.floor(i / gridSide) / (gridSide - 1) - 0.5;
    const wx = gx * 9.5;
    const wz = gz * 9.5;
    wave[idx] = wx;
    wave[idx + 1] = Math.sin(wx * 0.85) * Math.cos(wz * 0.85) * 1.15 - 0.3;
    wave[idx + 2] = wz;

    // 3. 3D Lissajous harmonic knot (Mid-section 2)
    const lt = u * TAU * 6;
    const halo = (rand() - 0.5) * 0.28;
    lissajous[idx] = Math.sin(3 * lt + Math.PI * 0.25) * 3.4 + halo;
    lissajous[idx + 1] = Math.sin(4 * lt) * 2.1 + (rand() - 0.5) * 0.28;
    lissajous[idx + 2] = Math.sin(5 * lt + Math.PI * 0.5) * 3.0 + (rand() - 0.5) * 0.28;

    // 4. Parametric (3, 5) torus knot field (Closing CTA)
    const kt = u * TAU * 3;
    const rKnot = 2.4 + 0.85 * Math.cos(5 * kt);
    const tube = (rand() - 0.5) * 0.34;
    torusKnot[idx] = rKnot * Math.cos(3 * kt) + tube;
    torusKnot[idx + 1] = 0.95 * Math.sin(5 * kt) + (rand() - 0.5) * 0.34;
    torusKnot[idx + 2] = rKnot * Math.sin(3 * kt) + (rand() - 0.5) * 0.34;

    // Orange-and-white palette gradient (#FF6B00 -> #FF8C42 -> soft warm tint)
    const mix = rand();
    if (mix < 0.78) {
      // #FF6B00 (1.0, 0.42, 0.0) to #FF8C42 (1.0, 0.549, 0.259)
      const t = rand();
      colors[idx] = 1.0;
      colors[idx + 1] = 0.42 + t * 0.13;
      colors[idx + 2] = t * 0.26;
    } else {
      // Soft orange-tinted highlight particles for depth contrast against white
      colors[idx] = 1.0;
      colors[idx + 1] = 0.72 + rand() * 0.16;
      colors[idx + 2] = 0.52 + rand() * 0.24;
    }
  }

  return { spiral, wave, lissajous, torusKnot, colors };
}

/** Sample morphed position into `out` based on normalized scroll [0, 1]. */
function blendFormations(
  f: Formations,
  progress: number,
  out: Float32Array,
  count: number,
) {
  let a: Float32Array;
  let b: Float32Array;
  let t: number;

  if (progress < 0.35) {
    a = f.spiral;
    b = f.wave;
    t = progress / 0.35;
  } else if (progress < 0.7) {
    a = f.wave;
    b = f.lissajous;
    t = (progress - 0.35) / 0.35;
  } else {
    a = f.lissajous;
    b = f.torusKnot;
    t = (progress - 0.7) / 0.3;
  }

  // Smoothstep easing for weightless morphing
  const k = t * t * (3 - 2 * t);
  const inv = 1 - k;
  const len = count * 3;
  for (let i = 0; i < len; i++) {
    out[i] = a[i] * inv + b[i] * k;
  }
}

const MathBackground = memo(function MathBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      // Graceful no-op when WebGL is unavailable (e.g. headless/jsdom tests).
      return;
    }

    renderer.setClearColor(0xffffff, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xffffff, 0.068);

    const camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      60,
    );
    camera.position.set(0, 1.4, 8.6);

    const count = window.innerWidth < 768 ? MOBILE_COUNT : DESKTOP_COUNT;
    const formations = buildFormations(count);
    const positions = new Float32Array(formations.spiral);

    const pointsGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    pointsGeo.setAttribute('position', posAttr);
    pointsGeo.setAttribute('color', new THREE.BufferAttribute(formations.colors, 3));

    const pointsMat = new THREE.PointsMaterial({
      size: window.innerWidth < 768 ? 0.048 : 0.04,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      sizeAttenuation: true,
      depthWrite: false,
    });

    const points = new THREE.Points(pointsGeo, pointsMat);
    scene.add(points);

    // Subtle geodesic wireframe core behind the particle field
    const icoGeo = new THREE.IcosahedronGeometry(2.1, 1);
    const wireGeo = new THREE.WireframeGeometry(icoGeo);
    icoGeo.dispose();
    const wireMat = new THREE.LineBasicMaterial({
      color: 0xff6b00,
      transparent: true,
      opacity: 0.14,
    });
    const wireframe = new THREE.LineSegments(wireGeo, wireMat);
    scene.add(wireframe);

    let scrollTarget = 0;
    let scrollCurrent = 0;
    let mouseX = 0;
    let mouseY = 0;
    let mouseTargetX = 0;
    let mouseTargetY = 0;
    let rafId = 0;
    let isRunning = false;
    let elapsed = 0;
    let lastTime = performance.now();

    const updateScrollTarget = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      scrollTarget = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };

    const onPointerMove = (e: PointerEvent) => {
      mouseTargetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      mouseTargetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    const onResize = () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      if (reducedMotion) {
        renderer.render(scene, camera);
      }
    };

    const renderFrame = (dt: number) => {
      elapsed += dt;
      scrollCurrent += (scrollTarget - scrollCurrent) * 0.06;
      mouseX += (mouseTargetX - mouseX) * 0.05;
      mouseY += (mouseTargetY - mouseY) * 0.05;

      blendFormations(formations, scrollCurrent, positions, count);
      posAttr.needsUpdate = true;

      // Weightless damped rotation + scroll-linked camera orbit
      points.rotation.y = elapsed * 0.055 + scrollCurrent * 1.15;
      points.rotation.x = Math.sin(elapsed * 0.04) * 0.08 + scrollCurrent * 0.35;

      wireframe.rotation.y = -elapsed * 0.04 - scrollCurrent * 0.8;
      wireframe.rotation.x = elapsed * 0.025 + scrollCurrent * 0.4;
      const wireScale = 1 + Math.sin(scrollCurrent * Math.PI) * 0.35;
      wireframe.scale.setScalar(wireScale);

      camera.position.x = mouseX * 0.55;
      camera.position.y = 1.4 - mouseY * 0.4 - scrollCurrent * 0.6;
      camera.position.z = 8.6 - Math.sin(scrollCurrent * Math.PI) * 1.1;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };

    const tick = (now: number) => {
      if (!isRunning) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      renderFrame(dt);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (isRunning || reducedMotion || document.hidden) return;
      isRunning = true;
      lastTime = performance.now();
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
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    updateScrollTarget();
    window.addEventListener('scroll', updateScrollTarget, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (reducedMotion) {
      // Crisp static frame when prefers-reduced-motion is enabled.
      renderFrame(0);
    } else {
      startLoop();
    }

    return () => {
      stopLoop();
      window.removeEventListener('scroll', updateScrollTarget);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      pointsGeo.dispose();
      pointsMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
});

export default MathBackground;
