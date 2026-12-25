/**
 * NumericalArchitecture (Level 9 — Architectural Pixel-Dust Integration)
 *
 * Integrates thousands of mathematically positioned numerical particles
 * (digits 0-9, operators +, −, ×, symbols π, ∑, and geometric pixel blocks)
 * directly onto the EXISTING classroom geometry without rebuilding or
 * replacing any 3D object:
 *   1. Main Educational Board — frame subdivisions, corner Fibonacci arcs, inner rim ticks
 *   2. Classroom Walls — bay borders, Cartesian grid nodes, parametric sine/cos curves, frieze
 *   3. Classroom Floor — tile coordinate intersections, inlay edges, outer polar ring
 *   4. Classroom Ceiling — restrained coffer grid & cross-strut structural markers
 *   5. Classroom Desk — beveled tabletop perimeter, corner joints, truss markers (furniture-local)
 *   6. Classroom Bench — beveled seat perimeter, corner joints, X-brace markers (furniture-local)
 *
 * Uses two batched THREE.Points draw calls (room-space + furniture-local)
 * sharing the single PixelDustSystem sprite atlas and GPU shader.
 */
import * as THREE from 'three';
import {
  buildPixelDustGeometry,
  createDigitAtlas,
  createPixelDustMaterial,
  type ParticleSeed,
  type SharedDustUniforms,
  type ViewportTier,
} from './PixelDustSystem';

export interface NumericalArchitectureHandle {
  roomPoints: THREE.Points;
  furniturePoints: THREE.Points;
  dispose: () => void;
}

const FIBONACCI = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55];
const PHI = (1 + Math.sqrt(5)) / 2;

function pushParticle(
  list: ParticleSeed[],
  x: number,
  y: number,
  z: number,
  digit: number,
  colorType: 0 | 1 | 2,
  size: number,
  index: number,
) {
  // Deterministic start offset for subtle initial convergence, tight to target
  const angle = index * 2.399963; // golden angle
  const offsetR = 0.35 + (index % 7) * 0.08;
  list.push({
    start: [
      x + Math.cos(angle) * offsetR,
      y + Math.sin(angle * 0.7) * offsetR * 0.5,
      z + Math.sin(angle) * offsetR,
    ],
    target: [x, y, z],
    digit: ((digit % 20) + 20) % 20,
    colorType,
    seed: (((index * 0.61803398875) % 1) + 1) % 1,
    size,
  });
}

function sampleSegment(
  list: ParticleSeed[],
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  count: number,
  colorType: 0 | 1 | 2,
  size: number,
  digitOffset: number,
  includeBlocks = true,
) {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    const z = az + (bz - az) * t;
    const isCorner = i === 0 || i === count - 1;
    const digit = isCorner && includeBlocks ? 15 : (digitOffset + i) % 15;
    const c: 0 | 1 | 2 = isCorner ? 1 : i % 4 === 0 ? 2 : colorType;
    pushParticle(list, x, y, z, digit, c, isCorner ? size * 1.18 : size, list.length);
  }
}

