/**
 * ClassroomFurniture (Level 7 — Mathematical Classroom Desk)
 *
 * Upgrades ONLY the classroom desk at [2.95, -1.6, 1.35] into a multi-layer
 * precision-engineered 3D mathematical desk (beveled perimeter, Cartesian grid
 * & coordinate-arrow surface engravings, instanced border subdivisions,
 * under-shelf, angled leg supports, geometric cross-bracing, and metallic
 * structural joints), while preserving the Level 1 bench structure.
 */
import * as THREE from 'three';

export interface ClassroomFurnitureHandle {
  group: THREE.Group;
  dispose: () => void;
}

function makeBeveledFrameShape(
  outerW: number,
  outerD: number,
  innerW: number,
  innerD: number,
) {
  const shape = new THREE.Shape();
  const ow = outerW * 0.5;
  const od = outerD * 0.5;
  shape.moveTo(-ow, -od);
  shape.lineTo(ow, -od);
  shape.lineTo(ow, od);
  shape.lineTo(-ow, od);
  shape.closePath();

  const hole = new THREE.Path();
  const iw = innerW * 0.5;
  const id = innerD * 0.5;
  hole.moveTo(-iw, -id);
  hole.lineTo(iw, -id);
  hole.lineTo(iw, id);
  hole.lineTo(-iw, id);
  hole.closePath();
  shape.holes.push(hole);
  return shape;
}

function createDeskEngravingTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Crisp white architectural work surface
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    // Repeating mathematical border pattern
    ctx.strokeStyle = '#FF9D42';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = '#EAEAEA';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(26, 26, w - 52, h - 52);

    for (let x = 32; x <= w - 32; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 14);
      ctx.lineTo(x, 26);
      ctx.moveTo(x, h - 14);
      ctx.lineTo(x, h - 26);
      ctx.stroke();
    }

    // Fine Cartesian grid engraving
    ctx.strokeStyle = '#EFECE7';
    ctx.lineWidth = 1.1;
    for (let x = 32; x < w - 32; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 26);
      ctx.lineTo(x, h - 26);
      ctx.stroke();
    }
    for (let y = 32; y < h - 32; y += 32) {
      ctx.beginPath();
      ctx.moveTo(26, y);
      ctx.lineTo(w - 26, y);
      ctx.stroke();
    }

    // Primary Cartesian coordinate axes + coordinate arrows
    const ox = w * 0.5;
    const oy = h * 0.5;
    ctx.strokeStyle = 'rgba(255, 122, 0, 0.58)';
    ctx.fillStyle = 'rgba(255, 122, 0, 0.72)';
    ctx.lineWidth = 2.4;

    // X-axis + arrowhead
    ctx.beginPath();
    ctx.moveTo(56, oy);
    ctx.lineTo(w - 56, oy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w - 48, oy);
    ctx.lineTo(w - 64, oy - 7);
    ctx.lineTo(w - 64, oy + 7);
    ctx.closePath();
    ctx.fill();

    // Y-axis + arrowhead
    ctx.beginPath();
    ctx.moveTo(ox, h - 46);
    ctx.lineTo(ox, 46);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ox, 38);
    ctx.lineTo(ox - 7, 54);
    ctx.lineTo(ox + 7, 54);
    ctx.closePath();
    ctx.fill();

    // Coordinate tick marks & fine numerical markings
    ctx.fillStyle = 'rgba(92, 71, 56, 0.7)';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = -5; i <= 5; i++) {
      if (i === 0) continue;
      const tx = ox + i * 64;
      ctx.beginPath();
      ctx.moveTo(tx, oy - 5);
      ctx.lineTo(tx, oy + 5);
      ctx.stroke();
      ctx.fillText(String(i), tx, oy + 8);
    }

    // Geometric subdivision circle & vector arrow in quadrant I
    ctx.strokeStyle = 'rgba(232, 101, 0, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox, oy, 96, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FF7A00';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + 96, oy - 64);
    ctx.stroke();

    // Subtle formula annotations & quadrant markers
    ctx.fillStyle = 'rgba(130, 118, 106, 0.52)';
    ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('I', ox + 175, oy - 135);
    ctx.fillText('II', ox - 175, oy - 135);
    ctx.fillText('III', ox - 175, oy + 125);
    ctx.fillText('IV', ox + 175, oy + 125);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#E86500';
    ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('v = (x, y)  ·  |v| = √(x² + y²)', 54, 52);
    ctx.fillText('φ ≈ 1.618  ·  π ≈ 3.14159', 54, h - 62);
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

function createFurnitureRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgb(208, 208, 208)';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const hash = ((x * 73856093) ^ (y * 19349663)) & 255;
        const v = 194 + (hash % 30);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 4, 4);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.needsUpdate = true;
  return tex;
}

function createFootShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      size * 0.08,
      size * 0.5,
      size * 0.5,
      size * 0.5,
    );
    grad.addColorStop(0, 'rgba(61, 46, 34, 0.34)');
    grad.addColorStop(0.55, 'rgba(61, 46, 34, 0.12)');
    grad.addColorStop(1, 'rgba(61, 46, 34, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createBenchEngravingTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 336;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    // Repeating mathematical border & tick subdivisions
    ctx.strokeStyle = '#FF9D42';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = '#EAEAEA';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(26, 26, w - 52, h - 52);

    for (let x = 32; x <= w - 32; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 14);
      ctx.lineTo(x, 26);
      ctx.moveTo(x, h - 14);
      ctx.lineTo(x, h - 26);
      ctx.stroke();
    }

    // Fine Cartesian grid
    ctx.strokeStyle = '#EFECE7';
    ctx.lineWidth = 1;
    for (let x = 32; x < w - 32; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 26);
      ctx.lineTo(x, h - 26);
      ctx.stroke();
    }
    for (let y = 32; y < h - 32; y += 32) {
      ctx.beginPath();
      ctx.moveTo(26, y);
      ctx.lineTo(w - 26, y);
      ctx.stroke();
    }

    // Symmetrical center axis & golden-ratio diamond repetitions
    const ox = w * 0.5;
    const oy = h * 0.5;
    ctx.strokeStyle = 'rgba(255, 122, 0, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(48, oy);
    ctx.lineTo(w - 48, oy);
    ctx.stroke();

    for (const dx of [-256, 0, 256]) {
      ctx.strokeStyle = 'rgba(232, 101, 0, 0.38)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ox + dx, oy - 48);
      ctx.lineTo(ox + dx + 48, oy);
      ctx.lineTo(ox + dx, oy + 48);
      ctx.lineTo(ox + dx - 48, oy);
      ctx.closePath();
      ctx.stroke();
    }

    // Symmetrical numerical markings
    ctx.fillStyle = 'rgba(92, 71, 56, 0.72)';
    ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ticks = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
    for (const t of ticks) {
      ctx.fillText(String(t), ox + t * 96, oy + 20);
    }
    ctx.fillStyle = '#E86500';
    ctx.fillText('1 · 1 · 2 · 3 · 5 · 8 · 13', ox, 54);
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

