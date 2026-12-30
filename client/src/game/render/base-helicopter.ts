import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../../../../shared/src/math.ts';
import { TICK_RATE } from '../../../../shared/src/constants.ts';
import {
  AIRCRAFT_FIRE_TICKS,
  AIRCRAFT_KINDS,
  AIRCRAFT_SMOKE_END_TICKS,
  wreckSinkProgress,
  type AircraftKind,
  type CrashState,
} from '@calindra-strike/shared';
import { FireSheets } from './base-flames.ts';
import { HelicopterBlast } from './helicopter-blast.ts';
import { DENSE_CRATER_LIT, DENSE_SHADE_DARK, DENSE_SHADE_LIT, type DenseEye } from './dense-smoke.ts';
import { DenseSmoke } from './dense-smoke-view.ts';
import type { SmokeLook } from './prop-motion.ts';
import { DEFAULT_QUALITY, QUALITY, type QualityProfile } from './quality.ts';
import { markTexture } from './uniforms.ts';

/** Helicopter states matching the escape rules (`gone`, `called`, `landing`, `ok`, `broken`, `critical`, `burning`, `takeoff`). */
export type HelicopterStatus =
  | 'gone'
  | 'called'
  | 'landing'
  | 'ok'
  | 'broken'
  | 'critical'
  | 'burning'
  | 'takeoff';

/** World-space resting spot of the rescue helicopter on the bunker helipad. */
export interface HelicopterPlace extends Vec3 {
  /** Parked heading in radians around Y; defaults to the preview heading (0.62 rad). */
  readonly yaw?: number;
}

/**
 * Plain readonly pose driven by the future `shared/src/base/helicopter.ts` state or a local cutscene.
 * Position and orientation default to the parked helipad pose when omitted.
 */
export interface HelicopterPose {
  readonly status: HelicopterStatus;
  readonly position?: Vec3;
  readonly yaw?: number;
  readonly pitch?: number;
  readonly roll?: number;
  /**
   * Desired rotor speed share in `[0, 1]` (0 = still, 1 = full flight RPM).
   * Defaults to 1 during `landing` and `takeoff`, and 0 otherwise, ramping gradually over time.
   */
  readonly rotorTarget?: number;
  /** Seconds elapsed in the current state (`critical` 0..6 s, `burning` 0..35 s). */
  readonly stateSeconds?: number;
}

/** Smoke colour mix along the grey -> black -> white timeline, in `[0, 1]` weights. */
export interface SmokeStageMix {
  /** Share of dense black soot (`1` at peak fire, `0` when grey or white). */
  readonly black: number;
  /** Share of pale white cooling vapour (`1` as the fire dies out). */
  readonly white: number;
  /** Share of orange fire glow lighting the column foot (`0..1`). */
  readonly fireLight: number;
}

/** Full main rotor angular speed in flight (rad/s, matches preview `26`). */
export const HELI_ROTOR_MAX_RAD_PER_S = 26;
/** Tail rotor angular speed multiplier against the main rotor (matches preview `1.4`). */
export const HELI_TAIL_ROTOR_RATIO = 1.4;
/** Parked heading of the rescue helicopter on the helipad (radians, matches preview `0.62`). */
export const HELI_PARKED_YAW_RAD = 0.62;

const HELI_ROTOR_SPIN_DOWN_RAD_PER_S2 = 5;
const HELI_ROTOR_SPIN_UP_BASE = 2;
const HELI_ROTOR_SPIN_UP_GAIN = 0.28;

const HELI_OLIVE = 0x596640;
const HELI_DARK_OLIVE = 0x3f4a2e;
const HELI_GUNMETAL = 0x2b2e2a;
const HELI_GLASS = 0x0c2028;
const HELI_BURNT = 0x1b1a18;
const HELI_BEACON_RED = 0xff3426;
const HELI_NAV_GREEN = 0x58ffa0;
const EITRI_LIME = 0x93d500;

const WRECK_OLIVE = 0x596043;
const WRECK_DARK_OLIVE = 0x353c30;
const WRECK_STEEL = 0x696e68;
const WRECK_RUST = 0x76513b;
const WRECK_SOOT = 0x292825;
const WRECK_BLACK = 0x121615;
const WRECK_RUBBER = 0x252827;
const WRECK_EARTH = 0x514337;
const WRECK_GREY = 0x777e7c;
const WRECK_GREY_DARK = 0x4b5353;
const WRECK_GLASS = 0x2d454b;

const JET_BODY_GREY = 0x59636b;
const JET_CANOPY_BLUE = 0x1a2c38;

const FLAME_MAX_SLOTS = 6;

const HELI_SMOKE_BASE_SIZE = 74;
const HELI_SMOKE_LOOK: SmokeLook = { rise: 240, maxAlpha: 0.88 };
const WRECK_SMOKE_BASE_SIZE = 86;
const WRECK_SMOKE_LOOK: SmokeLook = { rise: 280, maxAlpha: 0.9 };
const FALLING_SMOKE_LOOK: SmokeLook = { rise: 140, maxAlpha: 0.78 };

const GREY_SHADE_DARK = 0.28;
const GREY_SHADE_LIT = 0.56;
const WHITE_SHADE_DARK = 0.64;
const WHITE_SHADE_LIT = 0.92;

const HELI_BURN_FADE_START_S = 20;
const HELI_BURN_FADE_SPAN_S = 9;
const HELI_BURN_SINK_START_S = 28;
const HELI_BURN_SINK_SPAN_S = 7;
const HELI_BURN_END_S = 35;
const HELI_CRITICAL_S = 6;
const WRECK_SINK_DEPTH_UNITS = 62;

const AIRCRAFT_FIRE_SECONDS = AIRCRAFT_FIRE_TICKS / TICK_RATE;
const AIRCRAFT_SMOKE_END_SECONDS = AIRCRAFT_SMOKE_END_TICKS / TICK_RATE;

const FAR_EYE: DenseEye = { x: 1e6, y: 1e6, z: 1e6 };
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;

const FLAME_OFFSETS: readonly (readonly [x: number, y: number, z: number, size: number])[] = [
  [0, 32, 0, 58],
  [-24, 24, -18, 44],
  [24, 26, 16, 46],
  [-16, 20, 26, 38],
  [18, 22, -26, 40],
  [0, 28, -34, 36],
];

const CRITICAL_FLAME_OFFSETS: readonly (readonly [x: number, y: number, z: number, size: number])[] = [
  [0, 92, 10, 26],
  [-10, 90, 18, 20],
  [10, 90, 18, 20],
  [0, 94, 24, 18],
  [-8, 88, 2, 16],
  [8, 88, 2, 16],
];

interface PartTransform {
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

function clamp01(u: number): number {
  return u < 0 ? 0 : u > 1 ? 1 : u;
}

function smooth(u: number): number {
  const t = clamp01(u);
  return t * t * (3 - 2 * t);
}

interface MutableSmokeStageMix {
  black: number;
  white: number;
  fireLight: number;
}

function writeSmokeStageMix(
  out: MutableSmokeStageMix,
  elapsedSeconds: number,
  greyEnd: number,
  whiteStart: number,
  whiteEnd: number,
): void {
  if (elapsedSeconds < 0) {
    out.black = 0;
    out.white = 0;
    out.fireLight = 0.25;
    return;
  }
  if (elapsedSeconds < greyEnd) {
    const black = smooth(elapsedSeconds / greyEnd);
    out.black = black;
    out.white = 0;
    out.fireLight = 0.45 + 0.55 * black;
    return;
  }
  if (elapsedSeconds < whiteStart) {
    out.black = 1;
    out.white = 0;
    out.fireLight = 1;
    return;
  }
  const white = smooth((elapsedSeconds - whiteStart) / Math.max(0.001, whiteEnd - whiteStart));
  out.black = 1 - white;
  out.white = white;
  out.fireLight = 1 - white;
}

/**
 * Pure smoke stage progression: grey at ignition (`0..greyEnd`), dense black during peak burn (`greyEnd..whiteStart`),
 * then fading into pale white cooling steam (`whiteStart..whiteEnd`).
 */
export function smokeStageMix(
  elapsedSeconds: number,
  greyEnd: number,
  whiteStart: number,
  whiteEnd: number,
): SmokeStageMix {
  const out: MutableSmokeStageMix = { black: 0, white: 0, fireLight: 0 };
  writeSmokeStageMix(out, elapsedSeconds, greyEnd, whiteStart, whiteEnd);
  return out;
}

/** Advances rotor angular velocity gradually toward `targetRadPerS` (same asymmetric curve as preview). */
export function stepRotorSpeed(current: number, targetRadPerS: number, dt: number): number {
  const step = Math.max(0, dt);
  if (step === 0) return current;
  const maxUp = step * (HELI_ROTOR_SPIN_UP_BASE + current * HELI_ROTOR_SPIN_UP_GAIN);
  const maxDown = -step * HELI_ROTOR_SPIN_DOWN_RAD_PER_S2;
  const delta = Math.max(maxDown, Math.min(maxUp, targetRadPerS - current));
  return Math.max(0, current + delta);
}

function normalizeGeometry(source: THREE.BufferGeometry, keepUv: boolean): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  if (geo !== source) source.dispose();
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  if (!keepUv) geo.deleteAttribute('uv');
  return geo;
}