function buildMainBoardParticles(list: ParticleSeed[]) {
  const cx = 0;
  const cy = 1.6;
  const zFront = -4.86;
  const halfW = 3.09;
  const halfH = 1.61;

  // Outer frame perimeter subdivisions (6.18 x 3.22)
  sampleSegment(
    list,
    cx - halfW,
    cy + halfH,
    zFront,
    cx + halfW,
    cy + halfH,
    zFront,
    48,
    2,
    0.22,
    0,
  );
  sampleSegment(
    list,
    cx - halfW,
    cy - halfH,
    zFront,
    cx + halfW,
    cy - halfH,
    zFront,
    48,
    2,
    0.22,
    3,
  );
  sampleSegment(
    list,
    cx - halfW,
    cy - halfH,
    zFront,
    cx - halfW,
    cy + halfH,
    zFront,
    26,
    2,
    0.22,
    5,
  );
  sampleSegment(
    list,
    cx + halfW,
    cy - halfH,
    zFront,
    cx + halfW,
    cy + halfH,
    zFront,
    26,
    2,
    0.22,
    7,
  );

  // Inner geometric frame rim (outside text/diagram display area)
  const inW = 2.98;
  const inH = 1.49;
  const zInner = -4.89;
  sampleSegment(
    list,
    cx - inW,
    cy + inH,
    zInner,
    cx + inW,
    cy + inH,
    zInner,
    36,
    1,
    0.19,
    10,
  );
  sampleSegment(
    list,
    cx - inW,
    cy - inH,
    zInner,
    cx + inW,
    cy - inH,
    zInner,
    36,
    1,
    0.19,
    2,
  );

  // Corner Fibonacci spiral & L-bracket structures at all 4 corners
  const cornerX = [-2.95, 2.95];
  const cornerY = [cy - 1.47, cy + 1.47];
  for (let ci = 0; ci < cornerX.length; ci++) {
    for (let cj = 0; cj < cornerY.length; cj++) {
      const kx = cornerX[ci];
      const ky = cornerY[cj];
      const sx = kx < 0 ? 1 : -1;
      const sy = ky < cy ? 1 : -1;
      for (let k = 0; k < 10; k++) {
        const theta = (k / 9) * Math.PI * 0.75;
        const r = 0.09 * Math.pow(PHI, theta / Math.PI);
        const px = kx + sx * r * Math.cos(theta);
        const py = ky + sy * r * Math.sin(theta);
        const digit = k === 0 ? 15 : FIBONACCI[k % FIBONACCI.length] % 10;
        pushParticle(list, px, py, -4.83, digit, k % 2 === 0 ? 1 : 2, 0.21, list.length);
      }
    }
  }
}

function buildNoticeBoardParticles(list: ParticleSeed[]) {
  const cx = 5.22;
  const cy = 1.65;
  const zFront = -4.86;
  // Positioned strictly along outer architectural frame, outside the animated display
  const halfW = 1.14;
  const halfH = 0.82;

  sampleSegment(
    list,
    cx - halfW,
    cy + halfH,
    zFront,
    cx + halfW,
    cy + halfH,
    zFront,
    16,
    2,
    0.18,
    1,
  );
  sampleSegment(
    list,
    cx - halfW,
    cy - halfH,
    zFront,
    cx + halfW,
    cy - halfH,
    zFront,
    16,
    2,
    0.18,
    4,
  );
  sampleSegment(
    list,
    cx - halfW,
    cy - halfH,
    zFront,
    cx - halfW,
    cy + halfH,
    zFront,
    12,
    2,
    0.18,
    6,
  );
  sampleSegment(
    list,
    cx + halfW,
    cy - halfH,
    zFront,
    cx + halfW,
    cy + halfH,
    zFront,
    12,
    2,
    0.18,
    8,
  );
}

