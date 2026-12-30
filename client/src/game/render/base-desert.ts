import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { TICK_RATE, type BaseVehicleDef } from '@calindra-strike/shared';
import { BASE_HALF_X, BASE_HALF_Z } from '../../../../shared/src/maps/base/geometry.ts';
import {
  DUNE_OUTER_HALF,
  FENCE_HALF_X,
  FENCE_HALF_Z,
  GATE_CHECKPOINTS,
  ROAD_BOTTOM_Y,
  ROAD_TOP_Y,
  WATCHTOWERS,
  WATCHTOWER_DECK_THICKNESS,
  WATCHTOWER_DECK_Y,
  WATCHTOWER_WALL_CAP_TOP_Y,
  buildDesertScatter,
  duneHeight,
  patrolJeepPose,
  searchlightPoseAt,
  type GateSignSpec,
  type WatchtowerSpec,
} from './base-desert-layout.ts';
import { ColoredBuilder } from './base-hazard-shared.ts';
import { VehiclesView } from './base-vehicles.ts';
import { DEFAULT_QUALITY, QUALITY, type QualityProfile } from './quality.ts';

const PI = Math.PI;
const TAU = PI * 2;
const HALF_PI = PI / 2;

const SAND_COLOR = 0x9c8b6c;
const ROCK_COLOR = 0x8a6a48;
const CACTUS_COLOR = 0x48663a;
const BUSH_COLOR = 0x7d7142;

const GUARD_WALL_COLOR = 0x7d8272;
const GUARD_ROOF_COLOR = 0x3f4633;
const GUARD_GLASS_COLOR = 0x10202a;
const PEDESTAL_COLOR = 0x33392b;
const BARRIER_WHITE = 0xd8dcd4;
const BARRIER_RED = 0xc3221a;
const POLE_COLOR = 0x4b5148;
const SIGN_FRAME_COLOR = 0x1d2220;
const FLOOD_LENS_ON = 0xffe9bd;
const FLOOD_LENS_OFF = 0x3b3830;

const TOWER_OLIVE = 0x3f4a2e;
const TOWER_STEEL = 0x2b2e2a;
const HEAD_SHELL_COLOR = 0x8d958a;
const HEAD_LENS_ON = 0xf4f8ff;
const HEAD_LENS_OFF = 0x2c3033;

const BEAM_CONE_COLOR = 0xcfe0ff;
const BEAM_DISC_COLOR = 0xdfe9ff;
const BEAM_CORE_COLOR = 0xeef4ff;
const BEAM_CONE_OPACITY = 0.08;
const BEAM_DISC_OPACITY = 0.22;
const BEAM_CORE_OPACITY = 0.16;
const BEAM_DISC_Y = 2.0;
const BEAM_CORE_Y = 3.1;

const PATROL_HEADLIGHT_COLOR = 0xfff3d0;
const PATROL_CONE_COLOR = 0xffe9bd;
const PATROL_CONE_OPACITY = 0.065;

const PATROL_JEEP_DEF: BaseVehicleDef = {
  id: 'patrol-jeep',
  kind: 'jeep',
  camo: 'deserto',
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  footprint: { width: 148, height: 64, depth: 80 },
};

const UP = new THREE.Vector3(0, 1, 0);

function subdivide(from: number, to: number, steps: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < steps; i++) out.push(from + ((to - from) * i) / steps);
  return out;
}