function transformGeometry(geo: THREE.BufferGeometry, t: PartTransform): THREE.BufferGeometry {
  if (t.sx !== undefined || t.sy !== undefined || t.sz !== undefined) {
    geo.scale(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
  }
  if (t.rx) geo.rotateX(t.rx);
  if (t.ry) geo.rotateY(t.ry);
  if (t.rz) geo.rotateZ(t.rz);
  if (t.x !== 0 || t.y !== 0 || t.z !== 0) geo.translate(t.x, t.y, t.z);
  return geo;
}

/** Collects static primitives with per-vertex colour into one merged buffer geometry. */
class ColoredBuilder {
  private readonly pieces: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, color: number, t?: PartTransform): this {
    const geo = normalizeGeometry(source, false);
    if (t) transformGeometry(geo, t);
    const rgb = new THREE.Color(color);
    const count = geo.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) rgb.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.pieces.push(geo);
    return this;
  }

  addMatrix(source: THREE.BufferGeometry, color: number, matrix: THREE.Matrix4): this {
    const geo = normalizeGeometry(source, false);
    geo.applyMatrix4(matrix);
    const rgb = new THREE.Color(color);
    const count = geo.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) rgb.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.pieces.push(geo);
    return this;
  }

  box(w: number, h: number, d: number, color: number, t: PartTransform): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, t);
  }

  cylinder(rTop: number, rBot: number, h: number, segs: number, color: number, t: PartTransform): this {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, segs), color, t);
  }

  oval(sx: number, sy: number, sz: number, color: number, t: PartTransform, segs = 16): this {
    return this.add(new THREE.SphereGeometry(1, segs, 10), color, { ...t, sx, sy, sz });
  }

  rod(a: readonly [number, number, number], b: readonly [number, number, number], radius: number, color: number, sides = 10, base?: THREE.Matrix4): this {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const delta = vb.clone().sub(va);
    const len = delta.length();
    if (len < 1e-5) return this;
    const mid = va.lerp(vb, 0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
    if (base) mat.premultiply(base);
    return this.addMatrix(new THREE.CylinderGeometry(radius, radius, len, sides), color, mat);
  }

  pipe(points: readonly (readonly [number, number, number])[], radius: number, color: number, closed = false, base?: THREE.Matrix4): this {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), closed);
    const geo = new THREE.TubeGeometry(curve, points.length * 4, radius, 7, closed);
    return base ? this.addMatrix(geo, color, base) : this.add(geo, color);
  }

  /** Lofted elliptical airframe skin running aft to forward along Z, open on broken ends. */
  skin(stations: readonly (readonly [z: number, y: number, rx: number, ry: number, x?: number])[], color: number, n = 20, jagged = 0, base?: THREE.Matrix4): this {
    const points: number[] = [];
    const idx: number[] = [];
    stations.forEach(([z, y, rx, ry, x = 0], row) => {
      for (let j = 0; j < n; j++) {
        const a = (TAU * j) / n;
        const tear = row === 0 ? jagged * (Math.sin(j * 8.3) + 0.4 * Math.cos(j * 3)) : 0;
        points.push(x + rx * Math.cos(a), y + ry * Math.sin(a), z + tear);
        if (row > 0) {
          const a0 = (row - 1) * n + j;
          const a1 = (row - 1) * n + ((j + 1) % n);
          idx.push(a0, a1, a0 + n, a1, a1 + n, a0 + n);
        }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return base ? this.addMatrix(geo, color, base) : this.add(geo, color);
  }

  /** Cut sheet-metal polygon with real thickness (coordinates describe the upper face). */
  sheet(pts: readonly (readonly [number, number, number])[], color: number, thick = 1, base?: THREE.Matrix4): this {
    const positions = pts.flat().concat(pts.flatMap(([x, y, z]) => [x, y - thick, z]));
    const idx: number[] = [];
    const n = pts.length;
    for (let j = 1; j < n - 1; j++) idx.push(0, j, j + 1, n, n + j + 1, n + j);
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      idx.push(j, j + n, k, k, j + n, k + n);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(idx);
    const flat = geo.toNonIndexed();
    geo.dispose();
    flat.computeVertexNormals();
    return base ? this.addMatrix(flat, color, base) : this.add(flat, color);
  }

  merge(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.pieces, false);
    for (const piece of this.pieces) piece.dispose();
    this.pieces.length = 0;
    if (!merged) throw new Error('Failed to merge helicopter geometry');
    merged.computeBoundingSphere();
    return merged;
  }
}

function mergeUvs(pieces: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = pieces.map((piece) => normalizeGeometry(piece, true));
  const merged = mergeGeometries(normalized, false);
  for (const piece of normalized) piece.dispose();
  if (!merged) throw new Error('Failed to merge UV helicopter geometry');
  merged.computeBoundingSphere();
  return merged;
}

function createStencilTexture(text: string, width: number, height: number, fg = '#e8ead8'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.max(32, Math.round((512 * height) / width));
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${Math.round(canvas.height * 0.8)}px "Saira Condensed", Arial Narrow, Arial, sans-serif`;
  g.fillText(text, 256, canvas.height / 2, 500);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createPlateTexture(bg: string, fg: string, title: string, sub: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.fillStyle = bg;
  c.fillRect(0, 0, 512, 128);
  c.strokeStyle = fg;
  c.lineWidth = 2;
  c.strokeRect(7, 7, 498, 114);
  c.fillStyle = fg;
  c.font = 'bold 48px sans-serif';
  c.fillText(title, 19, 64, 473);
  c.font = 'bold 24px monospace';
  c.fillText(sub, 21, 102, 470);
  for (let i = 0; i < 90; i++) {
    c.globalAlpha = 0.42;
    c.fillStyle = bg;
    c.fillRect((i * 193) % 510, (i * 47) % 126, 2 + (i % 14), 1 + (i % 3));
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildHelicopterBodyGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();

  // Tapered fuselage lathe oriented nose toward -z.
  const hullPts = [
    [-96, 3], [-84, 12], [-58, 25], [-20, 33], [30, 33], [62, 24], [84, 11], [90, 3],
  ].map(([y, r]) => new THREE.Vector2(r, y));
  b.add(new THREE.LatheGeometry(hullPts, 26), HELI_OLIVE, { x: 0, y: 50, z: 0, rx: Math.PI / 2, sz: 1.06 });

  // Cabin doors, landing skids and angled struts.
  for (const s of [-1, 1] as const) {
    b.box(2, 34, 44, HELI_DARK_OLIVE, { x: s * 33, y: 50, z: 8 });
    b.cylinder(3, 3, 170, 12, HELI_GUNMETAL, { x: s * 34, y: 4, z: -4, rx: Math.PI / 2 });
    for (const z of [-40, 34] as const) {
      b.box(4, 26, 4, HELI_GUNMETAL, { x: s * 29, y: 16, z, rz: s * 0.35 });
    }
  }

  // Turbine cowling, tail boom, vertical fin, horizontal stabilizer and main rotor mast.
  b.cylinder(18, 22, 62, 16, HELI_DARK_OLIVE, { x: 0, y: 86, z: 14, rx: Math.PI / 2 });
  b.cylinder(7, 16, 170, 16, HELI_OLIVE, { x: 0, y: 60, z: 150, rx: Math.PI / 2 });
  b.box(5, 58, 28, HELI_OLIVE, { x: 0, y: 84, z: 232, rx: -0.35 });
  b.box(76, 3, 18, HELI_OLIVE, { x: 0, y: 62, z: 196 });
  b.cylinder(4, 5, 26, 12, HELI_GUNMETAL, { x: 0, y: 112, z: 0 });

  return b.merge();
}

function buildHelicopterGlassGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  const nose = new THREE.SphereGeometry(30, 24, 14, 0, TAU, 0, Math.PI * 0.55);
  b.add(nose, HELI_GLASS, { x: 0, y: 51, z: -58, sx: 0.92, sy: 0.95, sz: 1.12, rx: -0.75 });
  for (const s of [-1, 1] as const) {
    // Side window extends cleanly outside the side door (x = 34.0 -> 34.65) so no faces are coplanar.
    b.box(2.5, 16, 30, HELI_GLASS, { x: s * 33.4, y: 58, z: 8 });
  }
  return b.merge();
}

function buildHelicopterNavGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.add(new THREE.SphereGeometry(4, 8, 6), HELI_BEACON_RED, { x: 0, y: 20, z: -20 });
  b.add(new THREE.SphereGeometry(4, 8, 6), HELI_NAV_GREEN, { x: 34, y: 50, z: 40 });
  return b.merge();
}

function buildHelicopterMainRotorGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.cylinder(8, 8, 6, 12, HELI_GUNMETAL, { x: 0, y: 0, z: 0 });
  for (let i = 0; i < 4; i++) {
    const yaw = (i * Math.PI) / 2 + 0.4;
    const arm = new THREE.Matrix4().makeRotationY(yaw);
    const blade = new THREE.BoxGeometry(196, 1.6, 12);
    blade.rotateZ(-0.035);
    blade.translate(104, 0, 0);
    b.addMatrix(blade, HELI_GUNMETAL, arm);
  }
  return b.merge();
}

function buildHelicopterTailRotorGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.cylinder(3.2, 3.2, 2.4, 10, HELI_GUNMETAL, { x: 0, y: 0, z: 0, rz: Math.PI / 2 });
  // Four radial blades extending from the hub without overlapping each other at the centre.
  for (let i = 0; i < 4; i++) {
    const roll = (i * Math.PI) / 2;
    const arm = new THREE.Matrix4().makeRotationX(roll);
    const blade = new THREE.BoxGeometry(1.5, 19.5, 5.5);
    blade.translate(0, 12.2, 0);
    b.addMatrix(blade, HELI_GUNMETAL, arm);
  }
  return b.merge();
}

function buildHelicopterStencilGeometry(): THREE.BufferGeometry {
  const right = transformGeometry(new THREE.PlaneGeometry(74, 15), { x: 34.8, y: 34, z: 8, ry: Math.PI / 2 });
  const left = transformGeometry(new THREE.PlaneGeometry(74, 15), { x: -34.8, y: 34, z: 8, ry: -Math.PI / 2 });
  return mergeUvs([right, left]);
}

function buildHelicopterMarkGeometry(): THREE.BufferGeometry {
  const right = transformGeometry(new THREE.PlaneGeometry(26, 26), { x: 13.8, y: 63, z: 108, ry: Math.PI / 2 });
  const left = transformGeometry(new THREE.PlaneGeometry(26, 26), { x: -13.8, y: 63, z: 108, ry: -Math.PI / 2 });
  return mergeUvs([right, left]);
}

/** Compact intact fighter silhouette used during the falling phase before impact. */
function buildFallingJetGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.cylinder(9, 13, 150, 12, JET_BODY_GREY, { x: 0, y: 0, z: 0, rx: Math.PI / 2 });
  b.add(new THREE.ConeGeometry(9, 46, 12), JET_BODY_GREY, { x: 0, y: 0, z: -98, rx: -Math.PI / 2 });
  b.oval(6.4, 6.4, 19.2, JET_CANOPY_BLUE, { x: 0, y: 9, z: -46 }, 12);
  const addWing = (pts: readonly (readonly [number, number])[], x: number, y: number, z: number, vertical: boolean): void => {
    const sh = new THREE.Shape();
    pts.forEach(([px, py], idx) => (idx === 0 ? sh.moveTo(px, py) : sh.lineTo(px, py)));
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false });
    if (vertical) b.add(geo, JET_BODY_GREY, { x, y, z, ry: Math.PI / 2 });
    else b.add(geo, JET_BODY_GREY, { x, y, z, rx: Math.PI / 2 });
  };
  for (const s of [-1, 1] as const) {
    addWing([[s * 8, -30], [s * 92, 44], [s * 92, 60], [s * 8, 48]], 0, 1, 0, false);
    addWing([[s * 8, 52], [s * 44, 82], [s * 44, 92], [s * 8, 84]], 0, 1, 0, false);
    addWing([[-46, 6], [-84, 46], [-94, 46], [-84, 6]], s * 12, 0, 0, true);
  }
  return b.merge();
}

function addScatterDebris(b: ColoredBuilder, sx: number, sz: number, count: number): void {
  const palette = [WRECK_SOOT, WRECK_RUST, WRECK_GREY_DARK, WRECK_STEEL] as const;
  for (let j = 0; j < count; j++) {
    const a = j * 2.39996;
    const r = 0.56 + 0.4 * (((j * 17) % 11) / 10);
    const x = sx * r * Math.cos(a);
    const z = sz * r * Math.sin(a);
    b.sheet(
      [[x, 1.1, z], [x + 2 + (j % 5), 0.8, z + 1], [x + 1, 1 + (j % 3), z + 3 + (j % 5)]],
      palette[j % 4],
      0.6,
    );
  }
}

interface WreckGeometries {
  readonly body: THREE.BufferGeometry;
  readonly glass: THREE.BufferGeometry;
  readonly plate: THREE.BufferGeometry;
}

/** Downed fighter jet wreck matching the approved preview's jet wreck (`jetWreck`). */
function buildJetWreckGeometries(): WreckGeometries {
  const b = new ColoredBuilder();
  const glass = new ColoredBuilder();

  // Crescent of thrown earth around the buried radome.
  for (let j = 0; j < 18; j++) {
    const a = -2.2 + j * 0.26;
    b.oval(6 + (j % 3), 2 + (j % 4), 5, j % 4 ? WRECK_EARTH : WRECK_SOOT, {
      x: 22 * Math.sin(a),
      y: 1.3,
      z: 74 + 15 * Math.cos(a),
      ry: -a,
    }, 10);
  }
  b.oval(21, 0.8, 16, WRECK_SOOT, { x: 0, y: 0.8, z: 72 }, 12);

  // Forward fuselage stations tapering into the dirt, open charred break at aft end.
  b.skin([[-20, 17, 14, 12], [-11, 17, 16, 13], [1, 16, 15.5, 12]], WRECK_SOOT, 24, 4);
  b.skin([[1, 16, 15.5, 12], [12, 15, 15, 11.6]], WRECK_GREY_DARK, 20);
  b.skin([[12, 15, 15, 11.6], [32, 13, 13, 10], [55, 10, 9, 7], [67, 7, 6, 5]], WRECK_GREY, 20);
  b.skin([[67, 7, 6, 5], [78, 3.1, 2.4, 2.4], [85, 1.4, 0.25, 0.25]], WRECK_GREY_DARK, 16);

  // Canopy frame, glazed canopy bubble, canopy bow and twin side air intakes.
  b.oval(8.9, 7.8, 20, WRECK_GREY_DARK, { x: 0, y: 21.5, z: 34, rx: 8 * RAD }, 16);
  glass.oval(8.2, 7.8, 18.8, WRECK_GLASS, { x: 0, y: 22.4, z: 34, rx: 8 * RAD }, 16);
  b.pipe([[-8, 23, 34], [-6, 27.8, 34], [0, 30.1, 34], [6, 27.8, 34], [8, 23, 34]], 0.62, WRECK_STEEL);
  for (const s of [-1, 1] as const) {
    b.oval(5.8, 6.2, 17, WRECK_GREY_DARK, { x: s * 12.7, y: 12.8, z: 12 }, 12);
    b.oval(4.4, 4.1, 6.6, WRECK_BLACK, { x: s * 13.3, y: 13.2, z: 23.2 }, 10);
  }

  // Intact port wing, trailing flap, sheared starboard wing stub, exposed ribs and detached tip.
  b.sheet([[-9, 15, 28], [-37, 10, 0], [-62, 5, -28], [-60, 4.8, -35], [-12, 13, -19]], WRECK_GREY, 1.8);
  b.sheet([[-22, 11.4, -22.2], [-59, 4.9, -35.2], [-58, 4.6, -39.2], [-23, 11.0, -26.5]], WRECK_GREY_DARK, 1.0);
  b.sheet([[10, 15, 27], [23, 11, 13], [20, 10, 6], [25, 9, -3], [18, 10, -18], [10, 13, -19]], WRECK_GREY_DARK, 2);
  b.sheet([[33, 3.4, 17], [63, 2, -5], [83, 6, -26], [81, 7, -33], [32, 2.3, -14], [35, 4.8, -3], [30, 3.9, 6]], WRECK_GREY, 1.5);
  for (let j = 0; j < 4; j++) {
    b.rod([19, 11.6, j * 6 - 13], [25 + (j % 2) * 3, 9, j * 6 - 12], 0.65, WRECK_STEEL, 8);
  }

  // Broken aft fuselage section twisted 12 deg.
  const aftMat = new THREE.Matrix4().compose(
    new THREE.Vector3(-7, 0, -4),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 12 * RAD, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  b.skin([[-96, 11, 8, 7], [-84, 13, 11, 9], [-57, 15, 14, 11], [-47, 15, 15, 12]], WRECK_GREY_DARK, 18, 0, aftMat);
  b.skin([[-34, 15, 15, 12], [-47, 15, 15, 12]], WRECK_SOOT, 24, 4.7, aftMat);
  b.rod([0, 15, -43], [0, 15, -42], 10.6, WRECK_BLACK, 14, aftMat);
  b.skin([[-97, 11, 7, 6], [-91, 11.5, 6, 5]], WRECK_STEEL, 14, 0, aftMat);
  b.rod([0, 11.5, -91], [0, 11.5, -90], 5.7, WRECK_BLACK, 12, aftMat);
  for (const s of [-1, 1] as const) {
    b.sheet([[s * 6, 16, -61], [s * 34, 6, -85], [s * 30, 6, -90], [s * 5, 15, -80]], WRECK_GREY, 1.3, aftMat);
    b.rod([s * 8, 19, -40], [s * 10, 17, -30], 0.8, WRECK_RUST, 8, aftMat);
  }
  b.sheet([[0, 20, -53], [-6, 45, -80], [-6, 46, -87], [0, 20, -83]], WRECK_GREY, 2, aftMat);

  addScatterDebris(b, 68, 74, 18);

  const plate = transformGeometry(new THREE.PlaneGeometry(9, 5), { x: -39, y: 10.1, z: -14, rx: -Math.PI / 2, ry: -0.18, rz: 0.32 });
  return { body: b.merge(), glass: glass.merge(), plate };
}

/** Downed transport helicopter wreck matching the approved preview's helicopter wreck (`heliWreck`). */
function buildHeliWreckGeometries(): WreckGeometries {
  const b = new ColoredBuilder();
  const glass = new ColoredBuilder();

  const bodyMat = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 18, 10),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 74 * RAD)),
    new THREE.Vector3(1, 1, 1),
  );
  b.skin([[-38, 0, 11.5, 12], [-31, 0, 15, 14.5], [-23, 0, 16, 15]], WRECK_SOOT, 24, 3.8, bodyMat);
  b.skin(
    [[-23, 0, 16, 15], [-12, 0, 17, 15.5], [22, 0, 17, 15.5], [35, -0.5, 15, 14], [44, -2, 11, 11], [50, -4, 5, 6], [52, -4, 0.3, 0.3]],
    WRECK_OLIVE,
    24,
    0,
    bodyMat,
  );
  glass.addMatrix(
    transformGeometry(new THREE.SphereGeometry(1, 16, 10), { x: 0, y: 3.5, z: 37, sx: 14.1, sy: 10.4, sz: 11.3 }),
    WRECK_GLASS,
    bodyMat,
  );
  b.pipe([[0, 13, 33], [0, 13.4, 38], [0, 9.6, 45.4], [0, 3, 48.5]], 0.85, WRECK_DARK_OLIVE, false, bodyMat);

  for (const s of [-1, 1] as const) {
    b.addMatrix(transformGeometry(new THREE.BoxGeometry(1.7, 19, 28), { x: s * 15.7, y: 0, z: 5 }), WRECK_DARK_OLIVE, bodyMat);
    for (const z of [-10, 2, 15, 27] as const) {
      b.addMatrix(transformGeometry(new THREE.BoxGeometry(1, 8.7, 9.6), { x: s * 16.35, y: 4.2, z }), WRECK_STEEL, bodyMat);
      glass.addMatrix(transformGeometry(new THREE.BoxGeometry(0.55, 7.3, 8.2), { x: s * 16.93, y: 4.3, z }), WRECK_GLASS, bodyMat);
    }
    b.rod([s * 17, -0.8, 12], [s * 17, -0.8, 15], 0.58, WRECK_STEEL, 8, bodyMat);
    b.addMatrix(
      transformGeometry(new THREE.SphereGeometry(1, 12, 8), { x: s * 7, y: 13, z: -7, sx: 5.6, sy: 5.6, sz: 17 }),
      WRECK_DARK_OLIVE,
      bodyMat,
    );
    b.rod([s * 7, 14, -19], [s * 7, 14.6, -27], 3.4, WRECK_SOOT, 10, bodyMat);
    b.pipe([[s * 10, -11, -19], [s * 10, -17, -17], [s * 10, -18, 14], [s * 10, -16, 24]], 1.3, WRECK_STEEL, false, bodyMat);
  }

  b.rod([0, 14, -4], [0, 25, -4], 2.5, WRECK_STEEL, 10, bodyMat);
  b.addMatrix(
    transformGeometry(new THREE.SphereGeometry(1, 12, 8), { x: 0, y: 25, z: -4, sx: 4.4, sy: 2.4, sz: 4.4 }),
    WRECK_GREY_DARK,
    bodyMat,
  );

  // Buckled blades radiating from the rolled mast hub.
  const hub = new THREE.Vector3(0, 25, -4).applyMatrix4(bodyMat);
  for (const [dx, dy, dz] of [[-9, 5, 52], [4, -21, -49], [-18, 25, -12], [13, -23, 16]] as const) {
    const at = (f: number, w: number, lift: number): readonly [number, number, number] => [
      hub.x + dx * f + w,
      Math.max(1.7, hub.y + dy * f + lift),
      hub.z + dz * f,
    ];
    b.rod([hub.x, hub.y, hub.z], at(0.17, 0, 0), 1.05, WRECK_STEEL, 8);
    b.sheet(
      [at(0.13, -1.4, 0), at(0.65, -2, 0), at(1, -0.6, -7), at(1, 1.2, -7), at(0.65, 2.4, 0.3), at(0.13, 1.4, 0)],
      WRECK_SOOT,
      0.65,
    );
  }

  // Separated tail boom twisted -21 deg with fin, stabilizer and 3-blade tail rotor.
  const tailMat = new THREE.Matrix4().compose(
    new THREE.Vector3(16, 0, -32),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -21 * RAD, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  b.skin([[-6, 9.5, 9, 8], [-14, 9, 7.8, 7]], WRECK_SOOT, 18, 3.2, tailMat);
  b.skin([[-69, 6, 1.2, 1.3], [-60, 6, 2.8, 3.1], [-36, 7, 4.9, 4.7], [-14, 9, 7.8, 7]], WRECK_OLIVE, 18, 0, tailMat);
  b.sheet([[0, 6, -49], [8, 20, -65], [9, 20, -70], [0, 5, -68]], WRECK_DARK_OLIVE, 1.4, tailMat);
  b.sheet([[-1, 9, -44], [-18, 2.1, -55], [-17, 2, -60], [2, 8, -53]], WRECK_OLIVE, 1.2, tailMat);
  b.rod([6, 17, -65], [11.6, 17, -65], 1.5, WRECK_STEEL, 10, tailMat);
  for (let j = 0; j < 3; j++) {
    const a = (TAU * j) / 3 + 0.3;
    const yz = (r: number, w: number): readonly [number, number, number] => [
      10.8 + 0.08 * r,
      17 + r * Math.sin(a) + w * Math.cos(a),
      -65 + r * Math.cos(a) - w * Math.sin(a),
    ];
    b.sheet([yz(1.4, -0.7), yz(13, -1.1), yz(13, 1), yz(1.4, 0.7)], WRECK_BLACK, 0.55, tailMat);
  }

  for (let j = 0; j < 4; j++) {
    b.pipe([[5 + j, 12, -25], [7 + j, 7 + j, -31], [9 + j * 2, 2, -34 - j]], 0.55, j % 2 ? WRECK_RUST : WRECK_RUBBER);
  }
  addScatterDebris(b, 39, 64, 16);

  const plate = transformGeometry(new THREE.PlaneGeometry(15, 4.4), { x: 17.2, y: -5.5, z: 4, ry: Math.PI / 2 });
  plate.applyMatrix4(bodyMat);
  return { body: b.merge(), glass: glass.merge(), plate };
}

/** The flames on a burning aircraft: as many sheets as the tier's `burning` column gives, two for each. */
class FlameCluster {
  readonly group = new THREE.Group();
  private readonly fire: FireSheets;
  private maxSheets = 0;

  constructor(name: string, sheets: number) {
    this.group.name = name;
    this.group.visible = false;
    this.fire = new FireSheets(`${name}-sheets`, FLAME_MAX_SLOTS);
    this.group.add(this.fire.mesh);
    this.setSheets(sheets);
  }

  setSheets(sheets: number): void {
    this.maxSheets = Math.max(0, Math.min(FLAME_MAX_SLOTS, sheets * 2));
    if (this.maxSheets === 0) this.hide();
  }

  hide(): void {
    this.group.visible = false;
    this.fire.hide();
  }

  update(
    intensity: number,
    seconds: number,
    offsets: readonly (readonly [number, number, number, number])[],
    originX: number,
    originY: number,
    originZ: number,
    scale = 1,
  ): void {
    const shown = offsets.slice(0, this.maxSheets);
    if (intensity <= 0.01 || shown.length === 0) {
      this.hide();
      return;
    }
    this.group.visible = true;
    this.fire.begin();
    for (const [x, y, z, size] of shown) this.fire.add(originX + x * scale, originY + y * scale, originZ + z * scale, size * scale * intensity);
    this.fire.end(seconds, Math.min(1, intensity * 2));
  }

  dispose(): void {
    this.group.removeFromParent();
    this.fire.dispose();
  }
}

/** Applies grey -> black -> white tinting and fire-foot glow onto a `DenseSmoke` color attribute in place. */
function applySmokeStageColors(smoke: DenseSmoke, mix: SmokeStageMix): void {
  const attr = smoke.points.geometry.getAttribute('color');
  if (!(attr instanceof THREE.BufferAttribute) || !(attr.array instanceof Float32Array)) return;
  const arr = attr.array;
  const span = DENSE_SHADE_LIT - DENSE_SHADE_DARK;
  const greyWeight = Math.max(0, 1 - mix.black - mix.white);

  for (let i = 0; i < arr.length; i += 4) {
    const baseR = arr[i];
    const baseG = arr[i + 1];
    const baseB = arr[i + 2];
    const facing = clamp01((baseG - DENSE_SHADE_DARK) / span);
    const greyShade = GREY_SHADE_DARK + (GREY_SHADE_LIT - GREY_SHADE_DARK) * facing;
    const whiteShade = WHITE_SHADE_DARK + (WHITE_SHADE_LIT - WHITE_SHADE_DARK) * facing;

    let r = baseR * mix.black + greyShade * 0.96 * greyWeight + whiteShade * 0.98 * mix.white;
    let g = baseG * mix.black + greyShade * greyWeight + whiteShade * mix.white;
    let b = baseB * mix.black + greyShade * 1.03 * greyWeight + whiteShade * 1.03 * mix.white;

    // Preserve fiery orange glow on low puffs while burning.
    if (mix.fireLight > 0.01 && baseR > baseB * 1.35) {
      const lit = clamp01((baseR - baseB) / Math.max(0.05, DENSE_CRATER_LIT[0] - DENSE_CRATER_LIT[2])) * mix.fireLight;
      r = r * (1 - lit) + DENSE_CRATER_LIT[0] * lit;
      g = g * (1 - lit) + DENSE_CRATER_LIT[1] * lit;
      b = b * (1 - lit) + DENSE_CRATER_LIT[2] * lit;
    }

    arr[i] = r;
    arr[i + 1] = g;
    arr[i + 2] = b;
  }
  attr.needsUpdate = true;
}

/**
 * Rescue helicopter on Base Militar's helipad. Supports parked idle with a still rotor, gradual rotor spool-up and
 * spin-down, broken engine smoke, critical warning fire, burning charred hull with grey -> black -> white smoke and
 * sinking, plus full caller-driven landing and take-off poses. Heavy smoke reuses `DenseSmoke` only when
 * `QualityProfile.denseSmoke` is enabled (high tier).
 */
export class HelicopterView {
  readonly group = new THREE.Group();
  private readonly pad: Vec3;
  private readonly baseYaw: number;
  private readonly craft = new THREE.Group();
  private readonly rotor = new THREE.Group();
  private readonly tailRotor = new THREE.Group();
  private readonly bodyMesh: THREE.Mesh;
  private readonly glassMesh: THREE.Mesh;
  private readonly navMesh: THREE.Mesh;
  private readonly rotorMesh: THREE.Mesh;
  private readonly tailMesh: THREE.Mesh;
  private readonly stencilMesh: THREE.Mesh | null;
  private readonly markMesh: THREE.Mesh | null;
  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly glassMat: THREE.MeshStandardMaterial;
  private readonly navMat: THREE.MeshBasicMaterial;
  private readonly burntMat: THREE.MeshStandardMaterial;
  private readonly stencilMat: THREE.MeshStandardMaterial | null;
  private readonly markMat: THREE.MeshStandardMaterial | null;
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly flames: FlameCluster;
  private readonly smokeSource = { x: 0, y: 0, z: 0, radius: 24 };
  private readonly smokeMix: MutableSmokeStageMix = { black: 0, white: 0, fireLight: 0 };
  private smoke: DenseSmoke | null = null;
  private denseSmokeEnabled: boolean;
  private readonly blast: HelicopterBlast;
  private lastStatus: HelicopterStatus | null = null;
  private spin = 0;
  private seconds = 0;
  private burnt = false;
  private wasVisible = true;
  private disposed = false;

  constructor(pad: HelicopterPlace, profile: QualityProfile = QUALITY[DEFAULT_QUALITY]) {
    this.pad = { x: pad.x, y: pad.y, z: pad.z };
    this.baseYaw = pad.yaw ?? HELI_PARKED_YAW_RAD;
    this.denseSmokeEnabled = profile.denseSmoke;

    this.group.name = 'base-helicopter';
    this.craft.name = 'helicopter-craft';
    this.craft.position.set(pad.x, pad.y, pad.z);
    this.craft.rotation.set(0, this.baseYaw, 0, 'YXZ');
    this.group.add(this.craft);
    this.blast = new HelicopterBlast(profile.helicopterDebris);
    this.group.add(this.blast.group);

    this.bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.55 });
    this.glassMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.08 });
    this.navMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.burntMat = new THREE.MeshStandardMaterial({ color: HELI_BURNT, roughness: 1, metalness: 0.1 });

    this.bodyMesh = new THREE.Mesh(buildHelicopterBodyGeometry(), this.bodyMat);
    this.bodyMesh.name = 'heli-body';
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.craft.add(this.bodyMesh);

    this.glassMesh = new THREE.Mesh(buildHelicopterGlassGeometry(), this.glassMat);
    this.glassMesh.name = 'heli-glass';
    this.craft.add(this.glassMesh);

    this.navMesh = new THREE.Mesh(buildHelicopterNavGeometry(), this.navMat);
    this.navMesh.name = 'heli-nav-lights';
    this.craft.add(this.navMesh);

    this.rotor.name = 'heli-rotor';
    this.rotor.position.set(0, 124, 0);
    this.rotorMesh = new THREE.Mesh(buildHelicopterMainRotorGeometry(), this.bodyMat);
    this.rotorMesh.name = 'heli-rotor-blades';
    this.rotorMesh.castShadow = true;
    this.rotor.add(this.rotorMesh);
    this.craft.add(this.rotor);

    this.tailRotor.name = 'heli-tail-rotor';
    this.tailRotor.position.set(6, 100, 238);
    this.tailMesh = new THREE.Mesh(buildHelicopterTailRotorGeometry(), this.bodyMat);
    this.tailMesh.name = 'heli-tail-rotor-blades';
    this.tailRotor.add(this.tailMesh);
    this.craft.add(this.tailRotor);

    if (typeof document !== 'undefined') {
      const stencilTex = createStencilTexture('TASK MANAGER', 74, 15);
      if (stencilTex) this.ownedTextures.push(stencilTex);
      this.stencilMat = new THREE.MeshStandardMaterial({
        ...(stencilTex ? { map: stencilTex } : {}),
        transparent: true,
        depthWrite: false,
        roughness: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      this.stencilMesh = new THREE.Mesh(buildHelicopterStencilGeometry(), this.stencilMat);
      this.stencilMesh.name = 'heli-stencil';
      this.craft.add(this.stencilMesh);

      // `markTexture()` is a shared cache owned by `uniforms.ts`, so `HelicopterView` does not dispose it.
      this.markMat = new THREE.MeshStandardMaterial({
        map: markTexture(),
        color: EITRI_LIME,
        emissive: EITRI_LIME,
        emissiveIntensity: 0.2,
        transparent: true,
        depthWrite: false,
        roughness: 0.8,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      this.markMesh = new THREE.Mesh(buildHelicopterMarkGeometry(), this.markMat);
      this.markMesh.name = 'heli-mark';
      this.craft.add(this.markMesh);
    } else {
      this.stencilMat = null;
      this.stencilMesh = null;
      this.markMat = null;
      this.markMesh = null;
    }

    this.flames = new FlameCluster('heli-flames', profile.burning.sheets);
    this.group.add(this.flames.group);
  }

  /** Current main rotor angular speed in rad/s (`0` when stopped, up to `HELI_ROTOR_MAX_RAD_PER_S`). */
  get rotorSpeed(): number {
    return this.spin;
  }

  /** Normalized rotor speed share in `[0, 1]`. */
  get rotorSpeedShare(): number {
    return this.spin / HELI_ROTOR_MAX_RAD_PER_S;
  }

  /** Updates fire and dense smoke budgets when the graphics tier changes. */
  setQuality(profile: QualityProfile): void {
    this.denseSmokeEnabled = profile.denseSmoke;
    this.blast.setDebrisCount(profile.helicopterDebris);
    this.flames.setSheets(profile.burning.sheets);
    if (!this.denseSmokeEnabled) this.dropSmoke();
  }

  /** Updates helicopter pose, rotor speed, charred hull swap, fire cones and dense smoke. */
  update(pose: HelicopterPose, dt: number, eye: DenseEye = FAR_EYE): void {
    if (this.disposed) return;
    const step = Math.max(0, dt);
    this.seconds += step;
    const blasted = pose.status === 'burning' && this.lastStatus === 'critical';
    this.lastStatus = pose.status;
    this.blast.update(step);

    const visible = pose.status !== 'gone' && pose.status !== 'called';
    this.craft.visible = visible;
    if (!visible) {
      this.spin = 0;
      this.wasVisible = false;
      this.setBurnt(false);
      this.flames.hide();
      this.dropSmoke();
      return;
    }

    const stateSec = Math.max(0, pose.stateSeconds ?? 0);
    const burning = pose.status === 'burning';
    this.setBurnt(burning);

    // Entering the scene mid-landing starts at full flight RPM; parked start/stop ramps smoothly.
    const defaultTarget = pose.status === 'landing' || pose.status === 'takeoff' ? 1 : 0;
    const targetShare = burning ? 0 : clamp01(pose.rotorTarget ?? defaultTarget);
    const targetSpin = targetShare * HELI_ROTOR_MAX_RAD_PER_S;
    if (burning) {
      this.spin = 0;
    } else if (!this.wasVisible && pose.status === 'landing' && pose.rotorTarget === undefined) {
      this.spin = targetSpin;
    } else {
      this.spin = stepRotorSpeed(this.spin, targetSpin, step);
    }
    this.wasVisible = true;

    this.rotor.rotation.y += step * this.spin;
    this.rotor.rotation.z = burning ? 0.16 : 0;
    this.tailRotor.rotation.x += step * this.spin * HELI_TAIL_ROTOR_RATIO;

    const pos = pose.position ?? this.pad;
    if (blasted) this.blast.trigger(pos);
    let y = pos.y;
    let craftScale = 1;
    if (burning) {
      y -= 9;
      if (stateSec > HELI_BURN_SINK_START_S) {
        const remain = 1 - smooth((stateSec - HELI_BURN_SINK_START_S) / HELI_BURN_SINK_SPAN_S);
        y -= 60 * (1 - remain);
        craftScale = Math.max(0.01, remain);
      }
    }
    this.craft.position.set(pos.x, y, pos.z);
    this.craft.scale.setScalar(craftScale);
    this.craft.rotation.set(
      pose.pitch ?? 0,
      pose.yaw ?? this.baseYaw,
      burning ? 0.13 : (pose.roll ?? 0),
      'YXZ',
    );

    // Fire cones and grey -> black -> white dense smoke.
    let smokeShare = 0;
    let smokeY = pos.y + 92;
    let smokeRadius = 16;
    this.smokeMix.black = 0;
    this.smokeMix.white = 0;
    this.smokeMix.fireLight = 0;

    if (pose.status === 'broken') {
      this.flames.hide();
      smokeShare = 0.45;
    } else if (pose.status === 'critical') {
      const fireHeat = 0.35 + 0.45 * smooth(stateSec / HELI_CRITICAL_S);
      this.flames.update(fireHeat, this.seconds, CRITICAL_FLAME_OFFSETS, pos.x, pos.y, pos.z, 1);
      smokeShare = 0.45 + 0.35 * smooth(stateSec / HELI_CRITICAL_S);
      writeSmokeStageMix(this.smokeMix, -1, 4, 19, 26);
    } else if (burning) {
      const fireHeat = smooth(stateSec) * (1 - smooth((stateSec - HELI_BURN_FADE_START_S) / HELI_BURN_FADE_SPAN_S));
      this.flames.update(fireHeat, this.seconds, FLAME_OFFSETS, pos.x, pos.y, pos.z, 1.35);
      smokeY = pos.y + 38;
      smokeRadius = 32;
      smokeShare = stateSec < HELI_BURN_END_S
        ? 1 - smooth((stateSec - 26) / 8)
        : 0;
      writeSmokeStageMix(this.smokeMix, stateSec, 4, 19, 26);
    } else {
      this.flames.hide();
    }

    this.updateSmoke(step, smokeShare, pos.x, smokeY, pos.z, smokeRadius, this.smokeMix, eye);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    this.dropSmoke();
    this.flames.dispose();
    this.blast.dispose();
    this.bodyMesh.geometry.dispose();
    this.glassMesh.geometry.dispose();
    this.navMesh.geometry.dispose();
    this.rotorMesh.geometry.dispose();
    this.tailMesh.geometry.dispose();
    this.stencilMesh?.geometry.dispose();
    this.markMesh?.geometry.dispose();
    this.bodyMat.dispose();
    this.glassMat.dispose();
    this.navMat.dispose();
    this.burntMat.dispose();
    this.stencilMat?.dispose();
    this.markMat?.dispose();
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedTextures.length = 0;
  }

  private setBurnt(burnt: boolean): void {
    if (this.burnt === burnt) return;
    this.burnt = burnt;
    this.bodyMesh.material = burnt ? this.burntMat : this.bodyMat;
    this.glassMesh.material = burnt ? this.burntMat : this.glassMat;
    this.navMesh.material = burnt ? this.burntMat : this.navMat;
    this.rotorMesh.material = burnt ? this.burntMat : this.bodyMat;
    this.tailMesh.material = burnt ? this.burntMat : this.bodyMat;
    if (this.stencilMesh) this.stencilMesh.visible = !burnt;
    if (this.markMesh) this.markMesh.visible = !burnt;
  }

  private dropSmoke(): void {
    if (!this.smoke) return;
    this.smoke.dispose();
    this.smoke = null;
  }

  private updateSmoke(
    dt: number,
    share: number,
    x: number,
    y: number,
    z: number,
    radius: number,
    mix: SmokeStageMix,
    eye: DenseEye,
  ): void {
    if (!this.denseSmokeEnabled || share <= 0.01) {
      this.dropSmoke();
      return;
    }
    this.smokeSource.x = x;
    this.smokeSource.y = y;
    this.smokeSource.z = z;
    this.smokeSource.radius = radius;
    if (!this.smoke) {
      this.smoke = new DenseSmoke([this.smokeSource], HELI_SMOKE_BASE_SIZE, HELI_SMOKE_LOOK, 1);
      this.smoke.points.name = 'heli-smoke';
      this.group.add(this.smoke.points);
    }
    this.smoke.update(dt, share, eye);
    applySmokeStageColors(this.smoke, mix);
  }
}

interface CrashSlot {
  readonly kind: AircraftKind;
  readonly falling: THREE.Group;
  readonly fallingRotor: THREE.Group | null;
  readonly fallingTail: THREE.Group | null;
  readonly wreck: THREE.Group;
  readonly flames: FlameCluster;
  readonly smokeSource: { x: number; y: number; z: number; radius: number };
  smoke: DenseSmoke | null;
  smokeAirborne: boolean;
}

/**
 * Downed aircraft (fighter jet and transport helicopter) falling and resting as smoking, burning wrecks on the ground.
 * Driven directly by `AircraftState.crashes` from `shared/src/base/aircraft.ts`. Dense smoke columns reuse `DenseSmoke`
 * lazily only when `QualityProfile.denseSmoke` is enabled (high tier).
 */
export class CrashWrecksView {
  readonly group = new THREE.Group();
  private readonly slots: Readonly<Record<AircraftKind, CrashSlot>>;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly smokeMix: MutableSmokeStageMix = { black: 0, white: 0, fireLight: 0 };
  private denseSmokeEnabled: boolean;
  private seconds = 0;
  private disposed = false;

  constructor(profile: QualityProfile = QUALITY[DEFAULT_QUALITY]) {
    this.group.name = 'base-crash-wrecks';
    this.denseSmokeEnabled = profile.denseSmoke;

    const wreckBodyMat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.38,
      side: THREE.DoubleSide,
    }));
    const wreckGlassMat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.25,
      metalness: 0.62,
    }));
    const fallingBodyMat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.5,
      metalness: 0.45,
    }));

    this.slots = {
      jet: this.buildSlot('jet', profile.burning.sheets, wreckBodyMat, wreckGlassMat, fallingBodyMat),
      heli: this.buildSlot('heli', profile.burning.sheets, wreckBodyMat, wreckGlassMat, fallingBodyMat),
    };
  }

  /** Switches flame and dense smoke budgets when the graphics tier changes. */
  setQuality(profile: QualityProfile): void {
    this.denseSmokeEnabled = profile.denseSmoke;
    for (const kind of AIRCRAFT_KINDS) {
      const slot = this.slots[kind];
      slot.flames.setSheets(profile.burning.sheets);
      if (!this.denseSmokeEnabled) this.dropSlotSmoke(slot);
    }
  }

  /** Syncs both jet and helicopter crash slots against authoritative `CrashState` entries. */
  update(crashes: Readonly<Record<AircraftKind, CrashState | null>>, dt: number, eye: DenseEye = FAR_EYE): void {
    if (this.disposed) return;
    const step = Math.max(0, dt);
    this.seconds += step;

    for (const kind of AIRCRAFT_KINDS) {
      const slot = this.slots[kind];
      const crash = crashes[kind];
      if (!crash) {
        slot.falling.visible = false;
        slot.wreck.visible = false;
        slot.flames.hide();
        this.dropSlotSmoke(slot);
        continue;
      }

      if (crash.phase === 'falling') {
        slot.wreck.visible = false;
        slot.falling.visible = true;
        const u = clamp01(crash.elapsedTicks / Math.max(1, crash.fallDurationTicks));
        const px = crash.startX + (crash.x - crash.startX) * u;
        const py = crash.startY * (1 - u);
        const pz = crash.startZ + (crash.z - crash.startZ) * u;
        const heading = Math.atan2(-(crash.x - crash.startX), -(crash.z - crash.startZ));
        slot.falling.position.set(px, py, pz);
        slot.falling.rotation.set(-0.78 * smooth(u), heading, (kind === 'jet' ? 1 : -1) * TAU * u, 'YXZ');
        if (slot.fallingRotor) slot.fallingRotor.rotation.y += step * (24 - 18 * u);
        if (slot.fallingTail) slot.fallingTail.rotation.x += step * (29 - 21 * u);
        slot.flames.update(0.65, this.seconds, CRITICAL_FLAME_OFFSETS, px, py - 75, pz, 0.85);
        this.smokeMix.black = 1;
        this.smokeMix.white = 0;
        this.smokeMix.fireLight = 0.7;
        this.updateSlotSmoke(slot, step, 0.72, px, py + 8, pz, 18, true, this.smokeMix, eye);
        continue;
      }

      slot.falling.visible = false;
      slot.wreck.visible = true;
      const sink = smooth(wreckSinkProgress(crash));
      slot.wreck.position.set(crash.x, sink === 0 ? 0 : -WRECK_SINK_DEPTH_UNITS * sink, crash.z);
      slot.wreck.rotation.y = crash.yaw + Math.PI;

      const elapsedS = crash.elapsedTicks / TICK_RATE;
      if (crash.phase === 'burning') {
        const fireHeat = 1 - smooth((elapsedS - (AIRCRAFT_FIRE_SECONDS - 5)) / 5);
        slot.flames.update(fireHeat, this.seconds, FLAME_OFFSETS, crash.x, 0, crash.z, 1.2);
        writeSmokeStageMix(this.smokeMix, elapsedS, 4, 22, AIRCRAFT_FIRE_SECONDS);
        this.updateSlotSmoke(slot, step, 0.95, crash.x, 30, crash.z, 34, false, this.smokeMix, eye);
      } else if (crash.phase === 'smoking') {
        slot.flames.hide();
        const smokeFade = 1 - smooth((elapsedS - (AIRCRAFT_SMOKE_END_SECONDS - 3)) / 3);
        this.smokeMix.black = 0;
        this.smokeMix.white = 1;
        this.smokeMix.fireLight = 0;
        this.updateSlotSmoke(slot, step, 0.7 * smokeFade, crash.x, 30, crash.z, 34, false, this.smokeMix, eye);
      } else {
        slot.flames.hide();
        this.dropSlotSmoke(slot);
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    for (const kind of AIRCRAFT_KINDS) {
      const slot = this.slots[kind];
      this.dropSlotSmoke(slot);
      slot.flames.dispose();
    }
    for (const geo of this.ownedGeometries) geo.dispose();
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedTextures.length = 0;
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.ownedGeometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.ownedMaterials.push(mat);
    return mat;
  }

  private dropSlotSmoke(slot: CrashSlot): void {
    if (!slot.smoke) return;
    slot.smoke.dispose();
    slot.smoke = null;
  }

  private updateSlotSmoke(
    slot: CrashSlot,
    dt: number,
    share: number,
    x: number,
    y: number,
    z: number,
    radius: number,
    airborne: boolean,
    mix: SmokeStageMix,
    eye: DenseEye,
  ): void {
    if (!this.denseSmokeEnabled || share <= 0.01) {
      this.dropSlotSmoke(slot);
      return;
    }
    slot.smokeSource.x = x;
    slot.smokeSource.y = y;
    slot.smokeSource.z = z;
    slot.smokeSource.radius = radius;
    if (slot.smoke && slot.smokeAirborne !== airborne) this.dropSlotSmoke(slot);
    if (!slot.smoke) {
      slot.smokeAirborne = airborne;
      slot.smoke = new DenseSmoke(
        [slot.smokeSource],
        airborne ? 54 : WRECK_SMOKE_BASE_SIZE,
        airborne ? FALLING_SMOKE_LOOK : WRECK_SMOKE_LOOK,
        1,
      );
      slot.smoke.points.name = `${slot.kind}-wreck-smoke`;
      this.group.add(slot.smoke.points);
    }
    slot.smoke.update(dt, share, eye);
    applySmokeStageColors(slot.smoke, mix);
  }

  private buildSlot(
    kind: AircraftKind,
    sheets: number,
    wreckBodyMat: THREE.MeshStandardMaterial,
    wreckGlassMat: THREE.MeshStandardMaterial,
    fallingBodyMat: THREE.MeshStandardMaterial,
  ): CrashSlot {
    const falling = new THREE.Group();
    falling.name = `falling-${kind}`;
    falling.visible = false;

    let fallingRotor: THREE.Group | null = null;
    let fallingTail: THREE.Group | null = null;
    if (kind === 'jet') {
      const mesh = new THREE.Mesh(this.trackGeo(buildFallingJetGeometry()), fallingBodyMat);
      mesh.name = 'falling-jet-body';
      falling.scale.setScalar(1.3);
      falling.add(mesh);
    } else {
      const hull = new THREE.Mesh(this.trackGeo(buildHelicopterBodyGeometry()), fallingBodyMat);
      hull.name = 'falling-heli-body';
      falling.add(hull);
      fallingRotor = new THREE.Group();
      fallingRotor.name = 'falling-heli-rotor';
      fallingRotor.position.set(0, 124, 0);
      fallingRotor.add(new THREE.Mesh(this.trackGeo(buildHelicopterMainRotorGeometry()), fallingBodyMat));
      falling.add(fallingRotor);
      fallingTail = new THREE.Group();
      fallingTail.name = 'falling-heli-tail';
      fallingTail.position.set(6, 100, 238);
      fallingTail.add(new THREE.Mesh(this.trackGeo(buildHelicopterTailRotorGeometry()), fallingBodyMat));
      falling.add(fallingTail);
    }
    this.group.add(falling);

    const wreck = new THREE.Group();
    wreck.name = `${kind}-wreck`;
    wreck.visible = false;
    const geos = kind === 'jet' ? buildJetWreckGeometries() : buildHeliWreckGeometries();
    const bodyMesh = new THREE.Mesh(this.trackGeo(geos.body), wreckBodyMat);
    bodyMesh.name = `${kind}-wreck-body`;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    wreck.add(bodyMesh);

    const glassMesh = new THREE.Mesh(this.trackGeo(geos.glass), wreckGlassMat);
    glassMesh.name = `${kind}-wreck-glass`;
    wreck.add(glassMesh);

    if (typeof document !== 'undefined') {
      const tex = kind === 'jet'
        ? createPlateTexture('#747b77', '#353c3a', '072', 'ALA  04')
        : createPlateTexture('#424a35', '#c5c4a3', 'FAB 08', 'TRANSPORTE');
      if (tex) this.ownedTextures.push(tex);
      const plateMat = this.trackMat(new THREE.MeshStandardMaterial({
        ...(tex ? { map: tex } : {}),
        roughness: 0.86,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }));
      const plateMesh = new THREE.Mesh(this.trackGeo(geos.plate), plateMat);
      plateMesh.name = `${kind}-wreck-plate`;
      wreck.add(plateMesh);
    } else {
      geos.plate.dispose();
    }
    this.group.add(wreck);

    const flames = new FlameCluster(`${kind}-wreck-flames`, sheets);
    this.group.add(flames.group);

    return {
      kind,
      falling,
      fallingRotor,
      fallingTail,
      wreck,
      flames,
      smokeSource: { x: 0, y: 0, z: 0, radius: 34 },
      smoke: null,
      smokeAirborne: false,
    };
  }
}

/** One aircraft of the flyovers as the escape view holds it: its progress along the path, its height and heading. */
export interface FlyoverRow {
  readonly u: number;
  readonly height: number;
  readonly yaw: number;
}

/** The rotor's turn while an aircraft flies past: full flight speed, as the transport helicopter flies. */
const FLYOVER_ROTOR_RAD_PER_S = HELI_ROTOR_MAX_RAD_PER_S;

/**
 * The flyovers: the fighter jet and the transport helicopter on their path over the base, drawn with the models of their
 * falls (`buildFallingJetGeometry`, the helicopter's body and rotors). Between passes an aircraft is hidden. The nose
 * points along the path, the same heading the falls use.
 */
export class FlyoverView {
  readonly group = new THREE.Group();
  private readonly jet: THREE.Group;
  private readonly heli: THREE.Group;
  private readonly heliRotor: THREE.Group;
  private readonly heliTail: THREE.Group;
  private readonly mat: THREE.MeshStandardMaterial;
  private readonly geos: THREE.BufferGeometry[] = [];
  private spin = 0;
  private disposed = false;

  constructor() {
    this.group.name = 'base-flyovers';
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 });

    this.jet = this.part('flyover-jet', buildFallingJetGeometry());
    this.heli = new THREE.Group();
    this.heli.name = 'flyover-heli';
    this.heli.visible = false;
    this.heli.add(this.mesh(buildHelicopterBodyGeometry()));
    this.heliRotor = new THREE.Group();
    this.heliRotor.position.set(0, 124, 0);
    this.heliRotor.add(this.mesh(buildHelicopterMainRotorGeometry()));
    this.heli.add(this.heliRotor);
    this.heliTail = new THREE.Group();
    this.heliTail.position.set(6, 100, 238);
    this.heliTail.add(this.mesh(buildHelicopterTailRotorGeometry()));
    this.heli.add(this.heliTail);
    this.group.add(this.heli);
  }

  /** Places each aircraft that is flying (a row) and hides the others; the rotor turns while the helicopter is up. */
  update(rows: Readonly<Record<AircraftKind, FlyoverRow | null>>, dt: number): void {
    if (this.disposed) return;
    this.spin += Math.max(0, dt) * FLYOVER_ROTOR_RAD_PER_S;
    this.place(this.jet, rows.jet, 1.3);
    this.place(this.heli, rows.heli, 1);
    this.heliRotor.rotation.y = this.spin;
    this.heliTail.rotation.x = this.spin * HELI_TAIL_ROTOR_RATIO;
  }

  private place(craft: THREE.Object3D, row: FlyoverRow | null, scale: number): void {
    craft.visible = row !== null;
    if (!row) return;
    craft.position.set(Math.cos(row.yaw) * row.u, row.height, Math.sin(row.yaw) * row.u);
    craft.rotation.set(0, Math.atan2(-Math.cos(row.yaw), -Math.sin(row.yaw)), 0, 'YXZ');
    craft.scale.setScalar(scale);
  }

  private part(name: string, geo: THREE.BufferGeometry): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    group.visible = false;
    group.add(this.mesh(geo));
    this.group.add(group);
    return group;
  }

  private mesh(geo: THREE.BufferGeometry): THREE.Mesh {
    this.geos.push(geo);
    return new THREE.Mesh(geo, this.mat);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    for (const geo of this.geos) geo.dispose();
    this.mat.dispose();
  }
}
