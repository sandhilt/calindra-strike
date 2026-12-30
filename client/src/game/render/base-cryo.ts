import type { BaseHazards, HazardRoom, NitrogenState } from '@calindra-strike/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DEFAULT_QUALITY, QUALITY, type QualityProfile } from './quality.ts';

const PI = Math.PI;
const TAU = PI * 2;
const HORIZONTAL_SCALE = 1.4;

const S2_FLOOR_Y = -420;
const S2_CEILING_Y = -260;
const HEADER_PIPE_Y = S2_FLOOR_Y + 148;

const COLOR_WELD = 0xa9b5ba;
const COLOR_BRASS = 0xb98a35;
const COLOR_RED = 0xc22a1e;
const COLOR_DARK = 0x3b454a;
const COLOR_ALU = 0xc4ced2;
const COLOR_PLINTH = 0x5a626a;
const COLOR_ICE = 0xeefaff;
const COLOR_ICICLE = 0xd6f1ff;
const COLOR_SAFETY_LINE = 0xe2b32a;
const COLOR_DRAIN = 0x1d2529;
const COLOR_MONITOR_BODY = 0xd8b23a;

const MIST_PER_ROOM = 16;
const MIST_POINT_SIZE_UNITS = 110;
const PUFF_TEX_SIZE = 32;

const O2_NORMAL = 20.9;
const O2_LEAK_TARGET = 7.8;
const O2_ALERT_THRESHOLD = 19.5;
const O2_CRIT_THRESHOLD = 14.0;

/**
 * Unscaled preview endpoints of the three overhead insulated header pipes per S2 room (`v21-cryo.js` line 30).
 * Mirrored by `k = ±1` and scaled horizontally by `1.4`; all run overhead at `y = -272` (`148 u` above floor).
 */
const HEADER_PIPE_RUNS: readonly (readonly [number, number, number, number])[] = [
  [300, 300, 622, 300],
  [738, -300, 460, -300],
  [738, -300, 738, 150],
];

/** Preview endpoints that receive vertical ceiling elbows & risers (`v22.mjs` line 11). */
const HEADER_ELBOW_POINTS: readonly (readonly [number, number])[] = [
  [300, 300],
  [622, 300],
  [460, -300],
  [738, 150],
  [738, -300],
];

/**
 * Wall-mounted cooling unit centres along the bare outer S2 walls (East: north wall `z = -484.4`,
 * West: south wall `z = +484.4`). Each unit is `15.4 u` deep — inside `PLAYER_RADIUS = 16` wall
 * clearance — so players cannot walk through them without adding new solids.
 */
const WALL_COOLER_XS = [450, 550] as const;

interface Transform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly rz?: number;
  readonly sx?: number;
  readonly sy?: number;
  readonly sz?: number;
}

function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function normalizeGeo(source: THREE.BufferGeometry, keepUv: boolean): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  if (geo !== source) source.dispose();
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  if (!keepUv) geo.deleteAttribute('uv');
  return geo;
}

function applyTransform(geo: THREE.BufferGeometry, t: Transform): THREE.BufferGeometry {
  if (t.sx !== undefined || t.sy !== undefined || t.sz !== undefined) {
    geo.scale(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
  }
  if (t.rx || t.ry || t.rz) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, 'YXZ'));
    geo.applyMatrix4(m);
  }
  if (t.x !== 0 || t.y !== 0 || t.z !== 0) geo.translate(t.x, t.y, t.z);
  return geo;
}

/** Deterministically lumps a frost geometry along its surface (`v21-cryo.js` `lump`). */
function lumpFrost(geo: THREE.BufferGeometry, amp: number): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 1 + amp * (Math.sin(x * 0.31 + y * 0.7) * Math.cos(z * 0.37 - y * 0.4) + 0.5 * Math.sin(z * 0.9 + x * 0.8 + y * 1.3));
    pos.setXYZ(i, x * n, y, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

class ColoredBuilder {
  private readonly pieces: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, color: number, t?: Transform): this {
    const geo = normalizeGeo(source, false);
    if (t) applyTransform(geo, t);
    const rgb = new THREE.Color(color);
    const count = geo.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) rgb.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.pieces.push(geo);
    return this;
  }

  box(w: number, h: number, d: number, color: number, t: Transform): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, t);
  }

  cylinder(rTop: number, rBot: number, h: number, segs: number, color: number, t: Transform): this {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, segs), color, t);
  }

  cone(r: number, h: number, segs: number, color: number, t: Transform): this {
    return this.add(new THREE.ConeGeometry(r, h, segs), color, t);
  }

  merge(): THREE.BufferGeometry | null {
    if (this.pieces.length === 0) return null;
    const merged = mergeGeometries(this.pieces, false);
    for (const p of this.pieces) p.dispose();
    this.pieces.length = 0;
    if (!merged) throw new Error('Failed to merge S2 cryo geometry');
    merged.computeBoundingSphere();
    return merged;
  }
}

