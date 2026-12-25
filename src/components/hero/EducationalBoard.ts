/**
 * EducationalBoard (Level 2 — Premium Mathematical Educational Board)
 *
 * A 4-layer precision-machined 3D mathematical instrument mounted on the rear
 * classroom wall at [0, 1.6, -5.02]:
 *   Layer 1: Thick outer architectural frame with beveled edges (ExtrudeGeometry)
 *   Layer 2: Secondary geometric frame with instanced Fibonacci/harmonic subdivisions
 *   Layer 3: Thin orange mathematical border with engraved numerical ruler markings
 *   Layer 4: Recessed inner display surface (2048x1024) with crisp "LEARN WITH SASHA"
 *            surrounded by algebra, coordinate graphs, geometry, pi, and sequences
 *
 * No particle effects; strictly preserves Sasha and all other classroom objects.
 */
import * as THREE from 'three';

export interface EducationalBoardHandle {
  group: THREE.Group;
  dispose: () => void;
}

/** Creates a rectangular frame shape with an inner rectangular cutout. */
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

/** Layer 3: Precision engraved horizontal numerical scale texture (-2π .. 2π). */
function createHorizontalRulerTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 64;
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
    ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const ticks = 32;
    const labels = ['-2π', '-3π/2', '-π', '-π/2', '0', 'π/2', 'π', '3π/2', '2π'];
    for (let i = 0; i <= ticks; i++) {
      const x = 36 + (i / ticks) * (w - 72);
      const isMajor = i % 4 === 0;
      const tickLen = isMajor ? 18 : i % 2 === 0 ? 11 : 6;
      ctx.lineWidth = isMajor ? 2.5 : 1.5;

      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, tickLen);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x, h - tickLen);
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