export function createClassroomFurniture(): ClassroomFurnitureHandle {
  const group = new THREE.Group();
  // Grounded at y = -1.6 in right foreground, cleanly framed inside viewport
  group.position.set(2.58, -1.6, 1.08);
  group.rotation.y = -0.38;

  const disposables: Array<{ dispose: () => void }> = [];

  // Shared Materials with satin-matte laminate & controlled brushed-orange metal
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.04,
  });
  const warmMat = new THREE.MeshStandardMaterial({
    color: 0xfff8f0,
    roughness: 0.68,
    metalness: 0.02,
  });
  const primaryMat = new THREE.MeshStandardMaterial({
    color: 0xff7a00,
    roughness: 0.32,
    metalness: 0.38,
  });
  const deepMetallicMat = new THREE.MeshStandardMaterial({
    color: 0xe86500,
    roughness: 0.3,
    metalness: 0.52,
  });
  const highlightMetallicMat = new THREE.MeshStandardMaterial({
    color: 0xffb15e,
    roughness: 0.34,
    metalness: 0.42,
  });
  disposables.push(whiteMat, warmMat, primaryMat, deepMetallicMat, highlightMetallicMat);

  // ── LEVEL 7 / PHASE 8: Mathematical Classroom Desk ───────────────────────
  // 1. Multi-layer tabletop (engraved work plane + beveled perimeter frame)
  const deskTex = createDeskEngravingTexture();
  const furnitureRoughnessTex = createFurnitureRoughnessTexture();
  const deskTopMat = new THREE.MeshStandardMaterial({
    map: deskTex,
    bumpMap: deskTex,
    bumpScale: 0.006,
    roughnessMap: furnitureRoughnessTex,
    roughness: 0.44,
    metalness: 0.04,
  });
  const coreGeo = new THREE.BoxGeometry(1.44, 0.045, 0.74);
  const coreMesh = new THREE.Mesh(coreGeo, deskTopMat);
  coreMesh.position.set(0, 0.805, 0);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  group.add(coreMesh);
  disposables.push(deskTex, furnitureRoughnessTex, deskTopMat, coreGeo);

  // Beveled orange perimeter collar (ExtrudeGeometry)
  const rimShape = makeBeveledFrameShape(1.54, 0.84, 1.43, 0.73);
  const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  rimGeo.rotateX(Math.PI * 0.5);
  const rimMesh = new THREE.Mesh(rimGeo, primaryMat);
  rimMesh.position.set(0, 0.818, 0);
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  group.add(rimMesh);
  disposables.push(rimGeo);

  // Instanced geometric subdivisions along tabletop perimeter edge
  const edgeRibGeo = new THREE.BoxGeometry(0.022, 0.028, 0.025);
  const hTicks = 13;
  const vTicks = 7;
  const edgeRibs = new THREE.InstancedMesh(
    edgeRibGeo,
    highlightMetallicMat,
    hTicks * 2 + vTicks * 2,
  );
  const dummy = new THREE.Object3D();
  let eIdx = 0;
  for (let i = 0; i < hTicks; i++) {
    const x = -0.64 + (i / (hTicks - 1)) * 1.28;
    for (const zSign of [-1, 1]) {
      dummy.position.set(x, 0.795, zSign * 0.422);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(i % 3 === 0 ? 1.4 : 1.0, 1, 1);
      dummy.updateMatrix();
      edgeRibs.setMatrixAt(eIdx++, dummy.matrix);
    }
  }
  for (let i = 0; i < vTicks; i++) {
    const z = -0.3 + (i / (vTicks - 1)) * 0.6;
    for (const xSign of [-1, 1]) {
      dummy.position.set(xSign * 0.772, 0.795, z);
      dummy.rotation.set(0, Math.PI * 0.5, 0);
      dummy.scale.set(i % 2 === 0 ? 1.3 : 1.0, 1, 1);
      dummy.updateMatrix();
      edgeRibs.setMatrixAt(eIdx++, dummy.matrix);
    }
  }
  edgeRibs.instanceMatrix.needsUpdate = true;
  group.add(edgeRibs);
  disposables.push(edgeRibGeo);

  // 2. Under-apron & recessed storage shelf layer
  const shelfGeo = new THREE.BoxGeometry(1.24, 0.03, 0.52);
  const shelf = new THREE.Mesh(shelfGeo, warmMat);
  shelf.position.set(0, 0.64, -0.04);
  shelf.castShadow = true;
  shelf.receiveShadow = true;

  const modestyGeo = new THREE.BoxGeometry(1.24, 0.16, 0.035);
  const modesty = new THREE.Mesh(modestyGeo, whiteMat);
  modesty.position.set(0, 0.71, -0.31);
  modesty.castShadow = true;

  const apronBarGeo = new THREE.BoxGeometry(1.3, 0.035, 0.035);
  const frontApron = new THREE.Mesh(apronBarGeo, deepMetallicMat);
  frontApron.position.set(0, 0.74, 0.31);
  const rearApron = new THREE.Mesh(apronBarGeo, deepMetallicMat);
  rearApron.position.set(0, 0.74, -0.31);

  group.add(shelf, modesty, frontApron, rearApron);
  disposables.push(shelfGeo, modestyGeo, apronBarGeo);

  // 3. Detailed Leg Supports, Geometric Cross-Bracing & Structural Joints
  const legGeo = new THREE.BoxGeometry(0.06, 0.75, 0.06);
  const footGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.035, 8);
  const jointGeo = new THREE.BoxGeometry(0.088, 0.075, 0.088);
  const boltGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.072, 6);

  const deskLegs: Array<[number, number]> = [
    [-0.64, -0.31],
    [0.64, -0.31],
    [-0.64, 0.31],
    [0.64, 0.31],
  ];
  for (const [lx, lz] of deskLegs) {
    const leg = new THREE.Mesh(legGeo, deepMetallicMat);
    leg.position.set(lx, 0.385, lz);
    leg.castShadow = true;

    const foot = new THREE.Mesh(footGeo, primaryMat);
    foot.position.set(lx, 0.018, lz);
    foot.castShadow = true;

    const topJoint = new THREE.Mesh(jointGeo, whiteMat);
    topJoint.position.set(lx, 0.735, lz);

    const lowJoint = new THREE.Mesh(jointGeo, whiteMat);
    lowJoint.position.set(lx, 0.2, lz);

    const bolt = new THREE.Mesh(boltGeo, highlightMetallicMat);
    bolt.rotation.z = Math.PI * 0.5;
    bolt.position.set(lx, 0.2, lz);

    group.add(leg, foot, topJoint, lowJoint, bolt);
  }

  // Side geometric truss rails & diagonal cross-bracing
  const sideRailGeo = new THREE.BoxGeometry(0.04, 0.04, 0.62);
  const diagBraceGeo = new THREE.BoxGeometry(0.032, 0.032, 0.76);
  for (const sx of [-0.64, 0.64]) {
    const lowRail = new THREE.Mesh(sideRailGeo, primaryMat);
    lowRail.position.set(sx, 0.2, 0);
    lowRail.castShadow = true;

    const diagA = new THREE.Mesh(diagBraceGeo, highlightMetallicMat);
    diagA.position.set(sx, 0.46, 0);
    diagA.rotation.x = 0.72;

    const diagB = new THREE.Mesh(diagBraceGeo, highlightMetallicMat);
    diagB.position.set(sx, 0.46, 0);
    diagB.rotation.x = -0.72;

    group.add(lowRail, diagA, diagB);
  }

  // Rear geometric X-brace between left and right leg frames
  const rearBraceGeo = new THREE.BoxGeometry(1.32, 0.032, 0.032);
  const rearLowCross = new THREE.Mesh(rearBraceGeo, primaryMat);
  rearLowCross.position.set(0, 0.2, -0.31);
  rearLowCross.castShadow = true;

  const rearDiagGeo = new THREE.BoxGeometry(1.36, 0.028, 0.028);
  const rearDiag1 = new THREE.Mesh(rearDiagGeo, highlightMetallicMat);
  rearDiag1.position.set(0, 0.42, -0.31);
  rearDiag1.rotation.z = 0.34;
  const rearDiag2 = new THREE.Mesh(rearDiagGeo, highlightMetallicMat);
  rearDiag2.position.set(0, 0.42, -0.31);
  rearDiag2.rotation.z = -0.34;

  group.add(rearLowCross, rearDiag1, rearDiag2);
  disposables.push(
    legGeo,
    footGeo,
    jointGeo,
    boltGeo,
    sideRailGeo,
    diagBraceGeo,
    rearBraceGeo,
    rearDiagGeo,
  );

  // ── LEVEL 8: Premium Mathematical Bench ──────────────────────────────────
  const benchZ = 0.78;

  // 1. Thick engraved seat surface + beveled orange perimeter collar
  const benchTex = createBenchEngravingTexture();
  const benchTopMat = new THREE.MeshStandardMaterial({
    map: benchTex,
    bumpMap: benchTex,
    bumpScale: 0.006,
    roughnessMap: furnitureRoughnessTex,
    roughness: 0.46,
    metalness: 0.04,
  });
  const benchCoreGeo = new THREE.BoxGeometry(1.28, 0.05, 0.42);
  const benchCore = new THREE.Mesh(benchCoreGeo, benchTopMat);
  benchCore.position.set(0, 0.465, benchZ);
  benchCore.castShadow = true;
  benchCore.receiveShadow = true;
  group.add(benchCore);
  disposables.push(benchTex, benchTopMat, benchCoreGeo);

  const benchRimShape = makeBeveledFrameShape(1.38, 0.52, 1.27, 0.41);
  const benchRimGeo = new THREE.ExtrudeGeometry(benchRimShape, {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  benchRimGeo.rotateX(Math.PI * 0.5);
  const benchRim = new THREE.Mesh(benchRimGeo, primaryMat);
  benchRim.position.set(0, 0.478, benchZ);
  benchRim.castShadow = true;
  benchRim.receiveShadow = true;
  group.add(benchRim);
  disposables.push(benchRimGeo);

  // Under-seat structural apron plate
  const benchUnderGeo = new THREE.BoxGeometry(1.16, 0.025, 0.32);
  const benchUnder = new THREE.Mesh(benchUnderGeo, warmMat);
  benchUnder.position.set(0, 0.418, benchZ);
  benchUnder.castShadow = true;
  group.add(benchUnder);
  disposables.push(benchUnderGeo);

  // Instanced geometric edge subdivisions along bench perimeter
  const bRibGeo = new THREE.BoxGeometry(0.02, 0.026, 0.024);
  const bHTicks = 11;
  const bVTicks = 5;
  const bRibs = new THREE.InstancedMesh(
    bRibGeo,
    highlightMetallicMat,
    bHTicks * 2 + bVTicks * 2,
  );
  let bIdx = 0;
  for (let i = 0; i < bHTicks; i++) {
    const x = -0.56 + (i / (bHTicks - 1)) * 1.12;
    for (const zSign of [-1, 1]) {
      dummy.position.set(x, 0.456, benchZ + zSign * 0.262);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(i % 2 === 0 ? 1.35 : 1.0, 1, 1);
      dummy.updateMatrix();
      bRibs.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  for (let i = 0; i < bVTicks; i++) {
    const z = -0.16 + (i / (bVTicks - 1)) * 0.32;
    for (const xSign of [-1, 1]) {
      dummy.position.set(xSign * 0.692, 0.456, benchZ + z);
      dummy.rotation.set(0, Math.PI * 0.5, 0);
      dummy.scale.set(i % 2 === 0 ? 1.3 : 1.0, 1, 1);
      dummy.updateMatrix();
      bRibs.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  bRibs.instanceMatrix.needsUpdate = true;
  group.add(bRibs);
  disposables.push(bRibGeo);

  // 2. Detailed Bench Legs, Foot Pads, Geometric Joints & Cross-Bracing
  const benchLegGeo = new THREE.BoxGeometry(0.055, 0.42, 0.055);
  const benchFootGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.03, 8);
  const benchJointGeo = new THREE.BoxGeometry(0.08, 0.065, 0.08);
  const benchBoltGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.066, 6);

  const benchLegs: Array<[number, number]> = [
    [-0.56, benchZ - 0.15],
    [0.56, benchZ - 0.15],
    [-0.56, benchZ + 0.15],
    [0.56, benchZ + 0.15],
  ];
  for (const [lx, lz] of benchLegs) {
    const leg = new THREE.Mesh(benchLegGeo, deepMetallicMat);
    leg.position.set(lx, 0.22, lz);
    leg.castShadow = true;

    const foot = new THREE.Mesh(benchFootGeo, primaryMat);
    foot.position.set(lx, 0.015, lz);
    foot.castShadow = true;

    const topJoint = new THREE.Mesh(benchJointGeo, whiteMat);
    topJoint.position.set(lx, 0.4, lz);

    const lowJoint = new THREE.Mesh(benchJointGeo, whiteMat);
    lowJoint.position.set(lx, 0.14, lz);

    const bolt = new THREE.Mesh(benchBoltGeo, highlightMetallicMat);
    bolt.rotation.z = Math.PI * 0.5;
    bolt.position.set(lx, 0.14, lz);

    group.add(leg, foot, topJoint, lowJoint, bolt);
  }

  // Side geometric truss rails + diagonal braces
  const bSideRailGeo = new THREE.BoxGeometry(0.036, 0.036, 0.32);
  const bDiagGeo = new THREE.BoxGeometry(0.028, 0.028, 0.38);
  for (const sx of [-0.56, 0.56]) {
    const lowRail = new THREE.Mesh(bSideRailGeo, primaryMat);
    lowRail.position.set(sx, 0.14, benchZ);

    const diag1 = new THREE.Mesh(bDiagGeo, highlightMetallicMat);
    diag1.position.set(sx, 0.27, benchZ);
    diag1.rotation.x = 0.72;

    const diag2 = new THREE.Mesh(bDiagGeo, highlightMetallicMat);
    diag2.position.set(sx, 0.27, benchZ);
    diag2.rotation.x = -0.72;

    group.add(lowRail, diag1, diag2);
  }

  // Longitudinal lower tie-bar & center geometric X-brace
  const benchTieGeo = new THREE.BoxGeometry(1.16, 0.034, 0.034);
  const benchTie = new THREE.Mesh(benchTieGeo, primaryMat);
  benchTie.position.set(0, 0.14, benchZ);
  benchTie.castShadow = true;

  const benchXGeo = new THREE.BoxGeometry(1.18, 0.026, 0.026);
  const bX1 = new THREE.Mesh(benchXGeo, highlightMetallicMat);
  bX1.position.set(0, 0.27, benchZ);
  bX1.rotation.z = 0.22;
  const bX2 = new THREE.Mesh(benchXGeo, highlightMetallicMat);
  bX2.position.set(0, 0.27, benchZ);
  bX2.rotation.z = -0.22;

  // Instanced structural gusset brackets at bench upper/lower leg joints
  const benchGussetGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
  const benchGussetInst = new THREE.InstancedMesh(benchGussetGeo, primaryMat, 8);
  let bgIdx = 0;
  for (const lx of [-0.56, 0.56]) {
    for (const lz of [benchZ - 0.15, benchZ + 0.15]) {
      for (const ly of [0.38, 0.18]) {
        dummy.position.set(lx, ly, lz);
        dummy.rotation.set(0, Math.PI * 0.25, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        benchGussetInst.setMatrixAt(bgIdx++, dummy.matrix);
      }
    }
  }
  benchGussetInst.instanceMatrix.needsUpdate = true;

  group.add(benchTie, bX1, bX2, benchGussetInst);

  // 4. Desk surface mathematical instruments (notebook, 30-60-90 set square, stylus)
  const notebookGeo = new THREE.BoxGeometry(0.26, 0.016, 0.34);
  const notebook = new THREE.Mesh(notebookGeo, warmMat);
  notebook.position.set(-0.22, 0.836, 0.04);
  notebook.rotation.y = 0.08;
  notebook.castShadow = true;

  const spineGeo = new THREE.BoxGeometry(0.022, 0.018, 0.342);
  const spine = new THREE.Mesh(spineGeo, primaryMat);
  spine.position.set(-0.34, 0.837, 0.05);
  spine.rotation.y = 0.08;

  const triShape = new THREE.Shape();
  triShape.moveTo(0, 0);
  triShape.lineTo(0.22, 0);
  triShape.lineTo(0, 0.14);
  triShape.closePath();
  const triHole = new THREE.Path();
  triHole.moveTo(0.035, 0.025);
  triHole.lineTo(0.125, 0.025);
  triHole.lineTo(0.035, 0.082);
  triHole.closePath();
  triShape.holes.push(triHole);
  const setSquareGeo = new THREE.ExtrudeGeometry(triShape, {
    depth: 0.008,
    bevelEnabled: false,
  });
  const setSquare = new THREE.Mesh(setSquareGeo, highlightMetallicMat);
  setSquare.rotation.x = -Math.PI * 0.5;
  setSquare.rotation.z = -0.25;
  setSquare.position.set(0.26, 0.83, 0.12);
  setSquare.castShadow = true;

  const deskStylusGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.19, 6);
  const deskStylus = new THREE.Mesh(deskStylusGeo, deepMetallicMat);
  deskStylus.rotation.z = Math.PI * 0.5;
  deskStylus.rotation.y = 0.35;
  deskStylus.position.set(0.08, 0.835, -0.14);

  group.add(notebook, spine, setSquare, deskStylus);

  // 5. Instanced corner bevel caps (4 desk + 4 bench) & X-brace center hub collars
  const cornerCapGeo = new THREE.BoxGeometry(0.055, 0.014, 0.055);
  const cornerCapInst = new THREE.InstancedMesh(cornerCapGeo, deepMetallicMat, 8);
  let ccIdx = 0;
  for (const cx of [-0.74, 0.74]) {
    for (const cz of [-0.39, 0.39]) {
      dummy.position.set(cx, 0.824, cz);
      dummy.rotation.set(0, Math.PI * 0.25, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cornerCapInst.setMatrixAt(ccIdx++, dummy.matrix);
    }
  }
  for (const cx of [-0.66, 0.66]) {
    for (const cz of [benchZ - 0.23, benchZ + 0.23]) {
      dummy.position.set(cx, 0.486, cz);
      dummy.rotation.set(0, Math.PI * 0.25, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cornerCapInst.setMatrixAt(ccIdx++, dummy.matrix);
    }
  }
  cornerCapInst.instanceMatrix.needsUpdate = true;

  const hubGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.044, 6);
  const deskHub = new THREE.Mesh(hubGeo, whiteMat);
  deskHub.rotation.x = Math.PI * 0.5;
  deskHub.position.set(0, 0.42, -0.31);
  const benchHub = new THREE.Mesh(hubGeo, whiteMat);
  benchHub.rotation.x = Math.PI * 0.5;
  benchHub.position.set(0, 0.27, benchZ);

  // Side X-brace center hub collars (2 desk + 2 bench)
  for (const sx of [-0.64, 0.64]) {
    const sideHub = new THREE.Mesh(hubGeo, whiteMat);
    sideHub.rotation.z = Math.PI * 0.5;
    sideHub.position.set(sx, 0.46, 0);
    group.add(sideHub);
  }
  for (const sx of [-0.56, 0.56]) {
    const sideHub = new THREE.Mesh(hubGeo, whiteMat);
    sideHub.rotation.z = Math.PI * 0.5;
    sideHub.position.set(sx, 0.27, benchZ);
    group.add(sideHub);
  }

  // Instanced desk leg gussets matching bench joint architecture (8 total)
  const deskGussetInst = new THREE.InstancedMesh(benchGussetGeo, primaryMat, 8);
  let dgIdx = 0;
  for (const [lx, lz] of deskLegs) {
    for (const ly of [0.69, 0.24]) {
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set(0, Math.PI * 0.25, 0);
      dummy.scale.set(1.12, 1.12, 1.12);
      dummy.updateMatrix();
      deskGussetInst.setMatrixAt(dgIdx++, dummy.matrix);
    }
  }
  deskGussetInst.instanceMatrix.needsUpdate = true;

  // Per-foot grounded contact shadows (4 desk feet + 4 bench feet = 8)
  const footShadowTex = createFootShadowTexture();
  const footShadowMat = new THREE.MeshBasicMaterial({
    map: footShadowTex,
    transparent: true,
    depthWrite: false,
  });
  const footShadowGeo = new THREE.PlaneGeometry(0.24, 0.24);
  footShadowGeo.rotateX(-Math.PI * 0.5);
  const footShadowInst = new THREE.InstancedMesh(footShadowGeo, footShadowMat, 8);
  let fsIdx = 0;
  for (const [lx, lz] of deskLegs) {
    dummy.position.set(lx, 0.002, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1.1, 1, 1.1);
    dummy.updateMatrix();
    footShadowInst.setMatrixAt(fsIdx++, dummy.matrix);
  }
  for (const [lx, lz] of benchLegs) {
    dummy.position.set(lx, 0.002, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    footShadowInst.setMatrixAt(fsIdx++, dummy.matrix);
  }
  footShadowInst.instanceMatrix.needsUpdate = true;

  group.add(cornerCapInst, deskHub, benchHub, deskGussetInst, footShadowInst);

  disposables.push(
    benchLegGeo,
    benchFootGeo,
    benchJointGeo,
    benchBoltGeo,
    bSideRailGeo,
    bDiagGeo,
    benchTieGeo,
    benchXGeo,
    benchGussetGeo,
    notebookGeo,
    spineGeo,
    setSquareGeo,
    deskStylusGeo,
    cornerCapGeo,
    hubGeo,
    footShadowTex,
    footShadowMat,
    footShadowGeo,
  );

  return {
    group,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