/** Procedural soft radial puff texture (works with or without DOM). */
function createPuffTexture(): THREE.DataTexture {
  const size = PUFF_TEX_SIZE;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(((x + 0.5) * 2) / size - 1, ((y + 0.5) * 2) / size - 1);
      const a = Math.max(0, 1 - r);
      const off = (y * size + x) * 4;
      data[off] = 235;
      data[off + 1] = 248;
      data[off + 2] = 255;
      data[off + 3] = Math.round(255 * a * a);
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Yellow/black diagonal hazard stripe texture for octagonal tank bases (`v22-cryo.js`), with DataTexture fallback. */
function createHazardKerbTexture(): THREE.Texture {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 16;
    const g = canvas.getContext('2d');
    if (g) {
      g.fillStyle = '#d9a800';
      g.fillRect(0, 0, 128, 16);
      g.fillStyle = '#1a1a1a';
      for (let i = -1; i < 9; i++) {
        g.beginPath();
        g.moveTo(i * 16, 16);
        g.lineTo(i * 16 + 8, 16);
        g.lineTo(i * 16 + 16, 0);
        g.lineTo(i * 16 + 8, 0);
        g.closePath();
        g.fill();
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.set(3, 1);
      return tex;
    }
  }
  const w = 64;
  const h = 8;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dark = ((x + y) & 15) >= 8;
      const off = (y * w + x) * 4;
      data[off] = dark ? 26 : 217;
      data[off + 1] = dark ? 26 : 168;
      data[off + 2] = dark ? 26 : 0;
      data[off + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.needsUpdate = true;
  return tex;
}

/** Tank level dial gauge canvas (`NÍVEL`, `v21-cryo.js` line 16). */
function createGaugeFaceTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#f4f6f2';
  g.beginPath();
  g.arc(64, 64, 62, 0, TAU);
  g.fill();
  g.strokeStyle = '#1b2226';
  g.lineWidth = 4;
  for (let i = 0; i <= 10; i++) {
    const a = PI * 0.75 + i * PI * 0.15;
    g.beginPath();
    g.moveTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56);
    g.lineTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
    g.stroke();
  }
  g.strokeStyle = '#c22a1e';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(64, 64);
  g.lineTo(64 + Math.cos(5.6) * 44, 64 + Math.sin(5.6) * 44);
  g.stroke();
  g.fillStyle = '#1b2226';
  g.font = '700 18px Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText('NÍVEL', 64, 104);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** NFPA 704 hazard diamond placard (`N₂ LÍQUIDO / −196 °C`, `v21-cryo.js` line 17). */
function createNfpaPlateTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  g.save();
  g.translate(128, 92);
  g.rotate(PI / 4);
  const quads: readonly (readonly [number, number, string])[] = [
    [-60, 0, '#2467c9'],
    [-60, -60, '#d5281c'],
    [0, -60, '#f2c21a'],
    [0, 0, '#ffffff'],
  ];
  for (const [qx, qy, col] of quads) {
    g.fillStyle = col;
    g.fillRect(qx, qy, 60, 60);
    g.strokeStyle = '#111111';
    g.lineWidth = 3;
    g.strokeRect(qx, qy, 60, 60);
  }
  g.restore();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 34px Arial, sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText('3', 86, 92);
  g.fillText('0', 128, 50);
  g.fillStyle = '#111111';
  g.fillText('0', 170, 92);
  g.font = '700 26px Arial, sans-serif';
  g.fillText('SA', 128, 134);
  g.font = '700 30px Arial, sans-serif';
  g.fillText('N₂ LÍQUIDO', 128, 204);
  g.fillText('−196 °C', 128, 238);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crystalline radial frost decal placed on the floor around each tank (`v21-cryo.js` line 21). */
function createFloorFrostTexture(): THREE.Texture {
  const rn = makeRng(2107);
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const g = canvas.getContext('2d');
    if (g) {
      g.translate(128, 128);
      for (let i = 0; i < 360; i++) {
        const a = rn() * TAU;
        const r = Math.sqrt(rn()) * (86 + 30 * Math.sin(a * 5) * rn());
        g.strokeStyle = `rgba(240,251,255,${(0.5 * (1 - r / 126)).toFixed(3)})`;
        g.lineWidth = 1 + rn() * 2;
        g.beginPath();
        let px = Math.cos(a) * r;
        let py = Math.sin(a) * r;
        g.moveTo(px, py);
        for (let j = 0; j < 4; j++) {
          const b = a + (rn() - 0.5) * 1.7;
          px += Math.cos(b) * 9;
          py += Math.sin(b) * 9;
          g.lineTo(px, py);
        }
        g.stroke();
      }
      const grad = g.createRadialGradient(0, 0, 20, 0, 0, 112);
      grad.addColorStop(0, 'rgba(244,252,255,0.85)');
      grad.addColorStop(0.6, 'rgba(236,249,255,0.4)');
      grad.addColorStop(1, 'rgba(236,249,255,0)');
      g.fillStyle = grad;
      g.fillRect(-128, -128, 256, 256);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }
  }
  return createPuffTexture();
}