/** Layer 3: Precision engraved vertical Fibonacci scale texture (0..21). */
function createVerticalRulerTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 512;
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
    ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const ticks = 16;
    const fibLabels = ['21', '13', '8', '5', '3', '2', '1', '1', '0'];
    for (let i = 0; i <= ticks; i++) {
      const y = 28 + (i / ticks) * (h - 56);
      const isMajor = i % 2 === 0;
      const tickLen = isMajor ? 14 : 7;
      ctx.lineWidth = isMajor ? 2.2 : 1.3;

      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(tickLen, y);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(w, y);
      ctx.lineTo(w - tickLen, y);
      ctx.stroke();

      if (isMajor) {
        ctx.fillText(fibLabels[i / 2] ?? '', w * 0.5, y);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Layer 4: High-resolution 2176x1000 (matching 5.48x2.52 3D plane) display texture. */
function createDisplayTexture(): THREE.CanvasTexture {
  const w = 2176;
  const h = 1000;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Warm architectural pure-white background with subtle inner depth vignette
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    // Fine millimeter mathematical graph grid
    ctx.strokeStyle = '#F3EFEA';
    ctx.lineWidth = 1.2;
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

    // Major geometric subdivision lines (Golden Ratio & quadrant markers)
    ctx.strokeStyle = '#EAEAEA';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Subtle engraved outer calibration frame
    ctx.strokeStyle = 'rgba(255, 122, 0, 0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, w - 72, h - 72);

    // Corner degree protractors (45° / 90° geometric engravings)
    ctx.strokeStyle = 'rgba(232, 101, 0, 0.24)';
    ctx.lineWidth = 2;
    const cornerArcs: Array<[number, number, number, number]> = [
      [36, 36, 0, Math.PI * 0.5],
      [w - 36, 36, Math.PI * 0.5, Math.PI],
      [w - 36, h - 36, Math.PI, Math.PI * 1.5],
      [36, h - 36, Math.PI * 1.5, Math.PI * 2],
    ];
    for (const [ax, ay, sA, eA] of cornerArcs) {
      ctx.beginPath();
      ctx.arc(ax, ay, 72, sA, eA);
      ctx.stroke();
    }

    // ── Top-Left: Coordinate Graph (Sine Wave + Parabola) ─────────────────
    const gx = 116;
    const gy = 248;
    const gw = 360;
    const gh = 166;
    const gMidX = gx + gw * 0.5;
    ctx.strokeStyle = 'rgba(92, 71, 56, 0.42)';
    ctx.fillStyle = 'rgba(92, 71, 56, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + gw, gy);
    ctx.moveTo(gMidX, gy + gh * 0.55);
    ctx.lineTo(gMidX, gy - gh * 0.55);
    ctx.stroke();

    // Axis arrowheads (+X, +Y)
    ctx.beginPath();
    ctx.moveTo(gx + gw + 6, gy);
    ctx.lineTo(gx + gw - 5, gy - 5);
    ctx.lineTo(gx + gw - 5, gy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(gMidX, gy - gh * 0.55 - 6);
    ctx.lineTo(gMidX - 5, gy - gh * 0.55 + 5);
    ctx.lineTo(gMidX + 5, gy - gh * 0.55 + 5);
    ctx.closePath();
    ctx.fill();

    // Sine curve y = sin(x) passing through origin (0, 0)
    ctx.strokeStyle = '#FF7A00';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const t = i / 120;
      const px = gx + t * gw;
      const py = gy - Math.sin((t - 0.5) * Math.PI * 3) * 62;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Parabola y = ax² with true vertex at origin (0, 0)
    ctx.strokeStyle = '#E86500';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    for (let i = -42; i <= 42; i++) {
      const px = gMidX + i * 2.8;
      const py = gy - i * i * 0.048;
      if (i === -42) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#E86500';
    ctx.font = '800 30px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('y = sin(x)  &  y = ax²', gx, 108);
    ctx.fillStyle = '#1E1610';
    ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText("f'(x) = lim (Δy / Δx)", gx, 386);

    // ── Top-Right: Unit Circle, Right Triangle & Pi Geometry ──────────────
    const cx = w - 294;
    const cy = 232;
    const r = 90;
    ctx.strokeStyle = 'rgba(92, 71, 56, 0.25)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - r - 18, cy);
    ctx.lineTo(cx + r + 18, cy);
    ctx.moveTo(cx, cy - r - 18);
    ctx.lineTo(cx, cy + r + 18);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 122, 0, 0.48)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Inscribed right triangle
    const ang = -Math.PI * 0.28;
    const tx = cx + Math.cos(ang) * r;
    const ty = cy + Math.sin(ang) * r;
    ctx.strokeStyle = '#FF7A00';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(tx, cy);
    ctx.lineTo(tx, ty);
    ctx.closePath();
    ctx.stroke();

    // Right-angle marker
    ctx.strokeRect(tx - 14, cy - 14, 14, 14);

    ctx.fillStyle = '#E86500';
    ctx.font = '800 30px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText('π · Unit Circle (r = 1)', w - 116, 108);
    ctx.fillStyle = '#1E1610';
    ctx.font = '700 25px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('a² + b² = c²  ·  sin²θ + cos²θ = 1', w - 116, 386);

    // ── Bottom-Left: Algebraic Equations & Fibonacci Sequence ─────────────
    ctx.textAlign = 'left';
    ctx.fillStyle = '#E86500';
    ctx.font = '800 31px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('ax² + bx + c = 0', 116, 754);
    ctx.fillStyle = '#1E1610';
    ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('x = (−b ± √(b² − 4ac)) / 2a', 116, 812);
    ctx.fillStyle = '#D95800';
    ctx.font = '700 25px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('1, 1, 2, 3, 5, 8, 13, 21  ·  φ ≈ 1.618', 116, 876);

    // ── Bottom-Right: Calculus, Series & Scientific Annotations ───────────
    ctx.textAlign = 'right';
    ctx.fillStyle = '#E86500';
    ctx.font = '800 31px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('e^(iπ) + 1 = 0', w - 116, 754);
    ctx.fillStyle = '#1E1610';
    ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('∫₀^π sin(x) dx = 2  ·  ∑ 1/n² = π²/6', w - 116, 812);
    ctx.fillStyle = '#D95800';
    ctx.font = '700 25px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('c = 2.998×10⁸ m/s  ·  π ≈ 3.14159', w - 116, 876);

    // ── Center Focal Display: LEARN WITH SASHA ────────────────────────────
    // Clean central frame highlight ensuring unmistakable readability & zero overlap
    const centerBoxW = 920;
    const centerBoxX = (w - centerBoxW) * 0.5;
    ctx.fillStyle = 'rgba(255, 253, 249, 0.94)';
    ctx.fillRect(centerBoxX, 200, centerBoxW, 505);
    ctx.strokeStyle = 'rgba(255, 122, 0, 0.45)';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(centerBoxX, 200, centerBoxW, 505);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#E86500';
    ctx.font = '700 27px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('PRECISION MATHEMATICAL LEARNING', w / 2, 272);

    ctx.fillStyle = '#FF7A00';
    ctx.font = '800 114px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.fillText('LEARN WITH', w / 2, 396);

    ctx.fillStyle = '#2A1F17';
    ctx.font = '800 132px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.fillText('SASHA', w / 2, 532);

    ctx.fillStyle = '#FF7A00';
    ctx.fillRect(w / 2 - 220, 622, 440, 6);

    ctx.fillStyle = '#4A382B';
    ctx.font = '700 21px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('ALGEBRA  ·  GEOMETRY  ·  TRIGONOMETRY  ·  CALCULUS', w / 2, 666);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function createEducationalBoard(): EducationalBoardHandle {
  const group = new THREE.Group();
  // Mounted prominently on the rear wall behind Sasha
  group.position.set(0, 1.62, -5.02);

  const disposables: Array<{ dispose: () => void }> = [];

  // Shared PBR Materials (calibrated satin-matte frames & controlled orange metals)
  const outerWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.06,
  });
  const warmMat = new THREE.MeshStandardMaterial({
    color: 0xfff8f0,
    roughness: 0.64,
    metalness: 0.03,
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
  disposables.push(
    outerWhiteMat,
    warmMat,
    deepOrangeMat,
    primaryOrangeMat,
    highlightOrangeMat,
  );

  // ── LAYER 1: Thick Outer Architectural Frame with Beveled Edges ──────────
  const l1OuterW = 6.32;
  const l1OuterH = 3.36;
  const l1InnerW = 5.84;
  const l1InnerH = 2.88;
  const l1Shape = makeFrameShape(l1OuterW, l1OuterH, l1InnerW, l1InnerH);
  const l1Geo = new THREE.ExtrudeGeometry(l1Shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  const layer1 = new THREE.Mesh(l1Geo, outerWhiteMat);
  layer1.position.z = -0.02;
  layer1.castShadow = true;
  layer1.receiveShadow = true;
  group.add(layer1);
  disposables.push(l1Geo);

  // ── LAYER 2: Secondary Geometric Frame with Mathematical Subdivisions ────
  const l2OuterW = 5.9;
  const l2OuterH = 2.94;
  const l2InnerW = 5.64;
  const l2InnerH = 2.68;
  const l2Shape = makeFrameShape(l2OuterW, l2OuterH, l2InnerW, l2InnerH);
  const l2Geo = new THREE.ExtrudeGeometry(l2Shape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  const layer2 = new THREE.Mesh(l2Geo, deepOrangeMat);
  layer2.position.z = -0.04;
  layer2.castShadow = true;
  layer2.receiveShadow = true;
  group.add(layer2);
  disposables.push(l2Geo);

  // Precision-machined geometric subdivisions along Layer 2 (InstancedMesh)
  // Horizontal harmonic spacing (16 subdivisions top & bottom) + vertical (8 left & right)
  const ribGeo = new THREE.BoxGeometry(0.035, 0.12, 0.04);
  const hCount = 17;
  const vCount = 9;
  const totalRibs = hCount * 2 + vCount * 2;
  const ribInstanced = new THREE.InstancedMesh(ribGeo, highlightOrangeMat, totalRibs);
  const dummy = new THREE.Object3D();
  let idx = 0;

  for (let i = 0; i < hCount; i++) {
    const x = -2.6 + (i / (hCount - 1)) * 5.2;
    const isMajor = i % 4 === 0;
    const sy = isMajor ? 1.35 : 0.85;
    for (const ySign of [-1, 1]) {
      dummy.position.set(x, ySign * 1.405, 0.045);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(isMajor ? 1.4 : 1.0, sy, 1.0);
      dummy.updateMatrix();
      ribInstanced.setMatrixAt(idx++, dummy.matrix);
    }
  }
  for (let i = 0; i < vCount; i++) {
    const y = -1.16 + (i / (vCount - 1)) * 2.32;
    const isMajor = i % 2 === 0;
    const sy = isMajor ? 1.3 : 0.85;
    for (const xSign of [-1, 1]) {
      dummy.position.set(xSign * 2.885, y, 0.045);
      dummy.rotation.set(0, 0, Math.PI * 0.5);
      dummy.scale.set(isMajor ? 1.3 : 1.0, sy, 1.0);
      dummy.updateMatrix();
      ribInstanced.setMatrixAt(idx++, dummy.matrix);
    }
  }
  ribInstanced.instanceMatrix.needsUpdate = true;
  group.add(ribInstanced);
  disposables.push(ribGeo);

  // ── LAYER 3: Thin Orange Mathematical Border with Numerical Markings ───────
  const hRulerTex = createHorizontalRulerTexture();
  const vRulerTex = createVerticalRulerTexture();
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
  const l3OuterW = 5.68;
  const l3InnerW = 5.44;
  const l3InnerH = 2.48;

  const topStripGeo = new THREE.BoxGeometry(l3OuterW, 0.12, 0.035);
  const sideStripGeo = new THREE.BoxGeometry(0.12, l3InnerH, 0.035);
  const topStrip = new THREE.Mesh(topStripGeo, hRulerMat);
  topStrip.position.set(0, l3InnerH * 0.5 + 0.06, -0.045);
  const botStrip = new THREE.Mesh(topStripGeo, hRulerMat);
  botStrip.position.set(0, -l3InnerH * 0.5 - 0.06, -0.045);
  const leftStrip = new THREE.Mesh(sideStripGeo, vRulerMat);
  leftStrip.position.set(-l3InnerW * 0.5 - 0.06, 0, -0.045);
  const rightStrip = new THREE.Mesh(sideStripGeo, vRulerMat);
  rightStrip.position.set(l3InnerW * 0.5 + 0.06, 0, -0.045);
  group.add(topStrip, botStrip, leftStrip, rightStrip);
  disposables.push(hRulerTex, vRulerTex, hRulerMat, vRulerMat, topStripGeo, sideStripGeo);

  // ── LAYER 4: Recessed Inner Display Surface (Low-Glare Matte) ───────────
  const displayTex = createDisplayTexture();
  const displayGeo = new THREE.PlaneGeometry(l3InnerW + 0.04, l3InnerH + 0.04);
  const displayMat = new THREE.MeshStandardMaterial({
    map: displayTex,
    bumpMap: displayTex,
    bumpScale: 0.002,
    roughness: 0.92,
    metalness: 0.0,
  });
  const displayMesh = new THREE.Mesh(displayGeo, displayMat);
  displayMesh.position.z = -0.075;
  displayMesh.receiveShadow = true;

  // Rear wall-mount chassis connecting board flush to rear wall (z = -5.2)
  const mountGeo = new THREE.BoxGeometry(6.28, 3.32, 0.12);
  const mountMesh = new THREE.Mesh(mountGeo, outerWhiteMat);
  mountMesh.position.z = -0.135;
  mountMesh.castShadow = true;
  mountMesh.receiveShadow = true;

  group.add(displayMesh, mountMesh);
  disposables.push(displayTex, displayGeo, displayMat, mountGeo);

  // ── Detailed Corner Joints & Precision Hex-Bolt Hardware ─────────────────
  const bracketGeo = new THREE.BoxGeometry(0.36, 0.36, 0.19);
  const capGeo = new THREE.BoxGeometry(0.24, 0.24, 0.22);
  const boltGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.04, 6);

  for (const cx of [-l1OuterW * 0.5 + 0.14, l1OuterW * 0.5 - 0.14]) {
    for (const cy of [-l1OuterH * 0.5 + 0.14, l1OuterH * 0.5 - 0.14]) {
      const bracket = new THREE.Mesh(bracketGeo, primaryOrangeMat);
      bracket.position.set(cx, cy, 0.035);
      bracket.castShadow = true;

      const cap = new THREE.Mesh(capGeo, deepOrangeMat);
      cap.position.set(cx, cy, 0.04);

      const bolt = new THREE.Mesh(boltGeo, outerWhiteMat);
      bolt.rotation.x = Math.PI * 0.5;
      bolt.position.set(cx, cy, 0.155);

      group.add(bracket, cap, bolt);
    }
  }
  disposables.push(bracketGeo, capGeo, boltGeo);

  // ── Two-Tier Precision Instrument Ledge / Stylus Tray ────────────────────
  const trayBaseGeo = new THREE.BoxGeometry(4.4, 0.06, 0.22);
  const trayLipGeo = new THREE.BoxGeometry(4.46, 0.035, 0.04);
  const trayEndGeo = new THREE.BoxGeometry(0.08, 0.09, 0.24);

  const trayBase = new THREE.Mesh(trayBaseGeo, warmMat);
  trayBase.position.set(0, -l1OuterH * 0.5 - 0.04, 0.11);
  trayBase.castShadow = true;

  const trayLip = new THREE.Mesh(trayLipGeo, primaryOrangeMat);
  trayLip.position.set(0, -l1OuterH * 0.5 - 0.02, 0.22);

  const leftEnd = new THREE.Mesh(trayEndGeo, deepOrangeMat);
  leftEnd.position.set(-2.22, -l1OuterH * 0.5 - 0.03, 0.11);

  const rightEnd = new THREE.Mesh(trayEndGeo, deepOrangeMat);
  rightEnd.position.set(2.22, -l1OuterH * 0.5 - 0.03, 0.11);

  // Two precision mathematical styluses resting on the instrument tray
  const stylusGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.28, 8);
  const stylus1 = new THREE.Mesh(stylusGeo, primaryOrangeMat);
  stylus1.rotation.z = Math.PI * 0.5;
  stylus1.position.set(-1.15, -l1OuterH * 0.5, 0.11);
  const stylus2 = new THREE.Mesh(stylusGeo, outerWhiteMat);
  stylus2.rotation.z = Math.PI * 0.5;
  stylus2.position.set(1.25, -l1OuterH * 0.5, 0.12);

  // Instanced vernier index pins along the Layer 1 outer instrument rim
  const vernierGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.024, 6);
  const vernierCount = 16;
  const vernierInstanced = new THREE.InstancedMesh(
    vernierGeo,
    highlightOrangeMat,
    vernierCount,
  );
  let vIdx = 0;
  for (let i = 0; i < 8; i++) {
    const x = -2.35 + (i / 7) * 4.7;
    for (const ySign of [-1, 1]) {
      dummy.position.set(x, ySign * (l1OuterH * 0.5 - 0.075), 0.125);
      dummy.rotation.set(Math.PI * 0.5, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      vernierInstanced.setMatrixAt(vIdx++, dummy.matrix);
    }
  }
  vernierInstanced.instanceMatrix.needsUpdate = true;

  // Instanced inner corner chamfer gussets at Layer 2/Layer 3 junction
  const chamferGeo = new THREE.BoxGeometry(0.11, 0.11, 0.025);
  const chamferInst = new THREE.InstancedMesh(chamferGeo, highlightOrangeMat, 4);
  let cIdx = 0;
  for (const cx of [-2.72, 2.72]) {
    for (const cy of [-1.24, 1.24]) {
      dummy.position.set(cx, cy, -0.025);
      dummy.rotation.set(0, 0, Math.PI * 0.25);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      chamferInst.setMatrixAt(cIdx++, dummy.matrix);
    }
  }
  chamferInst.instanceMatrix.needsUpdate = true;

  // Instanced golden-ratio outer bevel edge graduations along top & bottom
  const gradGeo = new THREE.BoxGeometry(0.018, 0.04, 0.018);
  const gradInst = new THREE.InstancedMesh(gradGeo, primaryOrangeMat, 24);
  let gIdx = 0;
  for (let i = 0; i < 12; i++) {
    const x = -2.65 + (i / 11) * 5.3;
    for (const ySign of [-1, 1]) {
      dummy.position.set(x, ySign * (l1OuterH * 0.5 - 0.015), 0.115);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, i % 3 === 0 ? 1.35 : 0.9, 1);
      dummy.updateMatrix();
      gradInst.setMatrixAt(gIdx++, dummy.matrix);
    }
  }
  gradInst.instanceMatrix.needsUpdate = true;

  group.add(
    trayBase,
    trayLip,
    leftEnd,
    rightEnd,
    stylus1,
    stylus2,
    vernierInstanced,
    chamferInst,
    gradInst,
  );
  disposables.push(
    trayBaseGeo,
    trayLipGeo,
    trayEndGeo,
    stylusGeo,
    vernierGeo,
    chamferGeo,
    gradGeo,
  );

  return {
    group,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