function buildWallParticles(list: ParticleSeed[]) {
  const roomW = 14;
  const floorY = -1.6;
  const rearZ = -5.11;

  // 1. Rear wall left & right architectural bays (avoiding center behind boards)
  const rearBays: Array<[number, number]> = [
    [-6.5, -3.92],
    [3.92, 6.5],
  ];
  for (const [x0, x1] of rearBays) {
    const y0 = 0.65;
    const y1 = 4.15;
    const isNoticeBay = x0 > 0;
    sampleSegment(list, x0, y0, rearZ, x1, y0, rearZ, 16, 2, 0.2, 1);
    sampleSegment(list, x0, y1, rearZ, x1, y1, rearZ, 16, 2, 0.2, 4);
    sampleSegment(list, x0, y0, rearZ, x0, y1, rearZ, 20, 2, 0.2, 6);
    sampleSegment(list, x1, y0, rearZ, x1, y1, rearZ, 20, 2, 0.2, 8);

    // Parametric trigonometric sine curve inside left bay, or upper visible region of right bay
    const midX = (x0 + x1) * 0.5;
    const spanX = (x1 - x0) * 0.42;
    for (let i = 0; i < 22; i++) {
      const t = i / 21;
      const u = (t - 0.5) * 2;
      const px = midX + u * spanX;
      const py = isNoticeBay
        ? 3.35 + Math.sin(u * Math.PI * 1.5) * 0.34
        : 2.4 + Math.sin(u * Math.PI * 1.5) * 0.58;
      const digit =
        i % 7 === 0
          ? 16 + (i % 4)
          : i % 5 === 0
            ? 13
            : FIBONACCI[i % FIBONACCI.length] % 10;
      pushParticle(
        list,
        px,
        py,
        rearZ + 0.02,
        digit,
        i % 3 === 0 ? 1 : 2,
        0.2,
        list.length,
      );
    }

    // Cartesian matrix grid nodes inside each rear bay (skip behind NoticeBoard)
    for (let gx = 0; gx < 4; gx++) {
      for (let gy = 0; gy < 5; gy++) {
        const px = x0 + 0.35 + (gx / 3) * (x1 - x0 - 0.7);
        const py = y0 + 0.4 + (gy / 4) * (y1 - y0 - 0.8);
        if (isNoticeBay && py < 2.75) continue;
        pushParticle(list, px, py, rearZ + 0.01, (gx + gy) % 10, 0, 0.17, list.length);
      }
    }
  }

  // Rear upper frieze Fibonacci sequence (y = 4.45)
  for (let i = 0; i < 24; i++) {
    const x = -5.8 + (i / 23) * 11.6;
    const digit = i % 4 === 0 ? 14 : FIBONACCI[i % FIBONACCI.length] % 10;
    pushParticle(
      list,
      x,
      4.45,
      rearZ + 0.03,
      digit,
      i % 2 === 0 ? 1 : 2,
      0.21,
      list.length,
    );
  }

  // Rear wainscot rail coordinate markers (y = -0.45)
  for (let i = 0; i < 28; i++) {
    const x = -6.4 + (i / 27) * 12.8;
    pushParticle(
      list,
      x,
      floorY + 1.15,
      rearZ + 0.06,
      i % 10,
      i % 3 === 0 ? 1 : 2,
      0.18,
      list.length,
    );
  }

  // 2. Left & Right side walls (x = ±6.91) aligned strictly to 3D bay frames
  const sideBayZ: Array<[number, number]> = [
    [-5.08, -2.82],
    [-1.94, 0.34],
    [1.26, 3.54],
  ];
  for (const sign of [-1, 1]) {
    const wx = sign * (roomW * 0.5 - 0.09);
    for (const [z0, z1] of sideBayZ) {
      sampleSegment(list, wx, 0.65, z0, wx, 0.65, z1, 14, 2, 0.19, 2);
      sampleSegment(list, wx, 4.15, z0, wx, 4.15, z1, 14, 2, 0.19, 5);

      // Parametric cosine wave along each side bay
      const midZ = (z0 + z1) * 0.5;
      const spanZ = (z1 - z0) * 0.44;
      for (let i = 0; i < 18; i++) {
        const u = (i / 17 - 0.5) * 2;
        const pz = midZ + u * spanZ;
        const py = 2.4 + Math.cos(u * Math.PI * 1.5) * 0.5;
        pushParticle(
          list,
          wx,
          py,
          pz,
          (i + 3) % 15,
          i % 3 === 0 ? 1 : 2,
          0.19,
          list.length,
        );
      }
    }

    // Side wainscot rail markers
    for (let i = 0; i < 20; i++) {
      const pz = -4.6 + (i / 19) * 9.8;
      pushParticle(list, wx, floorY + 1.15, pz, i % 10, 2, 0.18, list.length);
    }
  }
}