/** Single watertight dune grid strictly beyond the desert barbed-wire fence, skipping the interior rectangle. */
function buildDuneGeometry(): THREE.BufferGeometry {
  const xs = [
    ...subdivide(-DUNE_OUTER_HALF, -FENCE_HALF_X, 12),
    ...subdivide(-FENCE_HALF_X, FENCE_HALF_X, 24),
    ...subdivide(FENCE_HALF_X, DUNE_OUTER_HALF, 12),
    DUNE_OUTER_HALF,
  ];
  const zs = [
    ...subdivide(-DUNE_OUTER_HALF, -FENCE_HALF_Z, 14),
    ...subdivide(-FENCE_HALF_Z, FENCE_HALF_Z, 20),
    ...subdivide(FENCE_HALF_Z, DUNE_OUTER_HALF, 14),
    DUNE_OUTER_HALF,
  ];

  const cols = xs.length;
  const rows = zs.length;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const uvScale = 1 / 420;

  for (let j = 0; j < rows; j++) {
    const z = zs[j];
    for (let i = 0; i < cols; i++) {
      const x = xs[i];
      const idx = j * cols + i;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = duneHeight(x, z);
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = x * uvScale;
      uvs[idx * 2 + 1] = z * uvScale;
    }
  }

  const indices: number[] = [];
  for (let j = 0; j < rows - 1; j++) {
    const inMidZ = j >= 14 && j < 34;
    for (let i = 0; i < cols - 1; i++) {
      const inMidX = i >= 12 && i < 36;
      if (inMidX && inMidZ) continue;
      const a = j * cols + i;
      const b = (j + 1) * cols + i;
      const c = (j + 1) * cols + (i + 1);
      const d = j * cols + (i + 1);
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createSandTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const n = 256;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#9c8b6c';
  g.fillRect(0, 0, n, n);
  for (let y = 0; y < n; y++) {
    const v = Math.sin((y / n) * TAU * 16 + Math.sin(y * 0.05) * 1.4);
    g.fillStyle = v > 0 ? `rgba(196,178,144,${(v * 0.16).toFixed(3)})` : `rgba(88,72,50,${(-v * 0.14).toFixed(3)})`;
    g.fillRect(0, y, n, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createRoadTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return null;

  g.fillStyle = '#3b3a36';
  g.fillRect(0, 0, w, h);

  // Subtle asphalt grain and desert dust edging.
  for (let i = 0; i < 3200; i++) {
    const rx = ((i * 7919) % w);
    const ry = ((i * 104729) % h);
    g.fillStyle = i % 2 === 0 ? 'rgba(255,245,220,0.06)' : 'rgba(20,18,16,0.1)';
    g.fillRect(rx, ry, 2, 2);
  }
  const edgeTop = g.createLinearGradient(0, 0, 0, 26);
  edgeTop.addColorStop(0, 'rgba(156,139,108,0.65)');
  edgeTop.addColorStop(1, 'rgba(156,139,108,0)');
  g.fillStyle = edgeTop;
  g.fillRect(0, 0, w, 26);
  const edgeBot = g.createLinearGradient(0, h, 0, h - 26);
  edgeBot.addColorStop(0, 'rgba(156,139,108,0.65)');
  edgeBot.addColorStop(1, 'rgba(156,139,108,0)');
  g.fillStyle = edgeBot;
  g.fillRect(0, h - 26, w, 26);

  // Faded white shoulder lines and dashed yellow centre line.
  g.fillStyle = '#cfc8b4';
  g.fillRect(0, 12, w, 4);
  g.fillRect(0, h - 16, w, 4);
  g.fillStyle = '#d6b23a';
  for (let x = 24; x < w; x += 128) g.fillRect(x, h / 2 - 4, 72, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Soft radial glow texture built purely from a `Uint8Array` (works identically in browser and Node). */
function createDiscTexture(): THREE.DataTexture {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(((x + 0.5) * 2) / size - 1, ((y + 0.5) * 2) / size - 1);
      const falloff = Math.max(0, 1 - r);
      const alpha = Math.round(255 * falloff * falloff);
      const off = (y * size + x) * 4;
      pixels[off] = 255;
      pixels[off + 1] = 255;
      pixels[off + 2] = 255;
      pixels[off + 3] = alpha;
    }
  }
  const tex = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function drawGateSignTile(g: CanvasRenderingContext2D, sign: GateSignSpec, ox: number): void {
  g.save();
  g.translate(ox, 0);
  g.scale(256 / 512, 192 / 384);

  const restricted = sign.kind === 'restricted';
  g.fillStyle = '#ffd023';
  g.fillRect(0, 0, 512, 384);
  g.strokeStyle = '#15150d';
  g.lineWidth = 14;
  g.strokeRect(14, 14, 484, 356);

  g.fillStyle = '#15150d';
  g.save();
  g.translate(256, 128);
  if (restricted) {
    g.fillStyle = '#b81f16';
    g.beginPath();
    g.arc(0, 4, 92, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(-62, -13, 124, 34);
  } else {
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      const a = -HALF_PI + PI / 3 + i * 2.0944;
      g.arc(0, 0, 88, a - 0.5236, a + 0.5236);
      g.arc(0, 0, 27, a + 0.5236, a - 0.5236, true);
      g.fill();
    }
    g.beginPath();
    g.arc(0, 0, 17, 0, TAU);
    g.fill();
  }
  g.restore();

  if (restricted) {
    g.fillStyle = '#b81f16';
    g.fillRect(21, 240, 470, 123);
    g.fillStyle = '#ffffff';
  }
  g.textAlign = 'center';
  g.font = '700 62px "Saira Condensed", "Arial Narrow", Arial, sans-serif';
  g.fillText(sign.title, 256, 302, 450);
  g.font = '600 34px Barlow, Arial, sans-serif';
  g.fillText(sign.subtitle, 256, 346, 450);
  g.restore();
}

function createGateSignAtlas(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const g = canvas.getContext('2d');
  if (!g) return null;
  drawGateSignTile(g, GATE_CHECKPOINTS[0].signs[0], 0);
  drawGateSignTile(g, GATE_CHECKPOINTS[0].signs[1], 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function addStrut(
  b: ColoredBuilder,
  a: readonly [number, number, number],
  c: readonly [number, number, number],
  thickness: number,
  color: number,
): void {
  const va = new THREE.Vector3(a[0], a[1], a[2]);
  const vc = new THREE.Vector3(c[0], c[1], c[2]);
  const dir = vc.clone().sub(va);
  const len = dir.length();
  if (len < 1e-4) return;
  const quat = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
  const mid = va.add(vc).multiplyScalar(0.5);
  const m = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  b.addMatrix(new THREE.BoxGeometry(thickness, len, thickness), color, m);
}

function addBoxRange(
  b: ColoredBuilder,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  color: number,
): void {
  b.box(maxX - minX, maxY - minY, maxZ - minZ, color, {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    z: (minZ + maxZ) / 2,
  });
}

function buildGateRoadsGeometry(): THREE.BufferGeometry {
  const pieces: THREE.BufferGeometry[] = [];
  const h = ROAD_TOP_Y - ROAD_BOTTOM_Y;
  const cy = (ROAD_TOP_Y + ROAD_BOTTOM_Y) / 2;
  for (const cp of GATE_CHECKPOINTS) {
    const w = cp.road.maxX - cp.road.minX;
    const d = cp.road.maxZ - cp.road.minZ;
    const geo = new THREE.PlaneGeometry(w, d).rotateX(-HALF_PI);
    const uv = geo.getAttribute('uv');
    const repeats = w / 340;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * repeats);
    geo.translate((cp.road.minX + cp.road.maxX) / 2, ROAD_TOP_Y, (cp.road.minZ + cp.road.maxZ) / 2);
    pieces.push(geo);

    const skirt = new THREE.BoxGeometry(w, h, d);
    skirt.translate((cp.road.minX + cp.road.maxX) / 2, cy - 0.05, (cp.road.minZ + cp.road.maxZ) / 2);
    // Keep only side walls by scaling top UV to dark asphalt corner so the skirt edge never z-fights the painted plane.
    const suv = skirt.getAttribute('uv');
    for (let i = 0; i < suv.count; i++) suv.setXY(i, 0.05, 0.5);
    const nonIdx = skirt.toNonIndexed();
    skirt.dispose();
    const nonIdxPlane = geo.toNonIndexed();
    geo.dispose();
    pieces[pieces.length - 1] = nonIdxPlane;
    pieces.push(nonIdx);
  }
  const merged = mergeGeometries(pieces, false);
  for (const p of pieces) p.dispose();
  if (!merged) throw new Error('Failed to merge gate roads');
  merged.computeBoundingSphere();
  return merged;
}

function buildCheckpointsGeometries(): {
  body: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  lenses: THREE.BufferGeometry;
  signFaces: THREE.BufferGeometry;
} {
  const body = new ColoredBuilder();
  const glass = new ColoredBuilder();
  const lenses = new ColoredBuilder();
  const signPieces: THREE.BufferGeometry[] = [];
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const mat = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);

  for (const cp of GATE_CHECKPOINTS) {
    const s = cp.side;
    addBoxRange(body, cp.guardPost.minX, cp.guardPost.minY, cp.guardPost.minZ, cp.guardPost.maxX, cp.guardPost.maxY, cp.guardPost.maxZ, GUARD_WALL_COLOR);
    addBoxRange(body, cp.guardRoof.minX, cp.guardRoof.minY, cp.guardRoof.minZ, cp.guardRoof.maxX, cp.guardRoof.maxY, cp.guardRoof.maxZ, GUARD_ROOF_COLOR);
    for (const win of cp.guardWindows) {
      glass.box(win.w, win.h, win.d, GUARD_GLASS_COLOR, { x: win.x, y: win.y, z: win.z });
    }

    addBoxRange(body, cp.barrierPedestal.minX, cp.barrierPedestal.minY, cp.barrierPedestal.minZ, cp.barrierPedestal.maxX, cp.barrierPedestal.maxY, cp.barrierPedestal.maxZ, PEDESTAL_COLOR);
    const pivotMat = new THREE.Matrix4().compose(
      new THREE.Vector3(cp.barrierPivot.x, cp.barrierPivot.y, cp.barrierPivot.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(cp.barrierPivot.liftRad, cp.barrierPivot.yaw, 0, 'YXZ')),
      one,
    );
    for (let i = 0; i < 9; i++) {
      const seg = new THREE.BoxGeometry(7.5, 7.5, 30);
      seg.translate(0, 0, -23 - i * 30);
      body.addMatrix(seg, i % 2 === 0 ? BARRIER_WHITE : BARRIER_RED, pivotMat);
    }

    for (const fl of cp.floodlights) {
      addBoxRange(body, fl.poleMinX, 0, fl.poleMinZ, fl.poleMaxX, 248, fl.poleMaxZ, POLE_COLOR);
      body.box(32, 6, 6, POLE_COLOR, { x: fl.x + s * 20.6, y: 243, z: fl.z });
      const rz = -0.5 * s;
      body.box(16, 18, 50, POLE_COLOR, { x: fl.x + s * 44, y: 240, z: fl.z, rz });
      lenses.box(14, 1.2, 46, FLOOD_LENS_ON, {
        x: fl.x + s * (44 + 10.5 * Math.sin(0.5)),
        y: 240 - 10.5 * Math.cos(0.5),
        z: fl.z,
        rz,
      });
    }

    for (const sign of cp.signs) {
      const h = sign.width * 0.75;
      euler.set(0, sign.yaw, 0);
      quat.setFromEuler(euler);
      mat.compose(new THREE.Vector3(sign.x, sign.y, sign.z), quat, one);

      const frame = new THREE.BoxGeometry(sign.width + 4, h + 4, 0.8);
      frame.translate(0, 0, -0.8);
      body.addMatrix(frame, SIGN_FRAME_COLOR, mat);

      const plane = new THREE.PlaneGeometry(sign.width, h).toNonIndexed();
      const uv = plane.getAttribute('uv');
      const u0 = sign.kind === 'restricted' ? 0.5 : 0;
      const u1 = u0 + 0.5;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) > 0.5 ? u1 : u0);
      plane.applyMatrix4(mat);
      signPieces.push(plane);
    }
  }

  const bodyGeo = body.merge();
  const glassGeo = glass.merge();
  const lensGeo = lenses.merge();
  const signFaces = mergeGeometries(signPieces, false);
  for (const p of signPieces) p.dispose();
  if (!bodyGeo || !glassGeo || !lensGeo || !signFaces) throw new Error('Failed to build gate checkpoints');
  signFaces.computeBoundingSphere();
  return { body: bodyGeo, glass: glassGeo, lenses: lensGeo, signFaces };
}

function addWatchtower(b: ColoredBuilder, t: WatchtowerSpec): void {
  const { cx, cz, sx, sz } = t;
  const deckMidY = WATCHTOWER_DECK_Y + WATCHTOWER_DECK_THICKNESS / 2;
  const deckTopY = WATCHTOWER_DECK_Y + WATCHTOWER_DECK_THICKNESS;

  // Heavy corner cap gripping the top of the perimeter wall corner (y = 232..260).
  b.box(52, 28, 52, TOWER_OLIVE, { x: cx, y: WATCHTOWER_WALL_CAP_TOP_Y - 14, z: cz });

  // Four flared steel corner legs from the wall cap up to the cabin deck.
  const bOff = 21;
  const tOff = 56;
  for (const u of [-1, 1] as const) {
    for (const v of [-1, 1] as const) {
      addStrut(b, [cx + u * bOff, WATCHTOWER_WALL_CAP_TOP_Y - 1, cz + v * bOff], [cx + u * tOff, WATCHTOWER_DECK_Y, cz + v * tOff], 7, TOWER_STEEL);
    }
  }

  // Horizontal collars and diagonal X-braces along all four truss faces.
  const lerpOff = (y: number): number => bOff + ((y - WATCHTOWER_WALL_CAP_TOP_Y) / (WATCHTOWER_DECK_Y - WATCHTOWER_WALL_CAP_TOP_Y)) * (tOff - bOff);
  for (const y of [300, 340] as const) {
    const w = lerpOff(y);
    for (const u of [-1, 1] as const) {
      addStrut(b, [cx - w + 2.5, y, cz + u * w], [cx + w - 2.5, y, cz + u * w], 4.5, TOWER_STEEL);
      addStrut(b, [cx + u * w, y, cz - w + 2.5], [cx + u * w, y, cz + w - 2.5], 4.5, TOWER_STEEL);
    }
  }
  const bands: readonly (readonly [number, number])[] = [[WATCHTOWER_WALL_CAP_TOP_Y + 4, 298], [302, 338], [342, WATCHTOWER_DECK_Y - 4]];
  for (const [y0, y1] of bands) {
    const w0 = lerpOff(y0) - 0.6;
    const w1 = lerpOff(y1) - 0.6;
    for (const u of [-1, 1] as const) {
      addStrut(b, [cx - w0 + 3, y0, cz + u * w0], [cx + w1 - 3, y1, cz + u * w1], 3.2, TOWER_STEEL);
      addStrut(b, [cx + u * w0, y0, cz - w0 + 3], [cx + u * w1, y1, cz + w1 - 3], 3.2, TOWER_STEEL);
    }
  }

  // Cabin floor deck (y = 374..382), inset parapet walls, inner roof posts and hipped roof.
  b.box(132, WATCHTOWER_DECK_THICKNESS, 132, TOWER_OLIVE, { x: cx, y: deckMidY, z: cz });
  for (const u of [-1, 1] as const) {
    b.box(124, 34, 5, TOWER_OLIVE, { x: cx, y: deckTopY + 17.2, z: cz + u * 59.5 });
    b.box(5, 34, 113.6, TOWER_OLIVE, { x: cx + u * 59.5, y: deckTopY + 17.2, z: cz });
    for (const v of [-1, 1] as const) {
      b.box(5, 78, 5, TOWER_STEEL, { x: cx + u * 54, y: deckTopY + 39.2, z: cz + v * 54 });
    }
  }
  b.cone(108, 36, 4, TOWER_OLIVE, { x: cx, y: deckTopY + 96.2, z: cz, ry: PI / 4 });

  // Lower vertical ladder inside the east/west wall corner up to wall top, with tie brackets.
  const ladX = sx * (BASE_HALF_X - 6);
  const ladZ1 = sz * (BASE_HALF_Z - 34.6);
  const ladZ2 = sz * (BASE_HALF_Z - 12.6);
  const ladMidZ = (ladZ1 + ladZ2) / 2;
  for (const z of [ladZ1, ladZ2]) b.box(2.4, 244, 2.4, TOWER_STEEL, { x: ladX, y: 124, z });
  for (let y = 14; y <= 238; y += 16) b.box(2.0, 2.4, 20, TOWER_STEEL, { x: ladX, y, z: ladMidZ });
  for (const y of [80, 160, 234] as const) {
    for (const z of [ladZ1, ladZ2]) b.box(5.5, 2.4, 2.4, TOWER_STEEL, { x: sx * (BASE_HALF_X - 3), y, z });
  }

  // Upper inclined ladder rising between the corner legs from the wall cap up to the cabin deck rim.
  const lowX = sx * BASE_HALF_X;
  const highX = cx - sx * 59;
  for (const off of [-10.5, 10.5] as const) {
    addStrut(b, [lowX, WATCHTOWER_WALL_CAP_TOP_Y, cz + off], [highX, WATCHTOWER_DECK_Y, cz + off], 2.4, TOWER_STEEL);
  }
  for (let i = 1; i <= 7; i++) {
    const u = i / 8;
    const rx = lowX + (highX - lowX) * u;
    const ry = WATCHTOWER_WALL_CAP_TOP_Y + (WATCHTOWER_DECK_Y - WATCHTOWER_WALL_CAP_TOP_Y) * u;
    b.box(2.2, 2.2, 19.6, TOWER_STEEL, { x: rx, y: ry, z: cz });
  }
}

function buildWatchtowersGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  for (const tower of WATCHTOWERS) addWatchtower(b, tower);
  const geo = b.merge();
  if (!geo) throw new Error('Empty watchtowers geometry');
  return geo;
}

function buildSearchlightConeGeometry(): THREE.BufferGeometry {
  // Narrow tip at z = 0 (at the lens) widening to radius 1 at z = 1 (ground target).
  const geo = new THREE.CylinderGeometry(0.11, 1, 1, 24, 1, true).rotateX(-HALF_PI).translate(0, 0, 0.5);
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const fade = 1 - 0.85 * Math.max(0, Math.min(1, z));
    colors[i * 3] = fade;
    colors[i * 3 + 1] = fade;
    colors[i * 3 + 2] = fade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function buildHeadlightConeGeometry(): THREE.BufferGeometry {
  // Narrow tip at x = 0 (at the jeep headlight) widening to radius 1 at x = 1.
  const geo = new THREE.CylinderGeometry(0.11, 1, 1, 18, 1, true).rotateZ(HALF_PI).translate(0.5, 0, 0);
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const fade = 1 - 0.9 * Math.max(0, Math.min(1, x));
    colors[i * 3] = fade;
    colors[i * 3 + 1] = fade;
    colors[i * 3 + 2] = fade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

interface SearchlightHead {
  readonly tower: WatchtowerSpec;
  readonly group: THREE.Group;
  readonly lensMat: THREE.MeshBasicMaterial;
}

interface BeamBundle {
  readonly coneGeo: THREE.BufferGeometry;
  readonly coneMat: THREE.MeshBasicMaterial;
  readonly discGeo: THREE.BufferGeometry;
  readonly discTex: THREE.DataTexture;
  readonly discMat: THREE.MeshBasicMaterial;
  readonly coreMat: THREE.MeshBasicMaterial;
  readonly cones: THREE.Mesh[];
  readonly discs: THREE.Mesh[];
  readonly cores: THREE.Mesh[];
  readonly jeepConeGeo: THREE.BufferGeometry;
  readonly jeepConeMat: THREE.MeshBasicMaterial;
  readonly jeepCones: THREE.Mesh[];
}

/**
 * Outdoor desert surroundings of Base Militar: low dunes, rocks and cacti beyond the fence, east/west gate checkpoints
 * with painted roads, guard posts, boom barriers, floodlights and warning signs, a patrolling desert jeep reusing
 * `VehiclesView`, and four perimeter-corner watchtowers with sweeping searchlights clamped out of closed rooms.
 * Zero lights, zero shadow casters on the desert/checkpoint/tower geometry, and beams gated on `searchlightBeams`.
 */
/** A cactus limb of unit height round its middle: full width along most of its length and rounded at both ends. */
function cactusLimbGeometry(radius: number, sides: number): THREE.LatheGeometry {
  const profile = ([[0, -0.5], [0.7, -0.47], [1, -0.4], [1, 0.4], [0.86, 0.46], [0.5, 0.49], [0, 0.5]] as const)
    .map(([r, y]) => new THREE.Vector2(r * radius, y));
  return new THREE.LatheGeometry(profile, sides);
}

export class BaseDesertView {
  readonly group = new THREE.Group();
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly floodLensMat: THREE.MeshBasicMaterial;
  private readonly heads: SearchlightHead[] = [];
  private readonly patrolJeep: VehiclesView;
  private readonly patrolJeepRoot = new THREE.Group();
  private beamsEnabled: boolean;
  private beams: BeamBundle | null = null;
  private lastTick = 0;
  private lastPowered = true;
  private darkness = 0;
  private disposed = false;

  constructor(profile: QualityProfile = QUALITY[DEFAULT_QUALITY]) {
    this.group.name = 'base-desert';
    this.beamsEnabled = profile.searchlightBeams;

    // 1. Dunes beyond the desert fence
    const sandTex = createSandTexture();
    if (sandTex) this.ownedTextures.push(sandTex);
    const duneGeo = buildDuneGeometry();
    const duneMat = new THREE.MeshStandardMaterial({
      ...(sandTex ? { map: sandTex } : { color: SAND_COLOR }),
      roughness: 1,
    });
    this.ownedGeometries.push(duneGeo);
    this.ownedMaterials.push(duneMat);
    const dunes = new THREE.Mesh(duneGeo, duneMat);
    dunes.name = 'desert-dunes';
    dunes.receiveShadow = true;
    this.group.add(dunes);

    // 2. Rocks, saguaro cacti and scrub bushes beyond the fence
    const scatter = buildDesertScatter();
    const dummy = new THREE.Object3D();
    const addScatter = (
      name: string,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      list: readonly { readonly x: number; readonly y: number; readonly z: number; readonly sx: number; readonly sy: number; readonly sz: number; readonly yaw?: number }[],
    ): void => {
      if (list.length === 0) {
        geo.dispose();
        mat.dispose();
        return;
      }
      this.ownedGeometries.push(geo);
      this.ownedMaterials.push(mat);
      const inst = new THREE.InstancedMesh(geo, mat, list.length);
      inst.name = name;
      inst.receiveShadow = true;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.yaw ?? 0, 0);
        dummy.scale.set(p.sx, p.sy, p.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.group.add(inst);
    };

    const cactusMat = new THREE.MeshStandardMaterial({ color: CACTUS_COLOR, roughness: 0.95 });
    this.ownedMaterials.push(cactusMat);
    addScatter('desert-rocks', new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: ROCK_COLOR, roughness: 1, flatShading: true }), scatter.rocks);
    addScatter('desert-bushes', new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: BUSH_COLOR, roughness: 1, flatShading: true }), scatter.bushes);
    if (scatter.cactusTrunks.length > 0) {
      const trunkGeo = cactusLimbGeometry(9, 10);
      this.ownedGeometries.push(trunkGeo);
      const trunks = new THREE.InstancedMesh(trunkGeo, cactusMat, scatter.cactusTrunks.length);
      trunks.name = 'desert-cactus-trunks';
      trunks.receiveShadow = true;
      for (let i = 0; i < scatter.cactusTrunks.length; i++) {
        const p = scatter.cactusTrunks[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(p.sx, p.sy, p.sz);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
      }
      trunks.instanceMatrix.needsUpdate = true;
      this.group.add(trunks);
    }
    if (scatter.cactusArms.length > 0) {
      const armGeo = cactusLimbGeometry(0.5, 8);
      this.ownedGeometries.push(armGeo);
      const arms = new THREE.InstancedMesh(armGeo, cactusMat, scatter.cactusArms.length);
      arms.name = 'desert-cactus-arms';
      arms.receiveShadow = true;
      for (let i = 0; i < scatter.cactusArms.length; i++) {
        const p = scatter.cactusArms[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(p.sx, p.sy, p.sz);
        dummy.updateMatrix();
        arms.setMatrixAt(i, dummy.matrix);
      }
      arms.instanceMatrix.needsUpdate = true;
      this.group.add(arms);
    }

    // 3. Gate roads, guard posts, boom barriers, floodlights and wall warning signs
    const roadTex = createRoadTexture();
    if (roadTex) this.ownedTextures.push(roadTex);
    const roadGeo = buildGateRoadsGeometry();
    const roadMat = new THREE.MeshStandardMaterial({
      ...(roadTex ? { map: roadTex } : { color: 0x3b3a36 }),
      roughness: 1,
    });
    this.ownedGeometries.push(roadGeo);
    this.ownedMaterials.push(roadMat);
    const roads = new THREE.Mesh(roadGeo, roadMat);
    roads.name = 'desert-gate-roads';
    roads.receiveShadow = true;
    this.group.add(roads);

    const cp = buildCheckpointsGeometries();
    const cpBodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.25 });
    const cpGlassMat = new THREE.MeshStandardMaterial({ color: GUARD_GLASS_COLOR, metalness: 0.7, roughness: 0.15 });
    this.floodLensMat = new THREE.MeshBasicMaterial({ color: FLOOD_LENS_ON });
    const signTex = createGateSignAtlas();
    if (signTex) this.ownedTextures.push(signTex);
    const signMat = new THREE.MeshStandardMaterial({
      ...(signTex ? { map: signTex, emissiveMap: signTex } : { color: 0xffd023 }),
      emissive: 0xffffff,
      emissiveIntensity: 0.3,
      roughness: 0.6,
    });
    this.ownedGeometries.push(cp.body, cp.glass, cp.lenses, cp.signFaces);
    this.ownedMaterials.push(cpBodyMat, cpGlassMat, this.floodLensMat, signMat);

    const cpBody = new THREE.Mesh(cp.body, cpBodyMat);
    cpBody.name = 'desert-checkpoints-body';
    const cpGlass = new THREE.Mesh(cp.glass, cpGlassMat);
    cpGlass.name = 'desert-checkpoints-glass';
    const cpLenses = new THREE.Mesh(cp.lenses, this.floodLensMat);
    cpLenses.name = 'desert-floodlight-lenses';
    const cpSigns = new THREE.Mesh(cp.signFaces, signMat);
    cpSigns.name = 'desert-gate-signs';
    this.group.add(cpBody, cpGlass, cpLenses, cpSigns);

    // 4. Patrol jeep reusing VehiclesView along the east outer fence track
    this.patrolJeepRoot.name = 'desert-patrol-jeep';
    this.patrolJeep = new VehiclesView([PATROL_JEEP_DEF], profile);
    this.patrolJeepRoot.add(this.patrolJeep.group);
    const lensGeo = new THREE.SphereGeometry(5.3, 12, 6);
    lensGeo.scale(0.35, 1, 1);
    const jeepLensMat = new THREE.MeshBasicMaterial({ color: PATROL_HEADLIGHT_COLOR });
    this.ownedGeometries.push(lensGeo);
    this.ownedMaterials.push(jeepLensMat);
    for (const side of [-1, 1] as const) {
      const lens = new THREE.Mesh(lensGeo, jeepLensMat);
      lens.name = side > 0 ? 'desert-patrol-lens-r' : 'desert-patrol-lens-l';
      lens.position.set(71.8, 46, side * 16.68);
      this.patrolJeepRoot.add(lens);
    }
    this.group.add(this.patrolJeepRoot);

    // 5. Four perimeter-corner watchtowers and pivoting searchlight heads
    const towerGeo = buildWatchtowersGeometry();
    const towerMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.35 });
    const headCanGeo = new THREE.CylinderGeometry(12, 14, 26, 16).rotateX(HALF_PI);
    const headCanMat = new THREE.MeshStandardMaterial({ color: HEAD_SHELL_COLOR, metalness: 0.5, roughness: 0.5 });
    const headLensGeo = new THREE.CircleGeometry(12, 18).translate(0, 0, 13.4);
    this.ownedGeometries.push(towerGeo, headCanGeo, headLensGeo);
    this.ownedMaterials.push(towerMat, headCanMat);

    const towersMesh = new THREE.Mesh(towerGeo, towerMat);
    towersMesh.name = 'desert-watchtowers';
    this.group.add(towersMesh);

    for (let i = 0; i < WATCHTOWERS.length; i++) {
      const tower = WATCHTOWERS[i];
      const headGroup = new THREE.Group();
      headGroup.name = `desert-searchlight-head-${i}`;
      headGroup.position.set(tower.headX, tower.headY, tower.headZ);
      const canister = new THREE.Mesh(headCanGeo, headCanMat);
      canister.name = `desert-searchlight-can-${i}`;
      const lensMat = new THREE.MeshBasicMaterial({ color: HEAD_LENS_ON });
      this.ownedMaterials.push(lensMat);
      const lens = new THREE.Mesh(headLensGeo, lensMat);
      lens.name = `desert-searchlight-lens-${i}`;
      headGroup.add(canister, lens);
      this.group.add(headGroup);
      this.heads.push({ tower, group: headGroup, lensMat });
    }

    if (this.beamsEnabled) this.buildBeams();
    this.update(0, true);
  }

  private buildBeams(): void {
    if (this.beams) return;
    const coneGeo = buildSearchlightConeGeometry();
    const coneMat = new THREE.MeshBasicMaterial({
      color: BEAM_CONE_COLOR,
      vertexColors: true,
      transparent: true,
      opacity: BEAM_CONE_OPACITY,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const discGeo = new THREE.PlaneGeometry(2, 2).rotateX(-HALF_PI);
    const discTex = createDiscTexture();
    const discMat = new THREE.MeshBasicMaterial({
      map: discTex,
      color: BEAM_DISC_COLOR,
      transparent: true,
      opacity: BEAM_DISC_OPACITY,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      map: discTex,
      color: BEAM_CORE_COLOR,
      transparent: true,
      opacity: BEAM_CORE_OPACITY,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const cones: THREE.Mesh[] = [];
    const discs: THREE.Mesh[] = [];
    const cores: THREE.Mesh[] = [];
    for (let i = 0; i < this.heads.length; i++) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.name = `desert-searchlight-cone-${i}`;
      cone.renderOrder = 4;
      this.heads[i].group.add(cone);
      cones.push(cone);

      const disc = new THREE.Mesh(discGeo, discMat);
      disc.name = `desert-searchlight-disc-${i}`;
      disc.renderOrder = 4;
      this.group.add(disc);
      discs.push(disc);

      const core = new THREE.Mesh(discGeo, coreMat);
      core.name = `desert-searchlight-core-${i}`;
      core.renderOrder = 4;
      this.group.add(core);
      cores.push(core);
    }

    const jeepConeGeo = buildHeadlightConeGeometry();
    const jeepConeMat = new THREE.MeshBasicMaterial({
      color: PATROL_CONE_COLOR,
      vertexColors: true,
      transparent: true,
      opacity: PATROL_CONE_OPACITY,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const jeepCones: THREE.Mesh[] = [];
    for (const side of [-1, 1] as const) {
      const cone = new THREE.Mesh(jeepConeGeo, jeepConeMat);
      cone.name = side > 0 ? 'desert-patrol-beam-r' : 'desert-patrol-beam-l';
      cone.position.set(72.6, 46, side * 16.68);
      cone.rotation.z = -0.07;
      cone.scale.set(300, 44, 44);
      cone.renderOrder = 4;
      this.patrolJeepRoot.add(cone);
      jeepCones.push(cone);
    }

    this.beams = { coneGeo, coneMat, discGeo, discTex, discMat, coreMat, cones, discs, cores, jeepConeGeo, jeepConeMat, jeepCones };
  }

  private dropBeams(): void {
    if (!this.beams) return;
    const b = this.beams;
    for (const m of [...b.cones, ...b.discs, ...b.cores, ...b.jeepCones]) m.removeFromParent();
    b.coneGeo.dispose();
    b.coneMat.dispose();
    b.discGeo.dispose();
    b.discTex.dispose();
    b.discMat.dispose();
    b.coreMat.dispose();
    b.jeepConeGeo.dispose();
    b.jeepConeMat.dispose();
    this.beams = null;
  }

  /** Gates additive searchlight and headlight beams at the source on `profile.searchlightBeams`. */
  setQuality(profile: QualityProfile): void {
    if (this.disposed) return;
    this.patrolJeep.setQuality(profile);
    this.beamsEnabled = profile.searchlightBeams;
    if (!this.beamsEnabled) {
      this.dropBeams();
      return;
    }
    if (!this.beams) {
      this.buildBeams();
      this.update(this.lastTick, this.lastPowered);
    }
  }

  /** How dark it is, 0 by day to 1 at night: the beams fade in as the evening falls, since a lamp does not show in the sun. */
  setDarkness(share: number): void {
    if (this.disposed || share === this.darkness) return;
    this.darkness = share;
    this.update(this.lastTick);
  }

  /** Updates power state of floodlights and searchlight beams immediately. */
  setPowered(powered: boolean): void {
    if (this.disposed || powered === this.lastPowered) return;
    this.update(this.lastTick, powered);
  }

  /** Advances the patrol jeep and sweeping watchtower searchlights deterministically from `serverTick`. */
  update(serverTick: number, powered = this.lastPowered): void {
    if (this.disposed) return;
    this.lastTick = serverTick;
    this.lastPowered = powered;
    const seconds = serverTick / TICK_RATE;

    const lit = powered && this.darkness > 0;
    if (this.beams) {
      this.beams.coneMat.opacity = BEAM_CONE_OPACITY * this.darkness;
      this.beams.discMat.opacity = BEAM_DISC_OPACITY * this.darkness;
      this.beams.coreMat.opacity = BEAM_CORE_OPACITY * this.darkness;
      this.beams.jeepConeMat.opacity = PATROL_CONE_OPACITY * this.darkness;
      for (const cone of this.beams.jeepCones) cone.visible = this.darkness > 0;
    }

    const jp = patrolJeepPose(seconds);
    this.patrolJeepRoot.position.set(jp.x, jp.y, jp.z);
    this.patrolJeepRoot.rotation.y = jp.yaw;

    this.floodLensMat.color.setHex(powered ? FLOOD_LENS_ON : FLOOD_LENS_OFF);
    for (let i = 0; i < this.heads.length; i++) {
      const head = this.heads[i];
      head.lensMat.color.setHex(powered ? HEAD_LENS_ON : HEAD_LENS_OFF);
      const pose = searchlightPoseAt(head.tower, seconds);
      head.group.lookAt(pose.targetX, 0, pose.targetZ);

      if (!this.beams) continue;
      const show = lit && pose.visible;
      const cone = this.beams.cones[i];
      const disc = this.beams.discs[i];
      const core = this.beams.cores[i];
      cone.visible = show;
      disc.visible = show;
      core.visible = show;
      if (!show) continue;
      cone.scale.set(pose.minorRadius, pose.minorRadius, pose.distance);
      disc.position.set(pose.targetX, BEAM_DISC_Y, pose.targetZ);
      disc.rotation.set(0, pose.discYaw, 0);
      disc.scale.set(pose.minorRadius, 1, pose.majorRadius);
      core.position.set(pose.targetX, BEAM_CORE_Y, pose.targetZ);
      core.rotation.set(0, pose.discYaw, 0);
      core.scale.set(pose.minorRadius * 0.68, 1, pose.majorRadius * 0.68);
    }
  }

  /** Disposes every owned geometry, material and texture once (idempotent). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.dropBeams();
    this.patrolJeep.dispose();
    this.group.removeFromParent();
    this.group.clear();
    for (const geo of this.ownedGeometries) geo.dispose();
    for (const mat of this.ownedMaterials) mat.dispose();
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
    this.ownedTextures.length = 0;
  }
}