/** Pale tiled epoxy floor texture for S2 rooms (`v21-cryo.js` line 24). */
function createEpoxyFloorTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const rn = makeRng(2109);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#93a1a6';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = rn() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(20,34,40,0.06)';
    g.fillRect(rn() * 512, rn() * 512, 1 + rn() * 3, 1 + rn() * 3);
  }
  for (let i = 0; i < 9; i++) {
    const x = rn() * 512;
    const y = rn() * 512;
    const r = 30 + rn() * 60;
    const w = g.createRadialGradient(x, y, 2, x, y, r);
    w.addColorStop(0, 'rgba(40,58,66,0.16)');
    w.addColorStop(1, 'rgba(40,58,66,0)');
    g.fillStyle = w;
    g.fillRect(0, 0, 512, 512);
  }
  g.strokeStyle = 'rgba(40,54,60,0.55)';
  g.lineWidth = 2;
  for (const v of [1, 257]) {
    g.beginPath();
    g.moveTo(0, v);
    g.lineTo(512, v);
    g.moveTo(v, 0);
    g.lineTo(v, 512);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds the per-tank hardware fitted onto `base-hazard-nitrogen-accidents.ts`'s `r = 31.5` tank shell:
 * octagonal concrete plinth (`v22-cryo.js`), three weld rings, dual brass valves with spoked red handwheels,
 * `NÍVEL` dial housing + capillary tube, and top relief valve + overhead feed riser.
 */
function buildTankFittingsGeometry(): {
  readonly metal: THREE.BufferGeometry;
  readonly frost: THREE.BufferGeometry;
  readonly icicles: THREE.BufferGeometry;
} {
  const metal = new ColoredBuilder();
  const frost = new ColoredBuilder();
  const icicles = new ColoredBuilder();
  const rn = makeRng(2111);

  // Octagonal concrete plinth (`v22-cryo.js`), resting 0.4 above S2 floor (`-419.6`) and clear of epoxy (`-419.7`).
  metal.cylinder(41, 43, 3.0, 8, COLOR_PLINTH, { x: 0, y: 1.9, z: 0, ry: PI / 8 });

  // Horizontal weld seams hugging the r = 31.5 tank cylinder (clear of frost <= 54 and blue band 83.5..92.5).
  for (const y of [58, 78, 102]) {
    metal.add(new THREE.TorusGeometry(31.7, 0.45, 5, 28), COLOR_WELD, { x: 0, y, z: 0, rx: PI / 2 });
  }

  // Front dual-valve cryogenic manifold (positioned cleanly clear of the existing stub at y = 28, z = 28..45.9).
  metal.cylinder(2.4, 2.4, 18, 10, COLOR_ALU, { x: 0, y: 16, z: 39, rx: PI / 2 });
  frost.add(lumpFrost(new THREE.SphereGeometry(5.6, 10, 8), 0.12), COLOR_ICE, { x: 0, y: 16, z: 38 });
  metal.cylinder(2.1, 2.1, 30, 10, COLOR_ALU, { x: 0, y: 30, z: 48.2 });
  for (const vy of [23, 39]) {
    metal.cylinder(3.8, 3.8, 5.6, 10, COLOR_BRASS, { x: 0, y: vy, z: 48.2 });
    metal.cylinder(1.0, 1.0, 7.6, 8, COLOR_BRASS, { x: 0, y: vy, z: 54.8, rx: PI / 2 });
    metal.add(new THREE.TorusGeometry(4.2, 0.7, 6, 14), COLOR_RED, { x: 0, y: vy, z: 58.8 });
    // Stagger cross spokes in Z by 0.2 units so orthogonal spokes never share a coplanar face.
    metal.box(7.6, 0.9, 0.9, COLOR_RED, { x: 0, y: vy, z: 58.65 });
    metal.box(0.9, 7.6, 0.9, COLOR_RED, { x: 0, y: vy, z: 58.95 });
  }

  // Hanging icicles beneath the lower manifold (`v21-cryo.js` line 14).
  for (let i = 0; i < 7; i++) {
    const h = 4.5 + rn() * 8;
    const r = 0.9 + rn() * 0.9;
    icicles.cone(r, h, 7, COLOR_ICICLE, {
      x: (rn() - 0.5) * 14,
      y: 13.4 - h / 2,
      z: 37 + rn() * 12,
      rx: PI,
    });
  }

  // Level gauge casing snugly mounted on the front-right of the r = 31.5 shell + capillary tube below it.
  metal.cylinder(7, 7, 4, 16, COLOR_DARK, { x: 17, y: 70, z: 28.6, rx: PI / 2 });
  metal.cylinder(0.8, 0.8, 17, 8, COLOR_ALU, { x: 17, y: 54.4, z: 29.4 });

  // Top pressure-relief valve & overhead header riser (clear above existing neck at y = 138).
  metal.cylinder(2.4, 2.4, 8, 8, COLOR_BRASS, { x: -14, y: 124, z: 0 });
  metal.cylinder(1.4, 1.4, 14, 8, COLOR_ALU, { x: -14, y: 134, z: 0 });
  metal.cylinder(1.4, 1.4, 9, 8, COLOR_ALU, { x: -18.5, y: 141, z: 0, rz: PI / 2 });
  metal.cylinder(4.4, 4.4, 15.6, 10, COLOR_ALU, { x: 0, y: 146, z: 0 });

  const mergedMetal = metal.merge();
  const mergedFrost = frost.merge();
  const mergedIcicles = icicles.merge();
  if (!mergedMetal || !mergedFrost || !mergedIcicles) {
    throw new Error('Failed to build S2 tank fittings geometry');
  }
  return { metal: mergedMetal, frost: mergedFrost, icicles: mergedIcicles };
}

/**
 * Adds a wall-mounted ambient vaporizer cooling bank (5 star-finned frosted columns + steel frame + manifold pipes,
 * adapted from `v21-cryo.js` lines 32–33 to `15.4 u` total depth against the outer wall).
 */
function addWallCoolingUnit(
  metal: ColoredBuilder,
  frost: ColoredBuilder,
  cx: number,
  wallZ: number,
  inwardDir: 1 | -1,
  rn: () => number,
): void {
  const baseY = S2_FLOOR_Y + 0.4;
  const colZ = wallZ + inwardDir * 7.8;
  const backZ = wallZ + inwardDir * 1.6;
  const frontZ = wallZ + inwardDir * 14.0;

  for (let i = 0; i < 5; i++) {
    const x = cx - 24 + i * 12;
    metal.cylinder(1.3, 1.3, 100, 8, COLOR_ALU, { x, y: baseY + 62, z: colZ });
    for (let q = 0; q < 4; q++) {
      // Stagger fin heights slightly so crossing blades never share coplanar top/bottom caps.
      metal.box(10, 96 - q * 0.4, 0.5, COLOR_ALU, { x, y: baseY + 62, z: colZ, ry: (q * PI) / 4 });
    }
    const fh = 34 + rn() * 24;
    for (let q = 0; q < 4; q++) {
      // Bottom sits 0.3..0.6 below the aluminium fin base (`baseY + 14`) so bottom caps never share a plane.
      const hq = fh - q * 0.3;
      frost.box(10.6, hq, 1.9, COLOR_ICE, {
        x,
        y: baseY + 13.6 - q * 0.1 + hq / 2,
        z: colZ,
        ry: (q * PI) / 4 + 0.03,
      });
    }
  }

  // Steel wall-mount frame: side bars stop 0.2 shy of front/back rails so corners have zero coplanar faces.
  for (const hy of [8, 113]) {
    metal.box(62, 2.6, 2.6, COLOR_DARK, { x: cx, y: baseY + hy, z: backZ });
    metal.box(62, 2.6, 2.6, COLOR_DARK, { x: cx, y: baseY + hy, z: frontZ });
    for (const dx of [-30, 30]) {
      metal.box(2.6, 2.6, 9.4, COLOR_DARK, { x: cx + dx, y: baseY + hy, z: colZ });
    }
  }
  for (const dx of [-30, 30]) {
    metal.box(2.6, 102.2, 2.6, COLOR_DARK, { x: cx + dx, y: baseY + 60.5, z: backZ });
    metal.box(2.6, 102.2, 2.6, COLOR_DARK, { x: cx + dx, y: baseY + 60.5, z: frontZ });
  }
  // Top horizontal collector header and side vertical feed pipe.
  metal.cylinder(2.2, 2.2, 60, 8, COLOR_ALU, { x: cx, y: baseY + 116.8, z: colZ, rz: PI / 2 });
  metal.cylinder(2.2, 2.2, 114, 8, COLOR_ALU, { x: cx + 33.4, y: baseY + 60, z: colZ });
}

interface Rect2D {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** Subtracts axis-aligned holes from a rectangle, returning non-overlapping floor quads. */
function subtractHoles(outer: Rect2D, holes: readonly Rect2D[]): Rect2D[] {
  let rects: Rect2D[] = [outer];
  for (const h of holes) {
    const next: Rect2D[] = [];
    for (const r of rects) {
      if (h.maxX <= r.minX || h.minX >= r.maxX || h.maxZ <= r.minZ || h.minZ >= r.maxZ) {
        next.push(r);
        continue;
      }
      const cx0 = Math.max(r.minX, h.minX);
      const cx1 = Math.min(r.maxX, h.maxX);
      const cz0 = Math.max(r.minZ, h.minZ);
      const cz1 = Math.min(r.maxZ, h.maxZ);
      if (cz0 > r.minZ + 0.5) next.push({ minX: r.minX, maxX: r.maxX, minZ: r.minZ, maxZ: cz0 });
      if (cz1 < r.maxZ - 0.5) next.push({ minX: r.minX, maxX: r.maxX, minZ: cz1, maxZ: r.maxZ });
      if (cx0 > r.minX + 0.5) next.push({ minX: r.minX, maxX: cx0, minZ: cz0, maxZ: cz1 });
      if (cx1 < r.maxX - 0.5) next.push({ minX: cx1, maxX: r.maxX, minZ: cz0, maxZ: cz1 });
    }
    rects = next;
  }
  return rects;
}

function buildEpoxyFloorGeometry(rooms: readonly HazardRoom[]): THREE.BufferGeometry | null {
  const pieces: THREE.BufferGeometry[] = [];
  for (const room of rooms) {
    const k = room.minX >= 0 ? 1 : -1;
    const outer: Rect2D = {
      minX: room.minX + 0.4,
      maxX: room.maxX - 0.4,
      minZ: room.minZ + 0.4,
      maxZ: room.maxZ - 0.4,
    };
    // Leave out both the lift shaft/divider enclosure AND the S2->S3 crawl duct floor opening.
    const liftHole: Rect2D = k > 0
      ? { minX: 895, maxX: 1082, minZ: 326, maxZ: 486 }
      : { minX: -1082, maxX: -895, minZ: -486, maxZ: -326 };
    const ductHole: Rect2D = k > 0
      ? { minX: 372, maxX: 407, minZ: 209, maxZ: 273 }
      : { minX: -407, maxX: -372, minZ: -273, maxZ: -209 };

    const W = outer.maxX - outer.minX;
    const H = outer.maxZ - outer.minZ;
    for (const q of subtractHoles(outer, [liftHole, ductHole])) {
      const qw = q.maxX - q.minX;
      const qh = q.maxZ - q.minZ;
      if (qw < 1 || qh < 1) continue;
      const plane = normalizeGeo(new THREE.PlaneGeometry(qw, qh), true);
      const uv = plane.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        const u = (q.minX - outer.minX + uv.getX(i) * qw) / W;
        const v = (outer.maxZ - q.maxZ + uv.getY(i) * qh) / H;
        uv.setXY(i, u, v);
      }
      plane.rotateX(-PI / 2);
      plane.translate((q.minX + q.maxX) * 0.5, S2_FLOOR_Y + 0.3, (q.minZ + q.maxZ) * 0.5);
      pieces.push(plane);
    }
  }
  if (pieces.length === 0) return null;
  const merged = mergeGeometries(pieces, false);
  for (const p of pieces) p.dispose();
  if (!merged) throw new Error('Failed to merge S2 epoxy floor geometry');
  merged.computeBoundingSphere();
  return merged;
}

/** Clips each tank's floor frost quad to its room interior and outside the lift enclosure so nothing pokes through walls. */
function buildFloorFrostGeometry(hazards: BaseHazards): THREE.BufferGeometry | null {
  const half = 96;
  const pieces: THREE.BufferGeometry[] = [];
  for (let i = 0; i < hazards.nitrogenTanks.length; i++) {
    const tank = hazards.nitrogenTanks[i];
    const room = hazards.nitrogenRooms[tank.room];
    if (!room) continue;
    const k = room.minX >= 0 ? 1 : -1;
    let minX = Math.max(room.minX + 2, tank.at.x - half);
    let maxX = Math.min(room.maxX - 2, tank.at.x + half);
    let minZ = Math.max(room.minZ + 2, tank.at.z - half);
    let maxZ = Math.min(room.maxZ - 2, tank.at.z + half);
    // Keep clear of the lift divider wall (`z = 327.6` east, `-327.6` west) and lift shaft (`x >= 895`).
    if (k > 0 && maxX > 894 && maxZ > 326) {
      if (tank.at.x < 894) maxX = 894;
      else maxZ = 326;
    } else if (k < 0 && minX < -894 && minZ < -326) {
      if (tank.at.x > -894) minX = -894;
      else minZ = -326;
    }
    const w = maxX - minX;
    const h = maxZ - minZ;
    if (w < 2 || h < 2) continue;

    const plane = normalizeGeo(new THREE.PlaneGeometry(w, h), true);
    const uv = plane.getAttribute('uv');
    const u0 = (minX - (tank.at.x - half)) / (half * 2);
    const u1 = (maxX - (tank.at.x - half)) / (half * 2);
    const v0 = ((tank.at.z + half) - maxZ) / (half * 2);
    const v1 = ((tank.at.z + half) - minZ) / (half * 2);
    for (let vi = 0; vi < uv.count; vi++) {
      uv.setXY(vi, uv.getX(vi) > 0.5 ? u1 : u0, uv.getY(vi) > 0.5 ? v1 : v0);
    }
    plane.rotateX(-PI / 2);
    // Stagger Y by tiny index offset (0.04 u) when adjacent tank frost patches overlap slightly so zero z-fighting occurs.
    plane.translate((minX + maxX) * 0.5, S2_FLOOR_Y + 0.9 + (i % 4) * 0.04, (minZ + maxZ) * 0.5);
    pieces.push(plane);
  }
  if (pieces.length === 0) return null;
  const merged = mergeGeometries(pieces, false);
  for (const p of pieces) p.dispose();
  if (!merged) throw new Error('Failed to merge S2 floor frost geometry');
  merged.computeBoundingSphere();
  return merged;
}

/** Builds merged overhead header pipes, ceiling elbows/risers, wall cooling units, floor drain & safety strips. */
function buildStaticCryoGeometry(rooms: readonly HazardRoom[], detailedCoolers: boolean): {
  readonly metal: THREE.BufferGeometry | null;
  readonly frost: THREE.BufferGeometry | null;
  readonly icicles: THREE.BufferGeometry | null;
  readonly simpleCoolers: THREE.BufferGeometry | null;
} {
  const metal = new ColoredBuilder();
  const frost = new ColoredBuilder();
  const icicles = new ColoredBuilder();
  const simpleCoolers = new ColoredBuilder();
  const rn = makeRng(2107);

  for (const room of rooms) {
    const k: 1 | -1 = room.minX >= 0 ? 1 : -1;

    // 1. Overhead insulated header pipes with cladding rings, ceiling brackets, frost lumps & icicles (`v21-cryo.js`).
    for (const [ax, az, bx, bz] of HEADER_PIPE_RUNS) {
      const x0 = ax * k * HORIZONTAL_SCALE;
      const z0 = az * k * HORIZONTAL_SCALE;
      const x1 = bx * k * HORIZONTAL_SCALE;
      const z1 = bz * k * HORIZONTAL_SCALE;
      const len = Math.hypot(x1 - x0, z1 - z0);
      const angle = Math.atan2(x1 - x0, z1 - z0);
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      // Pull ends in by 0.25 so meeting segments never share circular endcaps inside elbow spheres.
      metal.cylinder(7, 7, Math.max(1, len - 0.5), 12, COLOR_ALU, {
        x: mx,
        y: HEADER_PIPE_Y,
        z: mz,
        rx: PI / 2,
        ry: angle,
      });

      const rings = Math.max(1, Math.round(len / 46));
      for (let i = 1; i < rings; i++) {
        const u = i / rings;
        const px = x0 + (x1 - x0) * u;
        const pz = z0 + (z1 - z0) * u;
        metal.add(new THREE.TorusGeometry(7.2, 0.75, 5, 14), COLOR_WELD, {
          x: px,
          y: HEADER_PIPE_Y,
          z: pz,
          ry: angle,
        });
        if (i % 2 === 1) {
          // Ceiling bracket spans cleanly between pipe top (`-265`) and ceiling (`-260.2`).
          metal.box(3, 4.4, 3, COLOR_DARK, {
            x: px,
            y: S2_CEILING_Y - 2.4,
            z: pz,
            ry: angle,
          });
        }
      }

      const icicleCount = Math.floor(len / 20);
      for (let i = 0; i < icicleCount; i++) {
        const u = 0.04 + rn() * 0.92;
        const h = 4 + rn() * 12;
        const r = 0.85 + rn() * 0.85;
        icicles.cone(r, h, 7, COLOR_ICICLE, {
          x: x0 + (x1 - x0) * u,
          y: HEADER_PIPE_Y - 7.1 - h / 2,
          z: z0 + (z1 - z0) * u,
          rx: PI,
        });
      }
    }

    // 2. Ceiling elbows, risers & weld collars (`v22.mjs` line 11), stopping cleanly 0.2 below S2 ceiling.
    for (const [ex, ez] of HEADER_ELBOW_POINTS) {
      const wx = ex * k * HORIZONTAL_SCALE;
      const wz = ez * k * HORIZONTAL_SCALE;
      metal.add(new THREE.SphereGeometry(8.4, 12, 8), COLOR_ALU, { x: wx, y: HEADER_PIPE_Y, z: wz });
      frost.add(lumpFrost(new THREE.SphereGeometry(9.2, 10, 8), 0.1), COLOR_ICE, { x: wx, y: HEADER_PIPE_Y, z: wz });
      const riserH = S2_CEILING_Y - 0.2 - HEADER_PIPE_Y;
      metal.cylinder(6.8, 6.8, riserH, 10, COLOR_ALU, {
        x: wx,
        y: HEADER_PIPE_Y + riserH * 0.5,
        z: wz,
      });
      metal.add(new THREE.TorusGeometry(7.8, 1.1, 6, 16), COLOR_WELD, {
        x: wx,
        y: S2_CEILING_Y - 1.3,
        z: wz,
        rx: PI / 2,
      });
    }

    // 3. Wall-mounted ambient vaporizer cooling units (2 per S2 room on the bare outer wall).
    const outerWallZ = k > 0 ? room.minZ : room.maxZ;
    const inwardDir: 1 | -1 = k > 0 ? 1 : -1;
    for (const ux of WALL_COOLER_XS) {
      const cx = ux * k;
      if (detailedCoolers) {
        addWallCoolingUnit(metal, frost, cx, outerWallZ, inwardDir, rn);
      } else {
        // Performance keeps a cheap readable silhouette at every cooler footprint while skipping fins and frost shells.
        simpleCoolers.box(56, 108, 12, COLOR_DARK, { x: cx, y: S2_FLOOR_Y + 55, z: outerWallZ + inwardDir * 7 });
        simpleCoolers.box(48, 94, 12.4, COLOR_ICE, { x: cx, y: S2_FLOOR_Y + 55, z: outerWallZ + inwardDir * 7 });
      }
    }

    // 4. Yellow safety strip along the tank aisle + center floor drain trench with 40 grate bars (`v21-cryo.js`).
    const safetyX = k > 0 ? room.maxX - 96 : room.minX + 96;
    metal.box(5, 0.2, 460, COLOR_SAFETY_LINE, { x: safetyX, y: S2_FLOOR_Y + 0.6, z: 0 });

    const drainX = (room.minX + room.maxX) * 0.5;
    metal.box(22, 0.2, 560, COLOR_DRAIN, { x: drainX, y: S2_FLOOR_Y + 0.65, z: 0 });
    for (let i = 0; i < 40; i++) {
      metal.box(21.6, 0.9, 3, COLOR_ALU, { x: drainX, y: S2_FLOOR_Y + 1.3, z: -273 + i * 14 });
    }

    // 5. Yellow wall-mounted O₂ monitor housing beside the room doorway (`v21-cryo.js` line 35).
    const monX = (k > 0 ? room.minX : room.maxX) + k * 3.7;
    const monZ = 104 * k * HORIZONTAL_SCALE;
    metal.box(7, 40, 30, COLOR_MONITOR_BODY, { x: monX, y: -344, z: monZ });
  }

  return {
    metal: metal.merge(),
    frost: frost.merge(),
    icicles: icicles.merge(),
    simpleCoolers: simpleCoolers.merge(),
  };
}

interface OxygenMonitor {
  readonly roomIndex: number;
  readonly canvas: HTMLCanvasElement | null;
  readonly texture: THREE.CanvasTexture | null;
  readonly screenMat: THREE.MeshBasicMaterial;
  readonly beaconMat: THREE.MeshStandardMaterial;
  o2: number;
  shownKey: string;
}

function redrawMonitor(mon: OxygenMonitor): void {
  const bad = mon.o2 < O2_ALERT_THRESHOLD;
  const crit = mon.o2 < O2_CRIT_THRESHOLD;
  const txt = mon.o2.toFixed(1).replace('.', ',');
  const key = `${txt}|${bad ? 1 : 0}|${crit ? 1 : 0}`;
  if (mon.shownKey === key) return;
  mon.shownKey = key;

  if (!mon.canvas || !mon.texture) {
    mon.screenMat.color.setHex(crit ? 0xff5a45 : bad ? 0xffbe3a : 0x4dffb0);
    return;
  }
  const g = mon.canvas.getContext('2d');
  if (!g) return;
  g.fillStyle = crit ? '#3a0704' : bad ? '#332204' : '#04211a';
  g.fillRect(0, 0, 192, 256);
  g.fillStyle = crit ? '#ff5a45' : bad ? '#ffbe3a' : '#4dffb0';
  g.textAlign = 'center';
  g.font = '700 40px Arial, sans-serif';
  g.fillText('O₂', 96, 50);
  g.font = '700 64px Arial, sans-serif';
  g.fillText(txt, 96, 130);
  g.font = '700 30px Arial, sans-serif';
  g.fillText('%', 96, 166);
  g.font = '700 28px Arial, sans-serif';
  g.fillText(crit ? 'SAIA JÁ' : bad ? 'ALERTA' : 'NORMAL', 96, 222);
  mon.texture.needsUpdate = true;
}

interface MistParticle {
  readonly room: HazardRoom;
  readonly speed: number;
  readonly baseY: number;
  readonly baseZ: number;
  x: number;
}

/**
 * S2 cryogenic plant details ported from `v21-cryo.js`, `v22-cryo.js` and `v22.mjs`:
 * striped tank plinths & hazard kerbs, dual brass valve manifolds with red spoked handwheels,
 * `NÍVEL` dial gauges, NFPA `N₂ LÍQUIDO −196 °C` placards, overhead insulated header pipes with
 * frost, icicles and ceiling elbows, wall-mounted frosted ambient vaporizer cooling banks,
 * epoxy floor with drain & safety lines, live wall O₂ monitors, and quality-gated ambient cold mist.
 * Zero real lights, zero shadows, zero external assets, zero coplanar faces.
 */
export class BaseCryoView {
  readonly group = new THREE.Group();
  private readonly rooms: readonly HazardRoom[];
  private readonly monitors: OxygenMonitor[] = [];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly ownedInstanced: THREE.InstancedMesh[] = [];

  private mistEnabled: boolean;
  private mistPoints: THREE.Points | null = null;
  private mistGeo: THREE.BufferGeometry | null = null;
  private mistMat: THREE.PointsMaterial | null = null;
  private mistTex: THREE.DataTexture | null = null;
  private mistPos: Float32Array | null = null;
  private mistSeeds: MistParticle[] = [];

  private disposed = false;

  constructor(hazards: BaseHazards, profile: QualityProfile = QUALITY[DEFAULT_QUALITY]) {
    this.group.name = 'base-cryo';
    this.rooms = hazards.nitrogenRooms;
    this.mistEnabled = profile.ventSmoke;

    const metalMat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.55,
      roughness: 0.4,
    }));
    const frostMat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.75,
      metalness: 0.08,
      emissive: 0x7fb4cc,
      emissiveIntensity: 0.12,
    }));
    const icicleMat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      roughness: 0.1,
      metalness: 0.1,
    }));

    // 1. Per-tank instanced fittings, hazard kerbs, dial gauges and NFPA placards.
    if (hazards.nitrogenTanks.length > 0) {
      const tankCount = hazards.nitrogenTanks.length;
      const fittings = buildTankFittingsGeometry();
      const kerbGeo = this.trackGeo(new THREE.CylinderGeometry(43.25, 43.25, 3.3, 8, 1, true));
      kerbGeo.rotateY(PI / 8);
      kerbGeo.translate(0, 2.05, 0);

      const kerbTex = this.trackTex(createHazardKerbTexture());
      const kerbMat = this.trackMat(new THREE.MeshStandardMaterial({
        map: kerbTex,
        roughness: 0.8,
      }));

      const gaugeGeo = this.trackGeo(new THREE.CircleGeometry(6.2, 20));
      gaugeGeo.translate(17, 70, 30.85);
      const gaugeTex = createGaugeFaceTexture();
      if (gaugeTex) this.trackTex(gaugeTex);
      const gaugeMat = this.trackMat(new THREE.MeshBasicMaterial(
        gaugeTex ? { map: gaugeTex } : { color: 0xf4f6f2 },
      ));

      const plateGeo = this.trackGeo(new THREE.CylinderGeometry(32.0, 32.0, 21, 8, 1, true, -0.72, 0.62));
      plateGeo.translate(0, 68, 0);
      const plateTex = createNfpaPlateTexture();
      if (plateTex) this.trackTex(plateTex);
      const plateMat = this.trackMat(new THREE.MeshStandardMaterial({
        ...(plateTex ? { map: plateTex } : { color: 0xf2f4f6 }),
        roughness: 0.6,
      }));

      const fittingsMesh = this.makeInstanced('cryo-tank-fittings', this.trackGeo(fittings.metal), metalMat, tankCount);
      const frostMesh = this.makeInstanced('cryo-tank-frost', this.trackGeo(fittings.frost), frostMat, tankCount);
      const icicleMesh = this.makeInstanced('cryo-tank-icicles', this.trackGeo(fittings.icicles), icicleMat, tankCount);
      const kerbMesh = this.makeInstanced('cryo-tank-kerbs', kerbGeo, kerbMat, tankCount);
      const gaugeMesh = this.makeInstanced('cryo-tank-gauges', gaugeGeo, gaugeMat, tankCount);
      const plateMesh = this.makeInstanced('cryo-tank-plates', plateGeo, plateMat, tankCount);

      const dummy = new THREE.Object3D();
      for (let i = 0; i < tankCount; i++) {
        const tank = hazards.nitrogenTanks[i];
        const room = hazards.nitrogenRooms[tank.room];
        // Match `base-hazard-nitrogen-accidents.ts` tank facing so fittings attach seamlessly to the existing shell.
        const yaw = room
          ? Math.atan2((room.minX + room.maxX) * 0.5 - tank.at.x, (room.minZ + room.maxZ) * 0.5 - tank.at.z)
          : 0;
        dummy.position.set(tank.at.x, tank.at.y, tank.at.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        fittingsMesh.setMatrixAt(i, dummy.matrix);
        frostMesh.setMatrixAt(i, dummy.matrix);
        icicleMesh.setMatrixAt(i, dummy.matrix);
        kerbMesh.setMatrixAt(i, dummy.matrix);
        gaugeMesh.setMatrixAt(i, dummy.matrix);
        plateMesh.setMatrixAt(i, dummy.matrix);
      }
      for (const im of [fittingsMesh, frostMesh, icicleMesh, kerbMesh, gaugeMesh, plateMesh]) {
        im.instanceMatrix.needsUpdate = true;
      }
    }

    // 2. Merged static overhead header pipes, ceiling elbows/risers, wall cooling units, floor drains & safety strips.
    const staticBuilt = buildStaticCryoGeometry(this.rooms, profile.cryoDetail);
    if (staticBuilt.metal) {
      const m = new THREE.Mesh(this.trackGeo(staticBuilt.metal), metalMat);
      m.name = 'cryo-pipes-and-coolers';
      this.group.add(m);
    }
    if (staticBuilt.frost) {
      const m = new THREE.Mesh(this.trackGeo(staticBuilt.frost), frostMat);
      m.name = 'cryo-pipes-frost';
      this.group.add(m);
    }
    if (staticBuilt.icicles) {
      const m = new THREE.Mesh(this.trackGeo(staticBuilt.icicles), icicleMat);
      m.name = 'cryo-pipes-icicles';
      this.group.add(m);
    }
    if (staticBuilt.simpleCoolers) {
      const m = new THREE.Mesh(this.trackGeo(staticBuilt.simpleCoolers), metalMat);
      m.name = 'cryo-simple-coolers';
      this.group.add(m);
    }

    // 3. Pale epoxy floor overlay (cut around lift shaft and S2->S3 crawl duct) + clipped tank floor frost.
    const epoxyGeo = buildEpoxyFloorGeometry(this.rooms);
    if (epoxyGeo) {
      const epoxyTex = createEpoxyFloorTexture();
      if (epoxyTex) this.trackTex(epoxyTex);
      const epoxyMat = this.trackMat(new THREE.MeshStandardMaterial({
        ...(epoxyTex ? { map: epoxyTex } : { color: 0x93a1a6 }),
        roughness: 0.42,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }));
      const m = new THREE.Mesh(this.trackGeo(epoxyGeo), epoxyMat);
      m.name = 'cryo-floor-epoxy';
      this.group.add(m);
    }

    const floorFrostGeo = buildFloorFrostGeometry(hazards);
    if (floorFrostGeo) {
      const frostTex = this.trackTex(createFloorFrostTexture());
      const floorFrostMat = this.trackMat(new THREE.MeshStandardMaterial({
        map: frostTex,
        transparent: true,
        depthWrite: false,
        roughness: 0.5,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }));
      const m = new THREE.Mesh(this.trackGeo(floorFrostGeo), floorFrostMat);
      m.name = 'cryo-floor-frost';
      this.group.add(m);
    }

    // 4. Wall-mounted live O₂ monitors (1 per S2 room, zero real lights).
    if (this.rooms.length > 0) {
      const screenGeo = this.trackGeo(new THREE.PlaneGeometry(25, 33));
      const beaconGeo = this.trackGeo(new THREE.CylinderGeometry(3.1, 3.4, 7, 12));
      for (let i = 0; i < this.rooms.length; i++) {
        const room = this.rooms[i];
        const k = room.minX >= 0 ? 1 : -1;
        const wallX = k > 0 ? room.minX : room.maxX;
        const monZ = 104 * k * HORIZONTAL_SCALE;
        const ry = k > 0 ? PI / 2 : -PI / 2;

        let canvas: HTMLCanvasElement | null = null;
        let texture: THREE.CanvasTexture | null = null;
        if (typeof document !== 'undefined') {
          canvas = document.createElement('canvas');
          canvas.width = 192;
          canvas.height = 256;
          texture = new THREE.CanvasTexture(canvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          this.trackTex(texture);
        }
        const screenMat = this.trackMat(new THREE.MeshBasicMaterial(
          texture ? { map: texture } : { color: 0x4dffb0 },
        ));
        const screenMesh = new THREE.Mesh(screenGeo, screenMat);
        screenMesh.name = `cryo-o2-screen-${i}`;
        screenMesh.position.set(wallX + k * 7.5, -344, monZ);
        screenMesh.rotation.y = ry;
        this.group.add(screenMesh);

        const beaconMat = this.trackMat(new THREE.MeshStandardMaterial({
          color: 0x5a3a08,
          emissive: 0xffa21a,
          emissiveIntensity: 0,
          roughness: 0.4,
        }));
        const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
        beaconMesh.name = `cryo-o2-beacon-${i}`;
        beaconMesh.position.set(wallX + k * 3.7, -320.2, monZ);
        this.group.add(beaconMesh);

        const mon: OxygenMonitor = {
          roomIndex: i,
          canvas,
          texture,
          screenMat,
          beaconMat,
          o2: O2_NORMAL,
          shownKey: '',
        };
        redrawMonitor(mon);
        this.monitors.push(mon);
      }
    }

    // 5. Quality-gated ambient floor cold mist (high & low only, never built on performance).
    if (this.mistEnabled) this.buildMist();
  }

  /** Gates ambient cold-floor mist at the source on `profile.ventSmoke` (high & low only). */
  setQuality(profile: QualityProfile): void {
    if (this.disposed) return;
    this.mistEnabled = profile.ventSmoke;
    if (!this.mistEnabled) {
      this.dropMist();
    } else if (!this.mistPoints) {
      this.buildMist();
    }
  }

  /** Updates the wall O₂ monitors (reacting to active S2 leaks) and ambient floor cold mist in place. */
  update(nitrogen: NitrogenState | undefined, dt: number, seconds: number): void {
    if (this.disposed) return;
    const step = dt > 0 ? dt : 0;
    const leakRoom = nitrogen?.leak ? nitrogen.leak.room : -1;

    for (const mon of this.monitors) {
      const leaking = leakRoom === mon.roomIndex;
      const target = leaking ? O2_LEAK_TARGET : O2_NORMAL;
      const rate = leaking ? 0.32 : 0.12;
      mon.o2 += (target - mon.o2) * Math.min(1, step * rate);
      redrawMonitor(mon);
      const alert = mon.o2 < O2_ALERT_THRESHOLD;
      const flash = alert && (((seconds % 0.8) + 0.8) % 0.8) < 0.4;
      const nextIntensity = flash ? 2 : 0;
      if (mon.beaconMat.emissiveIntensity !== nextIntensity) {
        mon.beaconMat.emissiveIntensity = nextIntensity;
      }
    }

    if (this.mistPoints && this.mistGeo && this.mistPos) {
      for (let i = 0; i < this.mistSeeds.length; i++) {
        const p = this.mistSeeds[i];
        p.x += p.speed * step;
        if (p.x > p.room.maxX - 30) p.x = p.room.minX + 30;
        const o = i * 3;
        this.mistPos[o] = p.x;
        this.mistPos[o + 1] = p.baseY + Math.sin(seconds * 0.6 + i) * 1.5;
        this.mistPos[o + 2] = p.baseZ;
      }
      this.mistGeo.attributes.position.needsUpdate = true;
    }
  }

  /** Current simulated O₂ percentage for room `roomIndex` (for tests and inspection). */
  oxygenAt(roomIndex: number): number | null {
    return this.monitors[roomIndex]?.o2 ?? null;
  }

  /** Detaches the root group and disposes every owned geometry, material and texture once (idempotent). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.dropMist();
    this.group.removeFromParent();
    for (const im of this.ownedInstanced) im.dispose();
    this.ownedInstanced.length = 0;
    this.group.clear();
    for (const geo of this.ownedGeometries) geo.dispose();
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedTextures.length = 0;
    this.monitors.length = 0;
  }

  private buildMist(): void {
    if (this.mistPoints || this.rooms.length === 0) return;
    const rn = makeRng(2129);
    const total = this.rooms.length * MIST_PER_ROOM;
    const pos = new Float32Array(total * 3);
    const seeds: MistParticle[] = [];
    let idx = 0;
    for (const room of this.rooms) {
      const spanX = Math.max(10, room.maxX - room.minX - 60);
      const spanZ = Math.max(10, room.maxZ - room.minZ - 80);
      for (let i = 0; i < MIST_PER_ROOM; i++) {
        const x = room.minX + 30 + rn() * spanX;
        const baseY = S2_FLOOR_Y + 6 + rn() * 10;
        const baseZ = room.minZ + 40 + rn() * spanZ;
        seeds.push({ room, speed: 7 + rn() * 12, baseY, baseZ, x });
        pos[idx * 3] = x;
        pos[idx * 3 + 1] = baseY;
        pos[idx * 3 + 2] = baseZ;
        idx++;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.computeBoundingSphere();

    const tex = createPuffTexture();
    const mat = new THREE.PointsMaterial({
      size: MIST_POINT_SIZE_UNITS,
      map: tex,
      color: 0xdff3fb,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.name = 'cryo-ambient-mist';
    pts.frustumCulled = false;

    this.mistGeo = geo;
    this.mistMat = mat;
    this.mistTex = tex;
    this.mistPos = pos;
    this.mistSeeds = seeds;
    this.mistPoints = pts;
    this.group.add(pts);
  }

  private dropMist(): void {
    if (!this.mistPoints) return;
    this.mistPoints.removeFromParent();
    this.mistGeo?.dispose();
    this.mistMat?.dispose();
    this.mistTex?.dispose();
    this.mistPoints = null;
    this.mistGeo = null;
    this.mistMat = null;
    this.mistTex = null;
    this.mistPos = null;
    this.mistSeeds = [];
  }

  private makeInstanced(
    name: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    count: number,
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.name = name;
    mesh.frustumCulled = false;
    this.ownedInstanced.push(mesh);
    this.group.add(mesh);
    return mesh;
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.ownedGeometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.ownedMaterials.push(mat);
    return mat;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.ownedTextures.push(tex);
    return tex;
  }
}