function buildFloorParticles(list: ParticleSeed[]) {
  const floorY = -1.582;
  const roomW = 14;
  const roomD = 12;
  const rearZ = -5.2;
  const tileCols = 10;
  const tileRows = 8;
  const tileW = roomW / tileCols;
  const tileD = roomD / tileRows;

  // Exclude Sasha's center stance zone so her silhouette stays clean
  const isNearSasha = (x: number, z: number) => {
    const dx = x;
    const dz = z + 1.1;
    return dx * dx + dz * dz < 1.35 * 1.35;
  };

  // 1. Tile coordinate grid intersections
  for (let r = 1; r < tileRows; r++) {
    for (let c = 1; c < tileCols; c++) {
      const x = -roomW * 0.5 + c * tileW;
      const z = rearZ + r * tileD;
      if (isNearSasha(x, z)) continue;
      const digit = (r + c) % 10;
      pushParticle(
        list,
        x,
        floorY,
        z,
        digit,
        (r + c) % 2 === 0 ? 1 : 2,
        0.21,
        list.length,
      );
      // Micro 4-point cross coordinate markers around major intersections
      if ((r + c) % 2 === 0) {
        for (const [dx, dz] of [
          [0.12, 0],
          [-0.12, 0],
          [0, 0.12],
          [0, -0.12],
        ]) {
          pushParticle(list, x + dx, floorY, z + dz, 15, 2, 0.13, list.length);
        }
      }
    }
  }

  // 2. Longitudinal floor inlay edges (x = -4.2, -1.4, 1.4, 4.2)
  for (const ix of [-4.2, -1.4, 1.4, 4.2]) {
    for (let i = 0; i < 24; i++) {
      const z = -4.8 + (i / 23) * 10.6;
      if (isNearSasha(ix, z)) continue;
      pushParticle(list, ix, floorY, z, i % 15, i % 3 === 0 ? 1 : 2, 0.18, list.length);
    }
  }

  // 3. Transverse floor inlay edges (z = -3.7, -0.7, 2.3)
  for (const iz of [-3.7, -0.7, 2.3]) {
    for (let i = 0; i < 28; i++) {
      const x = -6.4 + (i / 27) * 12.8;
      if (isNearSasha(x, iz)) continue;
      pushParticle(
        list,
        x,
        floorY,
        iz,
        (i + 2) % 15,
        i % 4 === 0 ? 1 : 2,
        0.18,
        list.length,
      );
    }
  }

  // 4. Outer polar π-ring around classroom center
  for (const radius of [2.1, 3.0]) {
    const steps = radius > 2.5 ? 36 : 24;
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = -1.1 + Math.sin(angle) * radius;
      if (Math.abs(x) > 6.5 || z < -4.8 || z > 5.8) continue;
      const digit = i % 6 === 0 ? 13 : i % 10;
      pushParticle(list, x, floorY, z, digit, i % 3 === 0 ? 1 : 2, 0.19, list.length);
    }
  }
}

function buildCeilingParticles(list: ParticleSeed[]) {
  const ceilingY = 5.1;
  const cols = [-5.25, -1.75, 1.75, 5.25];
  const rows = [-2.1, 0.5, 3.1];

  // Restrained coffer corner & cross-strut numerical markers
  for (const cx of cols) {
    for (const cz of rows) {
      for (const [dx, dz] of [
        [-1.35, -0.95],
        [1.35, -0.95],
        [-1.35, 0.95],
        [1.35, 0.95],
      ]) {
        pushParticle(list, cx + dx, ceilingY, cz + dz, 15, 2, 0.2, list.length);
      }
      sampleSegment(
        list,
        cx - 1.2,
        ceilingY,
        cz - 0.95,
        cx + 1.2,
        ceilingY,
        cz - 0.95,
        7,
        2,
        0.17,
        1,
        false,
      );
      sampleSegment(
        list,
        cx - 1.2,
        ceilingY,
        cz + 0.95,
        cx + 1.2,
        ceilingY,
        cz + 0.95,
        7,
        2,
        0.17,
        4,
        false,
      );
    }
  }
}

function buildFurnitureLocalParticles(list: ParticleSeed[]) {
  // ── 5. Desk (local to furniture.group) ────────────────────────────────────
  // Beveled perimeter collar (1.54 x 0.84 at y = 0.832)
  const deskY = 0.832;
  const dx = 0.77;
  const dz = 0.42;
  sampleSegment(list, -dx, deskY, -dz, dx, deskY, -dz, 18, 1, 0.15, 0);
  sampleSegment(list, -dx, deskY, dz, dx, deskY, dz, 18, 1, 0.15, 3);
  sampleSegment(list, -dx, deskY, -dz, -dx, deskY, dz, 10, 2, 0.15, 6);
  sampleSegment(list, dx, deskY, -dz, dx, deskY, dz, 10, 2, 0.15, 8);

  // Desk leg corner joints & side truss cross-brace intersections
  for (const lx of [-0.64, 0.64]) {
    for (const lz of [-0.31, 0.31]) {
      pushParticle(list, lx, 0.735, lz, 15, 1, 0.17, list.length);
      pushParticle(list, lx, 0.2, lz, 15, 2, 0.17, list.length);
    }
    pushParticle(list, lx, 0.46, 0, 12, 1, 0.17, list.length); // × at side X-brace
  }

  // ── 6. Bench (local to furniture.group, benchZ = 0.78) ────────────────────
  const benchZ = 0.78;
  const benchY = 0.495;
  const bx = 0.69;
  const bz = 0.26;
  sampleSegment(list, -bx, benchY, benchZ - bz, bx, benchY, benchZ - bz, 16, 1, 0.15, 1);
  sampleSegment(list, -bx, benchY, benchZ + bz, bx, benchY, benchZ + bz, 16, 1, 0.15, 4);
  sampleSegment(list, -bx, benchY, benchZ - bz, -bx, benchY, benchZ + bz, 8, 2, 0.15, 7);
  sampleSegment(list, bx, benchY, benchZ - bz, bx, benchY, benchZ + bz, 8, 2, 0.15, 9);

  // Bench corner joints & center X-brace intersection
  for (const lx of [-0.56, 0.56]) {
    for (const lz of [benchZ - 0.15, benchZ + 0.15]) {
      pushParticle(list, lx, 0.42, lz, 15, 1, 0.16, list.length);
      pushParticle(list, lx, 0.16, lz, 15, 2, 0.16, list.length);
    }
  }
  pushParticle(list, 0, 0.29, benchZ, 12, 1, 0.18, list.length);
}

function applyAdaptiveDensity(
  particles: ParticleSeed[],
  tier: ViewportTier,
): ParticleSeed[] {
  if (tier === 'desktop') return particles;
  const stride = tier === 'tablet' ? 2 : 3;
  return particles.filter((_, idx) => idx % stride === 0);
}

function tagAnimMode(list: ParticleSeed[], startIdx: number, animMode: number) {
  for (let i = startIdx; i < list.length; i++) {
    list[i].animMode = animMode;
  }
}

export function createNumericalArchitecture(
  sharedUniforms: SharedDustUniforms,
  tier: ViewportTier,
): NumericalArchitectureHandle {
  const atlas = createDigitAtlas();

  const roomRaw: ParticleSeed[] = [];
  buildMainBoardParticles(roomRaw);
  if (tier !== 'mobile') {
    buildNoticeBoardParticles(roomRaw);
  }
  tagAnimMode(roomRaw, 0, 0);

  const wallStart = roomRaw.length;
  buildWallParticles(roomRaw);
  tagAnimMode(roomRaw, wallStart, 1);

  const floorStart = roomRaw.length;
  buildFloorParticles(roomRaw);
  tagAnimMode(roomRaw, floorStart, 2);

  const ceilingStart = roomRaw.length;
  buildCeilingParticles(roomRaw);
  tagAnimMode(roomRaw, ceilingStart, 3);

  const furnitureRaw: ParticleSeed[] = [];
  buildFurnitureLocalParticles(furnitureRaw);
  tagAnimMode(furnitureRaw, 0, 4);

  const roomSeeds = applyAdaptiveDensity(roomRaw, tier);
  const furnitureSeeds = applyAdaptiveDensity(furnitureRaw, tier);

  const roomGeo = buildPixelDustGeometry(roomSeeds);
  const furnitureGeo = buildPixelDustGeometry(furnitureSeeds);

  const roomMat = createPixelDustMaterial(atlas, sharedUniforms, [0.0, 1.0], {
    baseOpacity: 0.72,
    pointScale: tier === 'mobile' ? 0.85 : 1.0,
    driftScale: 0.18,
    fogDensity: 0.025,
  });

  const furnitureMat = createPixelDustMaterial(atlas, sharedUniforms, [0.0, 1.0], {
    baseOpacity: 0.8,
    pointScale: tier === 'mobile' ? 0.85 : 1.0,
    driftScale: 0.14,
    fogDensity: 0.025,
  });

  const roomPoints = new THREE.Points(roomGeo, roomMat);
  roomPoints.frustumCulled = false;

  const furniturePoints = new THREE.Points(furnitureGeo, furnitureMat);
  furniturePoints.frustumCulled = false;

  return {
    roomPoints,
    furniturePoints,
    dispose: () => {
      atlas.dispose();
      roomGeo.dispose();
      furnitureGeo.dispose();
      roomMat.dispose();
      furnitureMat.dispose();
    },
  };
}
