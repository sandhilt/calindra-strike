import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TICK_RATE } from '../../../../shared/src/constants.ts';
import type { Vec3 } from '../../../../shared/src/math.ts';
import {
  CODE_RED_COOLDOWN_TICKS,
  type CodeRedPostDef,
  type CodeRedState,
} from '@calindra-strike/shared';
import {
  PART_KINDS,
  type Can,
  type PartKind,
  type SupplyState,
} from '@calindra-strike/shared';
import {
  SATELLITE_SCREEN_RANGE_UNITS,
  satelliteSignal,
  type SatelliteState,
} from '@calindra-strike/shared';

/** Oriented world placement for a ground prop. */
export interface EscapePropPlace extends Vec3 {
  readonly yaw?: number;
}

/** Code Red alarm post placement with optional facing override (defaults to facing origin). */
export interface CodeRedPostPlacement extends CodeRedPostDef {
  readonly yaw?: number;
}

/** Static world places of Base Militar's escape props. Every list is optional so subsets can be rendered in isolation. */
export interface EscapePropsPlaces {
  readonly satellite?: EscapePropPlace;
  readonly codeRedPosts?: readonly CodeRedPostPlacement[];
  readonly fuelTanks?: readonly EscapePropPlace[];
}

/** Plain per-frame state driving the dish, Code Red buttons, floor spare parts and dropped fuel cans. */
export interface EscapePropsState {
  readonly satellite?: SatelliteState;
  readonly codeRed?: CodeRedState;
  /** True after the first zombie rises, unlocking the pulsing ready state on Code Red buttons. */
  readonly firstZombieRisen?: boolean;
  /** Spare parts and fuel cans; floor holders are shown at their world position, carried ones are hidden. */
  readonly supplies?: Pick<SupplyState, 'parts' | 'cans'>;
  /** Optional camera/eye position for the satellite screen proximity gate (`SATELLITE_SCREEN_RANGE_UNITS`). */
  readonly eye?: Vec3;
}

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;

const SAT_BASE_TILT_RAD = -40 * RAD;
const SAT_SWEEP_SPAN_RAD = 0.6;
const SAT_DOWN_DROOP_RAD = 0.65;
const SAT_LED_OK = 0x58ff8a;
const SAT_LED_ALIGN = 0xffb52e;
const SAT_LED_DOWN_ON = 0xff3426;
const SAT_LED_DOWN_OFF = 0x350604;
const SAT_SCREEN_OK = 0x164a32;
const SAT_SCREEN_ALIGN = 0x4d3a10;
const SAT_SCREEN_DOWN = 0x4a1612;

const CODE_RED_YELLOW = 0xd9b12c;
const CODE_RED_DARK = 0x22282a;
const CODE_RED_SIGN_BG = 0xa3140c;
const CODE_RED_KNOB_DIM = 0x4a0c08;
const CODE_RED_KNOB_READY_LO = 0x9c160e;
const CODE_RED_KNOB_READY_HI = 0xff2c1c;
const CODE_RED_KNOB_ALARM_HI = 0xff462e;
const CODE_RED_KNOB_UP_Y = 6.5;
const CODE_RED_KNOB_PRESSED_Y = 5.2;
const CODE_RED_PRESS_DEPRESS_TICKS = Math.round(0.4 * TICK_RATE);

const AIR_OLIVE = 0x596043;
const AIR_DARK_OLIVE = 0x353c30;
const AIR_PALE = 0x969781;
const AIR_STEEL = 0x696e68;
const AIR_RUST = 0x76513b;
const AIR_BLACK = 0x121615;
const AIR_RUBBER = 0x252827;

const PART_OLIVE = 0x4d5646;
const PART_OLIVE_DARK = 0x363d31;
const PART_CASE = 0x2e3b29;
const PART_CASE_HI = 0x3b4b34;
const PART_WOOD = 0x6e5235;
const PART_WOOD_DARK = 0x4c3722;
const PART_STEEL = 0x8e969c;
const PART_STEEL_DARK = 0x3e4348;
const PART_TOOLBOX = 0x5c646b;
const PART_BRASS = 0xbd9546;
const PART_COPPER = 0x9e5e34;
const PART_CERAMIC = 0xdcd9cf;
const PART_ORANGE_FOAM = 0xc95e1a;
const PART_YELLOW = 0xd9a81e;
const PART_RED = 0xa82822;
const PART_BLACK = 0x1b1d20;
const PART_PAPER = 0xcec4aa;
const PART_RUST = 0x64422a;
const PART_SCUFF = 0xa2a7a0;

const INITIAL_CAN_POOL = 4;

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

interface SatelliteRig {
  readonly root: THREE.Group;
  readonly place: EscapePropPlace;
  readonly head: THREE.Group;
  readonly ledMat: THREE.MeshBasicMaterial;
  readonly screenMat: THREE.MeshBasicMaterial;
  readonly screenContext: CanvasRenderingContext2D | null;
  readonly screenTexture: THREE.CanvasTexture | null;
  lastLedHex: number;
  lastScreenMode: number;
  lastScreenBarWidth: number;
}

interface CodeRedPostRig {
  readonly def: CodeRedPostPlacement;
  readonly root: THREE.Group;
  readonly knob: THREE.Mesh;
  readonly knobMat: THREE.MeshBasicMaterial;
  lastKnobHex: number;
  lastKnobY: number;
}

function rngFor(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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

  oval(sx: number, sy: number, sz: number, color: number, t: PartTransform, segs = 14): this {
    return this.add(new THREE.SphereGeometry(1, segs, 10), color, { ...t, sx, sy, sz });
  }

  rod(a: readonly [number, number, number], b: readonly [number, number, number], radius: number, color: number, sides = 12): this {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const delta = vb.clone().sub(va);
    const len = delta.length();
    if (len < 1e-5) return this;
    const mid = va.lerp(vb, 0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return this.addMatrix(
      new THREE.CylinderGeometry(radius, radius, len, sides),
      color,
      new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)),
    );
  }

  strut(p1: THREE.Vector3, p2: THREE.Vector3, w: number, d: number, color: number): this {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 1e-5) return this;
    const mid = p1.clone().addScaledVector(dir, 0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return this.addMatrix(
      new THREE.BoxGeometry(w, len, d),
      color,
      new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)),
    );
  }

  pipe(points: readonly (readonly [number, number, number])[], radius: number, color: number, closed = false, segs?: number): this {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), closed);
    return this.add(new THREE.TubeGeometry(curve, segs ?? points.length * 4, radius, 7, closed), color);
  }

  skin(stations: readonly (readonly [z: number, y: number, rx: number, ry: number])[], color: number, n = 32): this {
    const points: number[] = [];
    const idx: number[] = [];
    stations.forEach(([z, y, rx, ry], row) => {
      for (let j = 0; j < n; j++) {
        const a = (TAU * j) / n;
        points.push(rx * Math.cos(a), y + ry * Math.sin(a), z);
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
    return this.add(geo, color);
  }

  merge(groundMinY = false): THREE.BufferGeometry {
    const merged = mergeGeometries(this.pieces, false);
    for (const piece of this.pieces) piece.dispose();
    this.pieces.length = 0;
    if (!merged) throw new Error('Failed to merge escape prop geometry');
    if (groundMinY) {
      merged.computeBoundingBox();
      if (merged.boundingBox && Number.isFinite(merged.boundingBox.min.y)) {
        merged.translate(0, -merged.boundingBox.min.y, 0);
      }
    }
    merged.computeBoundingSphere();
    return merged;
  }
}

function mergeUvs(pieces: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = pieces.map((piece) => normalizeGeometry(piece, true));
  const merged = mergeGeometries(normalized, false);
  for (const piece of normalized) piece.dispose();
  if (!merged) throw new Error('Failed to merge UV escape prop geometry');
  merged.computeBoundingSphere();
  return merged;
}

function createCanvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createPlateTexture(bg: string, fg: string, title: string, sub: string): THREE.CanvasTexture | null {
  return createCanvasTexture(512, 128, (c) => {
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
  });
}

function createHazardDiamondTexture(): THREE.CanvasTexture | null {
  return createCanvasTexture(128, 128, (c) => {
    c.translate(64, 64);
    c.rotate(Math.PI / 4);
    c.fillStyle = '#ac3f31';
    c.fillRect(-43, -43, 86, 86);
    c.strokeStyle = '#eee4c8';
    c.lineWidth = 3;
    c.strokeRect(-40, -40, 80, 80);
    c.rotate(-Math.PI / 4);
    c.fillStyle = '#fff0d5';
    c.beginPath();
    c.moveTo(-14, 1);
    c.bezierCurveTo(-24, -13, -7, -15, -8, -29);
    c.bezierCurveTo(2, -23, -2, -15, 4, -14);
    c.lineTo(10, -29);
    c.bezierCurveTo(24, -7, 18, 3, 8, 6);
    c.lineTo(-9, 6);
    c.fill();
    c.textAlign = 'center';
    c.font = 'bold 37px sans-serif';
    c.fillText('3', 0, 42);
  });
}

function createGaugeTexture(): THREE.CanvasTexture | null {
  return createCanvasTexture(96, 96, (c) => {
    c.translate(48, 48);
    c.fillStyle = '#e1dcc3';
    c.beginPath();
    c.arc(0, 0, 46, 0, TAU);
    c.fill();
    for (let j = 0; j <= 12; j++) {
      c.save();
      c.rotate((-125 + (j * 250) / 12) * RAD);
      c.fillStyle = '#353a32';
      c.fillRect(-1.5, -40, 3, j % 3 ? 6 : 11);
      c.restore();
    }
    c.rotate(0.68);
    c.fillStyle = '#973929';
    c.fillRect(-2, -33, 4, 39);
  });
}

function createCodeRedSignTexture(): THREE.CanvasTexture | null {
  return createCanvasTexture(512, 102, (g) => {
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 72px "Saira Condensed", Arial Narrow, Arial, sans-serif';
    g.fillText('KERNEL PANIC', 256, 51, 496);
  });
}

// =========================================================================
// 1. Satellite dish (`air/models.txt` `satDish`)
// =========================================================================

function buildSatelliteBaseGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  for (let j = 0; j < 3; j++) {
    const a = (TAU * j) / 3;
    const x = Math.sin(a) * 30;
    const z = Math.cos(a) * 30;
    b.box(12, 2, 9, AIR_DARK_OLIVE, { x, y: 1, z, ry: a });
    b.rod([x, 1.7, z], [x * 0.87, 12, z * 0.87], 1.6, AIR_STEEL, 10);
    b.rod([x * 0.87, 12, z * 0.87], [0, 48, 0], 3, AIR_OLIVE, 10);
    b.rod([x * 0.68, 19, z * 0.68], [0, 15, 0], 1.3, AIR_DARK_OLIVE, 8);
  }
  b.rod([0, 14, 0], [0, 58, 0], 4.2, AIR_DARK_OLIVE, 12);
  b.rod([0, 46, 0], [0, 65, 0], 6, AIR_OLIVE, 14);
  b.rod([0, 63, 0], [0, 69, 0], 7, AIR_STEEL, 14);
  for (const x of [-6, 6] as const) {
    b.rod([x, 66, 0], [x, 73, 0], 2.4, AIR_DARK_OLIVE, 10);
  }

  // Field communications box with offset bumper ribs (bottom at y = 0.3 avoids sharing y = 0 with dark case).
  b.box(22, 14, 14, AIR_DARK_OLIVE, { x: 26, y: 7, z: 17 });
  for (const x of [18, 34] as const) {
    b.box(1.6, 14.1, 14.6, AIR_OLIVE, { x, y: 7.35, z: 17 });
    b.box(2, 3, 0.8, AIR_STEEL, { x, y: 10, z: 24.7 });
  }
  for (let j = 0; j < 5; j++) {
    b.box(0.4, 0.55, 8, AIR_BLACK, { x: 37.1, y: 5 + j * 1.3, z: 17 });
  }
  b.pipe([[0, 69, -3], [-5, 54, -5], [-5, 22, -6], [-11, 1.8, -1], [-5, 1.8, 10], [9, 1.8, 16], [14.8, 5, 17]], 0.8, AIR_RUBBER);
  return b.merge();
}

function buildSatelliteReflectorGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  const rings: [number, number, number, number][] = [];
  for (let j = 0; j <= 12; j++) {
    const r = (40 * j) / 12;
    rings.push([4 + (r * r) / 108, 0, Math.max(0.035, r), Math.max(0.035, r)]);
  }
  b.skin(rings, AIR_PALE, 48);

  const ring = (r: number, z: number, radius: number, color: number): void => {
    const pts = Array.from({ length: 32 }, (_, j): readonly [number, number, number] => [
      r * Math.cos((j * TAU) / 32),
      r * Math.sin((j * TAU) / 32),
      z,
    ]);
    b.pipe(pts, radius, color, true, 48);
  };
  ring(40, 18.82, 0.74, AIR_STEEL);
  ring(26, 9.4, 0.58, AIR_DARK_OLIVE);

  for (let j = 0; j < 12; j++) {
    const a = (j * TAU) / 12;
    const pt = (r: number, z: number): readonly [number, number, number] => [r * Math.cos(a), r * Math.sin(a), z];
    b.pipe([pt(3, 0.6), pt(16, 4.4), pt(29, 10.5), pt(40, 18.5)], 0.8, AIR_STEEL);
    if (j % 4 === 0) b.rod(pt(37, 17.4), [0, 0, 35], 0.67, AIR_DARK_OLIVE, 8);
  }
  b.rod([0, 0, -2], [0, 0, 4], 5, AIR_DARK_OLIVE, 14);
  b.skin([[29, 0, 3.5, 3.5], [34, 0, 1.3, 1.3], [38, 0, 1.3, 1.3]], AIR_STEEL, 16);
  b.rod([0, 0, 29.2], [0, 0, 29.5], 3, AIR_BLACK, 12);
  return b.merge();
}

// =========================================================================
// 2. Code Red post (`v21-red.js`)
// =========================================================================

function buildCodeRedPostBodyGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.box(24, 3, 24, CODE_RED_DARK, { x: 0, y: 1.5, z: 0 });
  b.box(12, 40, 10, CODE_RED_YELLOW, { x: 0, y: 22, z: 0 });
  for (let i = 0; i < 4; i++) {
    b.box(12.4, 4, 10.4, CODE_RED_DARK, { x: 0, y: 9 + i * 9, z: 0 });
  }
  // Backing plate sits cleanly proud of the bands (z = 5.3..6.3 vs band z = 5.2).
  b.box(32, 8, 1, CODE_RED_SIGN_BG, { x: 0, y: 36, z: 5.8 });

  const headMat = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 44, 2),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  b.addMatrix(new THREE.BoxGeometry(26, 6, 22), CODE_RED_YELLOW, headMat);
  const collar = new THREE.CylinderGeometry(9, 9, 2.4, 20);
  collar.translate(0, 3.8, 0);
  b.addMatrix(collar, CODE_RED_DARK, headMat);

  return b.merge();
}

// =========================================================================
// 3. Fuel tank trailer (`air/models.txt` `fuelTank`)
// =========================================================================

function addTrailerWheel(b: ColoredBuilder, x: number, y: number, z: number, r: number): void {
  const sign = Math.sign(x);
  b.rod([x - 3, y, z], [x + 3, y, z], r, AIR_RUBBER, 24);
  const face = x + sign * 3.1;
  b.rod([x, y, z], [face, y, z], r * 0.63, AIR_DARK_OLIVE, 18);
  b.rod([face - sign * 0.2, y, z], [face + sign, y, z], r * 0.23, AIR_STEEL, 12);
  for (let j = 0; j < 6; j++) {
    const a = (TAU * j) / 6;
    b.oval(0.22, 0.85, 0.85, AIR_BLACK, { x: face + sign * 0.1, y: y + r * 0.42 * Math.sin(a), z: z + r * 0.42 * Math.cos(a) }, 8);
  }
}

function buildFuelTankBodyGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.box(38, 4, 75, AIR_DARK_OLIVE, { x: 0, y: 14, z: -6 });
  b.rod([-25, 10, -10], [25, 10, -10], 2.4, AIR_BLACK, 10);
  for (const s of [-1, 1] as const) {
    addTrailerWheel(b, s * 24, 10, -10, 10);
    b.box(8, 1.8, 25, AIR_OLIVE, { x: s * 24, y: 21, z: -10 });
    b.rod([s * 17, 14, 25], [0, 12, 58], 1.9, AIR_DARK_OLIVE, 10);
  }
  b.rod([0, 12, 55], [0, 12, 61], 2.3, AIR_STEEL, 10);
  b.rod([0, 1.2, 46], [0, 14, 46], 1.2, AIR_STEEL, 8);
  b.box(6, 1.4, 6, AIR_DARK_OLIVE, { x: 0, y: 0.7, z: 46 });

  // Elliptical fuel drum and five reinforcement ribs.
  b.skin([
    [-47, 35, 0.2, 0.2], [-46, 35, 12, 10], [-42, 35, 20, 17],
    [-36, 35, 23, 19], [21, 35, 23, 19], [27, 35, 20, 17],
    [31, 35, 11, 9], [32, 35, 0.2, 0.2],
  ], AIR_OLIVE, 36);
  for (const z of [-34, -27, -17, 9, 19] as const) {
    b.skin([
      [z - 1.1, 35, 23, 19], [z - 0.6, 35, 23.6, 19.6],
      [z + 0.6, 35, 23.6, 19.6], [z + 1.1, 35, 23, 19],
    ], z === -27 || z === 9 ? AIR_DARK_OLIVE : AIR_OLIVE, 36);
  }
  b.rod([0, 53, -8], [0, 56, -8], 6.5, AIR_DARK_OLIVE, 16);
  b.rod([-3, 57, -8], [3, 57, -8], 0.8, AIR_STEEL, 8);

  // Side placard backings, rear pump cabinet, gauge bezel, hose reel and nozzle.
  for (const s of [-1, 1] as const) {
    b.box(0.8, 8.5, 25, AIR_DARK_OLIVE, { x: s * 23.5, y: 35, z: -4 });
  }
  b.box(31, 27, 12, AIR_OLIVE, { x: 0, y: 30, z: 34 });
  b.rod([-8, 36, 39.8], [-8, 36, 41.3], 4.1, AIR_BLACK, 20);
  // Reel flanges separated from coiled rubber loops along X so no end caps share a plane.
  for (const x of [-20.2, -13.8] as const) {
    b.rod([x - 0.4, 25, 35], [x + 0.4, 25, 35], 7.3, AIR_STEEL, 16);
  }
  for (let j = 0; j < 4; j++) {
    b.rod([-19.5 + j * 1.25, 25, 35], [-18.5 + j * 1.25, 25, 35], 6.4, AIR_RUBBER, 16);
  }
  b.pipe([[-19, 25, 41], [-21, 18, 42], [-19, 9, 37], [-14, 10, 41], [-10, 23, 42]], 1.2, AIR_RUBBER);
  b.rod([-10, 23, 42], [-7, 27, 42], 1.5, AIR_BLACK, 10);
  b.pipe([[-7, 27, 42], [-5, 29, 42], [-2, 29, 40]], 0.8, AIR_STEEL);

  return b.merge();
}

function buildFuelTankLabelsGeometry(): THREE.BufferGeometry {
  const right = transformGeometry(new THREE.PlaneGeometry(24, 7.8), { x: 24.08, y: 35, z: -4, ry: Math.PI / 2 });
  const left = transformGeometry(new THREE.PlaneGeometry(24, 7.8), { x: -24.08, y: 35, z: -4, ry: -Math.PI / 2 });
  return mergeUvs([right, left]);
}

// =========================================================================
// 4. Fuel jerry can (`air/models.txt` `jerryCan`)
// =========================================================================

export function buildJerryCanBodyGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  const outline = new THREE.Shape();
  outline.moveTo(-5.6, 0.55);
  outline.lineTo(5.5, 0.55);
  outline.quadraticCurveTo(6.05, 0.55, 6.05, 1.6);
  outline.lineTo(6.05, 13.3);
  outline.quadraticCurveTo(6, 14.5, 4.4, 14.8);
  outline.lineTo(-3, 16);
  outline.lineTo(-5.9, 14.3);
  outline.lineTo(-5.9, 1.4);
  outline.closePath();

  const shell = new THREE.ExtrudeGeometry(outline, {
    depth: 5.4,
    bevelEnabled: true,
    bevelThickness: 0.5,
    bevelSize: 0.45,
    bevelSegments: 2,
    steps: 1,
  });
  b.add(shell, AIR_OLIVE, { x: 0, y: 0, z: -2.7 });

  for (const z of [-2, 0, 2] as const) {
    b.pipe([[-2, 15.6, z], [-1.7, 17.8, z], [-0.7, 18.4, z], [4, 18.1, z], [5.15, 17.4, z], [5.3, 14.6, z]], 0.57, AIR_DARK_OLIVE);
  }
  for (const s of [-1, 1] as const) {
    const z = s * 3.13;
    for (const x of [-1, 1] as const) {
      b.pipe([[x * 4.8, 12.9, z], [x * 3.7, 11.8, z], [x * 1.1, 9.2, z], [x * 0.92, 7.3, z], [x * 4.7, 3.1, z]], 0.24, AIR_DARK_OLIVE);
    }
    for (let j = 0; j < 13; j++) {
      const x = -4.9 + ((j * 3.71) % 9.6);
      const y = 2.2 + ((j * 2.97) % 10.4);
      b.rod([x, y, s * 3.24], [x + 0.3 + (j % 3) * 0.21, y + 0.21, s * 3.24], 0.04, j % 3 ? AIR_PALE : AIR_RUST, 5);
    }
  }
  b.box(12, 0.86, 6.1, AIR_DARK_OLIVE, { x: 0, y: 0.43, z: 0 });
  b.rod([-4.4, 15.2, 0], [-4.8, 16.15, 0], 1.84, AIR_STEEL, 12);
  b.rod([-4.8, 16.12, 0], [-5.04, 16.68, 0], 2.02, AIR_DARK_OLIVE, 12);
  b.rod([-5.7, 16.9, -1], [-4.4, 17.2, 1], 0.25, AIR_STEEL, 6);

  return b.merge(true);
}

// =========================================================================
// 5. Spare parts (`parts-agy.txt`: blade, battery, hose, igniter)
// =========================================================================

function buildBladePartGeometry(): THREE.BufferGeometry {
  const r = rngFor(101);
  const b = new ColoredBuilder();

  const makeTrestle = (tx: number): void => {
    const ry = (r() - 0.5) * 0.05;
    const base = new THREE.Matrix4().compose(
      new THREE.Vector3(tx, 0, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    const addLocal = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rz = 0): void => {
      if (rz) geo.rotateZ(rz);
      geo.translate(x, y, z);
      b.addMatrix(geo, color, base);
    };
    addLocal(new THREE.BoxGeometry(3.4, 3.2, 24.0), PART_WOOD, 0, 28.6, 0);
    const legAng = 0.22;
    for (const z of [-9.2, 9.2] as const) {
      const wCol = r() > 0.35 ? PART_WOOD : PART_WOOD_DARK;
      addLocal(new THREE.BoxGeometry(1.9, 28.5, 2.0), wCol, -4.55, 13.85, z, -legAng);
      addLocal(new THREE.BoxGeometry(1.9, 28.5, 2.0), PART_WOOD, 4.55, 13.85, z, legAng);
      addLocal(new THREE.BoxGeometry(11.6, 2.0, 1.3), PART_WOOD_DARK, 0, 8.8, z + (z > 0 ? 1.05 : -1.05));
    }
  };
  makeTrestle(-33.5);
  makeTrestle(33.5);

  const airfoilShape = new THREE.Shape();
  airfoilShape.moveTo(-7.0, 0.0);
  airfoilShape.bezierCurveTo(-7.0, 1.75, -4.2, 1.85, -1.6, 1.62);
  airfoilShape.bezierCurveTo(1.8, 1.25, 5.2, 0.55, 7.0, 0.14);
  airfoilShape.lineTo(7.0, -0.14);
  airfoilShape.bezierCurveTo(5.2, -0.46, 1.8, -1.02, -1.6, -1.45);
  airfoilShape.bezierCurveTo(-4.2, -1.65, -7.0, -1.45, -7.0, 0.0);

  const foil = (len: number): THREE.ExtrudeGeometry =>
    new THREE.ExtrudeGeometry(airfoilShape, { depth: len, bevelEnabled: false, curveSegments: 12 });
  b.add(foil(99.6), PART_OLIVE, { x: -48.0, y: 31.85, z: 0, ry: Math.PI / 2 });
  b.add(foil(1.8), PART_BLACK, { x: 51.6, y: 31.85, z: 0, ry: Math.PI / 2 });
  b.add(foil(11.6), PART_YELLOW, { x: 53.4, y: 31.85, z: 0, ry: Math.PI / 2 });
  b.cylinder(1.12, 1.12, 111.5, 10, PART_STEEL, { x: 7.8, y: 31.85, z: 6.08, rz: Math.PI / 2 });

  // Root tang with two real extruded bolt holes.
  const tangShape = new THREE.Shape();
  tangShape.moveTo(-65.0, -3.2);
  tangShape.quadraticCurveTo(-65.0, -5.2, -62.5, -5.2);
  tangShape.lineTo(-47.0, -5.2);
  tangShape.lineTo(-47.0, 5.2);
  tangShape.lineTo(-62.5, 5.2);
  tangShape.quadraticCurveTo(-65.0, 5.2, -65.0, 3.2);
  tangShape.closePath();
  for (const hy of [-2.55, 2.55] as const) {
    const hole = new THREE.Path();
    hole.absarc(-59.6, hy, 1.55, 0, TAU, true);
    tangShape.holes.push(hole);
  }
  b.add(
    new THREE.ExtrudeGeometry(tangShape, {
      depth: 2.3,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 1,
      curveSegments: 10,
    }),
    PART_OLIVE_DARK,
    { x: 0, y: 30.85, z: 0, rx: -Math.PI / 2 },
  );

  b.box(8.2, 3.8, 12.6, PART_OLIVE_DARK, { x: -48.6, y: 32.1, z: 0.2 });
  for (const hz of [-2.55, 2.55] as const) {
    b.add(new THREE.TorusGeometry(1.62, 0.22, 8, 14), PART_STEEL, { x: -59.6, y: 33.25, z: hz, rx: Math.PI / 2 });
  }
  b.box(1.4, 3.9, 12.8, PART_STEEL_DARK, { x: -46.2, y: 32.1, z: 0.2 });
  b.box(1.4, 3.9, 12.8, PART_STEEL_DARK, { x: -51.4, y: 32.1, z: 0.2 });
  b.box(18.0, 0.35, 2.6, PART_OLIVE_DARK, { x: 42.0, y: 31.85, z: -7.2 });

  // Hanging paper inspection tag on steel wire.
  b.pipe([[-59.6, 33.15, 2.9], [-59.4, 33.4, 5.2], [-59.2, 31.4, 6.2], [-59.3, 28.4, 6.35]], 0.12, PART_STEEL, false, 12);
  const tagMat = new THREE.Matrix4().compose(
    new THREE.Vector3(-59.3, 25.4, 6.35),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, 0.22 + (r() - 0.5) * 0.25, -0.12)),
    new THREE.Vector3(1, 1, 1),
  );
  b.addMatrix(new THREE.BoxGeometry(4.6, 6.2, 0.18), PART_PAPER, tagMat);
  const grommet = new THREE.CylinderGeometry(0.45, 0.45, 0.28, 8);
  grommet.rotateX(Math.PI / 2);
  grommet.translate(0, 2.45, 0);
  b.addMatrix(grommet, PART_BRASS, tagMat);
  const redBand = new THREE.BoxGeometry(3.8, 0.85, 0.28);
  redBand.translate(0, 1.35, 0);
  b.addMatrix(redBand, PART_RED, tagMat);
  const textBar = new THREE.BoxGeometry(3.2, 0.35, 0.28);
  textBar.translate(-0.2, 0.1, 0);
  b.addMatrix(textBar, PART_STEEL_DARK, tagMat);

  return b.merge(true);
}

function buildBatteryPartGeometry(): THREE.BufferGeometry {
  const r = rngFor(202);
  const b = new ColoredBuilder();

  b.box(3.6, 1.0, 19.6, PART_BLACK, { x: -11.4, y: 0.5, z: 0 });
  b.box(3.6, 1.0, 19.6, PART_BLACK, { x: 11.4, y: 0.5, z: 0 });
  b.box(29.6, 1.5, 19.4, PART_STEEL_DARK, { x: 0, y: 1.75, z: 0 });
  // Main casing bottom sits at y = 1.2 (embedded inside tray lip 1.0..2.5) so bottoms are never coplanar.
  b.box(28.8, 16.4, 18.4, PART_CASE, { x: 0, y: 9.4, z: 0 });
  b.box(29.6, 2.6, 19.4, PART_CASE_HI, { x: 0, y: 18.9, z: 0 });
  b.box(26.8, 0.8, 16.6, PART_CASE, { x: 0, y: 20.6, z: 0 });

  for (const x of [-10.8, 10.8] as const) {
    b.box(1.7, 19.6, 19.8, PART_STEEL_DARK, { x, y: 10.8, z: 0 });
  }
  for (const x of [-14.6, 14.6] as const) {
    b.box(0.8, 4.4, 3.0, PART_STEEL, { x, y: 17.3, z: 0 });
  }

  // Carry handle and rubber grip.
  b.box(1.8, 1.6, 2.4, PART_STEEL_DARK, { x: -6.8, y: 21.3, z: 0 });
  b.box(1.8, 1.6, 2.4, PART_STEEL_DARK, { x: 6.8, y: 21.3, z: 0 });
  b.pipe([[-6.8, 21.5, 0], [-6.2, 23.35, 0], [6.2, 23.35, 0], [6.8, 21.5, 0]], 0.42, PART_STEEL, false, 18);
  b.cylinder(0.65, 0.65, 7.6, 10, PART_BLACK, { x: 0, y: 23.35, z: 0, rz: Math.PI / 2 });

  // Red (+) and black (-) terminals with curved jumper cables and brass lugs.
  b.cylinder(1.65, 1.9, 1.5, 12, PART_RED, { x: -7.8, y: 21.75, z: 3.6 });
  b.cylinder(0.72, 0.72, 1.7, 6, PART_BRASS, { x: -7.8, y: 22.8, z: 3.6 });
  b.pipe(
    [[-7.8, 22.9, 3.6], [-12.8, 23.1, 4.0], [-16.2, 20.6, 4.4], [-16.9, 9.2, 5.2 + r() * 0.6], [-15.8, 0.56, 9.8]],
    0.56,
    PART_RED,
    false,
    22,
  );
  b.cylinder(0.95, 0.95, 0.45, 10, PART_BRASS, { x: -15.6, y: 0.55, z: 10.2, rx: Math.PI / 2, ry: 0.2 });

  b.cylinder(1.65, 1.9, 1.5, 12, PART_BLACK, { x: 7.8, y: 21.75, z: 3.6 });
  b.cylinder(0.72, 0.72, 1.7, 6, PART_BRASS, { x: 7.8, y: 22.8, z: 3.6 });
  b.pipe(
    [[7.8, 22.9, 3.6], [12.6, 22.9, 3.2], [16.0, 20.2, 2.5], [16.8, 8.6, 3.8], [17.1, 0.56, 7.4 + r() * 0.5]],
    0.56,
    PART_BLACK,
    false,
    22,
  );
  b.cylinder(0.95, 0.95, 0.45, 10, PART_BRASS, { x: 17.2, y: 0.55, z: 7.9, rx: Math.PI / 2, ry: -0.15 });

  for (const vx of [-5.6, 0, 5.6] as const) {
    b.cylinder(1.25, 1.32, 1.15, 10, PART_BLACK, { x: vx, y: 21.45, z: -4.4 });
  }

  // Front yellow warning placard with stepped black/red emblems (all front faces separated by >= 0.08).
  b.box(12.8, 6.4, 0.28, PART_YELLOW, { x: 0, y: 11.4, z: 9.3 });
  b.box(12.2, 1.35, 0.3, PART_BLACK, { x: 0, y: 13.7, z: 9.42 });
  b.cylinder(1.1, 1.1, 0.3, 3, PART_RED, { x: -3.7, y: 10.65, z: 9.44, rx: Math.PI / 2 });
  b.box(6.8, 0.55, 0.3, PART_BLACK, { x: 1.8, y: 11.3, z: 9.42 });
  b.box(5.6, 0.45, 0.3, PART_BLACK, { x: 1.2, y: 9.95, z: 9.42 });
  b.box(4.2, 2.2, 0.2, PART_RUST, { x: -7.2, y: 3.6, z: 9.26 });
  b.box(3.0, 0.65, 0.2, PART_SCUFF, { x: 5.8, y: 17.65, z: 9.76 });

  return b.merge(true);
}

function buildHosePartGeometry(): THREE.BufferGeometry {
  const r = rngFor(303);
  const b = new ColoredBuilder();

  // Wooden pallet.
  for (const z of [-12.7, 0, 12.7] as const) {
    b.box(34.0, 0.9, 4.6, PART_WOOD_DARK, { x: 0, y: 0.45, z, ry: (r() - 0.5) * 0.015 });
  }
  for (const x of [-14.5, 0, 14.5] as const) {
    b.box(3.0, 2.6, 29.6, PART_WOOD, { x, y: 2.2, z: 0 });
  }
  [-12.4, -6.2, 0, 6.2, 12.4].forEach((z, i) => {
    b.box(34.0, 0.9, 4.6, i % 2 ? PART_WOOD_DARK : PART_WOOD, { x: 0, y: 3.95, z, ry: (r() - 0.5) * 0.015 });
  });
  b.box(3.0, 1.15, 3.0, PART_WOOD_DARK, { x: -13.2, y: 4.95, z: 11.4, ry: 0.72 });
  b.box(3.0, 1.15, 3.0, PART_WOOD_DARK, { x: 13.2, y: 4.95, z: -11.4, ry: 0.72 });
  b.cylinder(4.2, 4.2, 0.14, 12, PART_RUST, { x: 2.2, y: 4.44, z: 1.8 });
  b.cylinder(2.6, 2.6, 0.14, 10, PART_RUST, { x: -7.8, y: 4.44, z: -6.5 });

  // Multi-turn braided hydraulic hose and inner coil wrap.
  const pts: THREE.Vector3[] = [];
  const turns = 3.25;
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const ang = u * TAU * turns + 0.55;
    const rad = 11.4 - u * 2.0 + Math.sin(u * 17.0) * 0.25 + (r() - 0.5) * 0.14;
    const y = 5.55 + Math.floor(u * 2.35) * 1.95 + Math.sin(ang * 2.0) * 0.2 + u * 0.9;
    pts.push(new THREE.Vector3(Math.cos(ang) * rad, Math.max(5.55, y), Math.sin(ang) * rad));
  }
  pts.unshift(new THREE.Vector3(12.2, 5.58, 10.6));
  pts.push(new THREE.Vector3(-12.6, 5.58, 8.6));

  const mainCurve = new THREE.CatmullRomCurve3(pts);
  b.add(new THREE.TubeGeometry(mainCurve, 108, 1.12, 10, false), PART_STEEL);

  const innerPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 36; i++) {
    const u = i / 36;
    const ang = u * TAU * 1.85 + 1.4;
    const rad = 8.4 + u * 1.35;
    innerPts.push(new THREE.Vector3(Math.cos(ang) * rad, 5.5 + u * 2.25, Math.sin(ang) * rad));
  }
  b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(innerPts), 64, 0.95, 8, false), PART_STEEL_DARK);

  for (const ang of [0.2, 2.3, 4.4] as const) {
    b.add(new THREE.TorusGeometry(2.75, 0.26, 7, 14), PART_BLACK, {
      x: Math.cos(ang) * 9.85,
      y: 7.6,
      z: Math.sin(ang) * 9.85,
      ry: -ang,
      sx: 1.05,
      sy: 1.15,
      sz: 1.0,
    });
  }
  b.box(3.8, 2.2, 0.16, PART_PAPER, { x: 10.4, y: 9.2, z: 4.2, rx: -0.35, ry: 0.65, rz: 0.18 });

  const addFitting = (origin: THREE.Vector3, dir: THREE.Vector3, isSwivel: boolean): void => {
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const mat = new THREE.Matrix4().compose(origin, quat, new THREE.Vector3(1, 1, 1));
    const put = (geo: THREE.BufferGeometry, color: number, y: number): void => {
      geo.translate(0, y, 0);
      b.addMatrix(geo, color, mat);
    };
    put(new THREE.CylinderGeometry(1.32, 1.32, 1.8, 10), PART_STEEL_DARK, 0.4);
    put(new THREE.CylinderGeometry(1.78, 1.78, 1.65, 6), PART_BRASS, 1.9);
    if (isSwivel) {
      put(new THREE.CylinderGeometry(1.52, 1.52, 1.1, 6), PART_BRASS, 3.2);
      const flare = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(1.22, 0),
        new THREE.Vector2(1.42, 0.65),
        new THREE.Vector2(1.05, 1.15),
        new THREE.Vector2(0.01, 1.15),
      ];
      put(new THREE.LatheGeometry(flare, 12), PART_BRASS, 3.7);
      put(new THREE.CylinderGeometry(0.68, 0.68, 0.2, 8), PART_BLACK, 4.86);
    } else {
      const collar = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(1.42, 0),
        new THREE.Vector2(1.18, 0.8),
        new THREE.Vector2(1.18, 1.25),
        new THREE.Vector2(0.01, 1.25),
      ];
      put(new THREE.LatheGeometry(collar, 12), PART_BRASS, 2.7);
      put(new THREE.CylinderGeometry(1.05, 1.05, 1.2, 10), PART_COPPER, 4.2);
      put(new THREE.CylinderGeometry(0.62, 0.62, 0.2, 8), PART_BLACK, 4.82);
    }
  };
  addFitting(mainCurve.getPointAt(0), mainCurve.getTangentAt(0).negate(), false);
  addFitting(mainCurve.getPointAt(1), mainCurve.getTangentAt(1), true);

  return b.merge(true);
}

function rectFrameShape(ow: number, od: number, iw: number, id: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-ow / 2, -od / 2);
  s.lineTo(ow / 2, -od / 2);
  s.lineTo(ow / 2, od / 2);
  s.lineTo(-ow / 2, od / 2);
  s.closePath();
  const h = new THREE.Path();
  h.moveTo(-iw / 2, -id / 2);
  h.lineTo(-iw / 2, id / 2);
  h.lineTo(iw / 2, id / 2);
  h.lineTo(iw / 2, -id / 2);
  h.closePath();
  s.holes.push(h);
  return s;
}

function buildIgniterPartGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();

  // Metal toolbox base (base floor starts at y = 0.12 so it never shares y = 0 with the dark outer rim).
  b.add(
    new THREE.ExtrudeGeometry(rectFrameShape(30.0, 17.0, 28.6, 15.6), { depth: 1.2, bevelEnabled: false }),
    PART_STEEL_DARK,
    { x: 0, y: 0, z: 0, rx: -Math.PI / 2 },
  );
  b.box(29.4, 0.9, 16.4, PART_TOOLBOX, { x: 0, y: 0.56, z: 0 });
  b.add(
    new THREE.ExtrudeGeometry(rectFrameShape(29.4, 16.4, 27.0, 14.0), { depth: 9.5, bevelEnabled: false }),
    PART_TOOLBOX,
    { x: 0, y: 1.0, z: 0, rx: -Math.PI / 2 },
  );

  // Open hinged lid with orange foam lining.
  const lidMat = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 10.5, -8.2),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.78, 0, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const lidFrame = new THREE.ExtrudeGeometry(rectFrameShape(29.4, 16.4, 27.0, 14.0), { depth: 3.1, bevelEnabled: false });
  lidFrame.rotateX(-Math.PI / 2);
  lidFrame.translate(0, 0, 8.2);
  b.addMatrix(lidFrame, PART_TOOLBOX, lidMat);
  const addLidBox = (w: number, h: number, d: number, color: number, y: number, z: number): void => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(0, y, z);
    b.addMatrix(geo, color, lidMat);
  };
  addLidBox(29.4, 0.9, 16.4, PART_TOOLBOX, 3.55, 8.2);
  addLidBox(26.8, 0.9, 13.8, PART_ORANGE_FOAM, 2.65, 8.2);
  addLidBox(26.4, 0.65, 2.2, PART_ORANGE_FOAM, 2.0, 4.9);
  addLidBox(26.4, 0.65, 2.2, PART_ORANGE_FOAM, 2.0, 11.5);

  for (const hx of [-8.6, 8.6] as const) {
    b.cylinder(0.62, 0.62, 3.6, 10, PART_STEEL, { x: hx, y: 10.5, z: -8.35, rz: Math.PI / 2 });
  }
  for (const sx of [-13.2, 13.2] as const) {
    const pLid = new THREE.Vector3(sx, 0.7, 8.4).applyMatrix4(lidMat);
    b.strut(new THREE.Vector3(sx, 9.0, -3.2), pLid, 0.45, 0.25, PART_STEEL);
  }
  for (const lx of [-8.8, 8.8] as const) {
    b.box(2.6, 3.0, 0.6, PART_STEEL_DARK, { x: lx, y: 8.2, z: 8.45 });
    b.box(1.9, 1.7, 0.35, PART_STEEL, { x: lx, y: 9.4, z: 8.7 });
  }
  b.pipe([[-4.8, 6.2, 8.2], [-4.4, 6.2, 10.2], [4.4, 6.2, 10.2], [4.8, 6.2, 8.2]], 0.34, PART_STEEL_DARK, false, 14);
  b.cylinder(0.56, 0.56, 6.2, 10, PART_BLACK, { x: 0, y: 6.2, z: 10.2, rz: Math.PI / 2 });

  // Orange foam insert with recessed igniter tray.
  b.box(27.0, 4.6, 14.0, PART_ORANGE_FOAM, { x: 0, y: 3.3, z: 0 });
  const foamShape = new THREE.Shape();
  foamShape.moveTo(-13.5, -7.0);
  foamShape.lineTo(13.5, -7.0);
  foamShape.lineTo(13.5, 7.0);
  foamShape.lineTo(-13.5, 7.0);
  foamShape.closePath();
  const slot = new THREE.Path();
  slot.moveTo(-10.2, -3.1);
  slot.lineTo(10.2, -3.1);
  slot.lineTo(10.2, 2.1);
  slot.lineTo(-10.2, 2.1);
  slot.closePath();
  foamShape.holes.push(slot);
  b.add(new THREE.ExtrudeGeometry(foamShape, { depth: 3.1, bevelEnabled: false }), PART_ORANGE_FOAM, {
    x: 0,
    y: 5.6,
    z: 0,
    rx: -Math.PI / 2,
  });

  // Turbine igniter plug (steel, ceramic insulator and copper gasket) nestled at (0, 7.65, 0.5).
  const iy = 7.65;
  const iz = 0.5;
  const rearPts = [
    [0.01, 0], [1.45, 0], [1.45, 1.5], [1.75, 1.8], [1.75, 2.5], [1.38, 2.8], [1.38, 3.6],
  ].map(([rx, ry]) => new THREE.Vector2(rx, ry));
  b.add(new THREE.LatheGeometry(rearPts, 14), PART_STEEL_DARK, { x: -9.5, y: iy, z: iz, rz: -Math.PI / 2 });

  const cerPts = [
    [1.35, 0], [1.85, 0.35], [1.28, 0.75], [1.85, 1.15], [1.28, 1.55], [1.85, 1.95], [1.28, 2.35], [1.78, 2.85], [1.72, 4.55],
  ].map(([rx, ry]) => new THREE.Vector2(rx, ry));
  b.add(new THREE.LatheGeometry(cerPts, 14), PART_CERAMIC, { x: -5.9, y: iy, z: iz, rz: -Math.PI / 2 });

  b.cylinder(2.25, 2.25, 2.65, 6, PART_STEEL, { x: -0.05, y: iy, z: iz, rz: Math.PI / 2 });
  b.cylinder(1.9, 1.9, 0.55, 14, PART_COPPER, { x: 1.55, y: iy, z: iz, rz: Math.PI / 2 });

  const shankPts = [
    [1.62, 0], [1.38, 0.3], [1.62, 0.6], [1.38, 0.9], [1.62, 1.2], [1.38, 1.5], [1.62, 1.8], [1.38, 2.1], [1.52, 2.5], [1.42, 4.1],
  ].map(([rx, ry]) => new THREE.Vector2(rx, ry));
  b.add(new THREE.LatheGeometry(shankPts, 14), PART_STEEL, { x: 1.8, y: iy, z: iz, rz: -Math.PI / 2 });

  b.cylinder(0.95, 1.06, 2.5, 12, PART_CERAMIC, { x: 7.15, y: iy, z: iz, rz: Math.PI / 2 });
  b.add(new THREE.TorusGeometry(1.16, 0.28, 8, 14), PART_STEEL_DARK, { x: 8.65, y: iy, z: iz, ry: Math.PI / 2 });
  b.cylinder(0.26, 0.26, 1.1, 8, PART_COPPER, { x: 8.55, y: iy, z: iz, rz: Math.PI / 2 });

  // Spare copper gasket and front spec plate.
  b.add(new THREE.TorusGeometry(1.38, 0.26, 8, 14), PART_COPPER, { x: -9.2, y: 8.95, z: -4.3, rx: Math.PI / 2 });
  b.box(7.2, 3.2, 0.24, PART_YELLOW, { x: 0, y: 4.0, z: 8.28 });
  b.box(6.6, 0.72, 0.26, PART_BLACK, { x: 0, y: 4.85, z: 8.38 });
  b.box(2.6, 0.85, 0.2, PART_SCUFF, { x: 11.4, y: 9.6, z: 8.26 });

  return b.merge(true);
}

const PART_BUILDERS: Readonly<Record<PartKind, () => THREE.BufferGeometry>> = {
  pa: buildBladePartGeometry,
  bateria: buildBatteryPartGeometry,
  mangueira: buildHosePartGeometry,
  vela: buildIgniterPartGeometry,
};

function paintSatelliteScreen(rig: SatelliteRig, state: SatelliteState, signal: number, eye?: Vec3): void {
  if (eye) {
    const dist = Math.hypot(eye.x - rig.place.x, eye.y - rig.place.y, eye.z - rig.place.z);
    if (dist > SATELLITE_SCREEN_RANGE_UNITS) return;
  }
  const ok = state.status === 'ok';
  const aligning = !ok && state.aligningBy !== null;
  const mode = ok ? 0 : aligning ? state.axis : 3;
  const width = Math.round(signal * 104);
  if (mode === rig.lastScreenMode && width === rig.lastScreenBarWidth) return;
  rig.lastScreenMode = mode;
  rig.lastScreenBarWidth = width;

  if (!rig.screenContext || !rig.screenTexture) {
    rig.screenMat.color.setHex(ok ? SAT_SCREEN_OK : aligning ? SAT_SCREEN_ALIGN : SAT_SCREEN_DOWN);
    return;
  }

  const label = ok ? 'LINK ATIVO' : aligning ? `EIXO ${state.axis}/2` : 'SEM SINAL';
  const ctx = rig.screenContext;
  const ink = ok ? '#58ff8a' : aligning ? '#ffb52e' : '#ff6255';
  ctx.fillStyle = '#101916';
  ctx.fillRect(0, 0, 128, 96);
  ctx.font = 'bold 15px monospace';
  ctx.fillStyle = ink;
  ctx.fillText(label, 12, 30);
  ctx.fillStyle = '#303b36';
  ctx.fillRect(12, 44, 104, 20);
  ctx.fillStyle = ink;
  ctx.fillRect(12, 44, width, 20);
  if (aligning) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(12 + Math.ceil(0.8 * 104), 41, 1, 26);
    ctx.font = '12px monospace';
    ctx.fillText('TRAVE > 80%', 12, 83);
  }
  rig.screenTexture.needsUpdate = true;
}

/**
 * Base Militar escape props: satellite dish with live alignment sweep & screen, Code Red alarm posts, mobile fuel
 * tank trailers, dropped jerry cans and the four helicopter spare parts (rotor blade, battery, hydraulic hose and
 * turbine igniter). Static sub-parts are merged and shared across copies, with zero lights and zero per-frame
 * allocations.
 */
export class EscapePropsView {
  readonly group = new THREE.Group();
  private readonly satelliteRig: SatelliteRig | null;
  private readonly codeRedRigs: CodeRedPostRig[];
  private readonly partNodes: Readonly<Record<PartKind, THREE.Group>>;
  private readonly canPool: THREE.Group[] = [];
  private readonly sharedGeometries = new Map<string, THREE.BufferGeometry>();
  private readonly sharedMaterials = new Map<string, THREE.Material>();
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly colorScratch = new THREE.Color();
  private readonly colorLo = new THREE.Color(CODE_RED_KNOB_READY_LO);
  private readonly colorHi = new THREE.Color(CODE_RED_KNOB_READY_HI);
  private seconds = 0;
  private disposed = false;

  constructor(places: EscapePropsPlaces) {
    this.group.name = 'base-escape-props';
    this.satelliteRig = places.satellite ? this.buildSatellite(places.satellite) : null;
    this.codeRedRigs = (places.codeRedPosts ?? []).map((def, i) => this.buildCodeRedPost(def, i));
    for (let i = 0; i < (places.fuelTanks?.length ?? 0); i++) {
      const tank = places.fuelTanks?.[i];
      if (tank) this.buildFuelTank(tank, i);
    }

    const partMat = this.material('spare-part', () => new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.35,
    }));
    const buildPart = (kind: PartKind): THREE.Group => {
      const root = new THREE.Group();
      root.name = `part-${kind}`;
      root.visible = false;
      const mesh = new THREE.Mesh(this.geometry(`part:${kind}`, PART_BUILDERS[kind]), partMat);
      mesh.name = `part-${kind}-mesh`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
      this.group.add(root);
      return root;
    };
    this.partNodes = {
      pa: buildPart('pa'),
      bateria: buildPart('bateria'),
      mangueira: buildPart('mangueira'),
      vela: buildPart('vela'),
    };

    // Pre-build a small pool of floor fuel cans so normal updates never allocate.
    for (let i = 0; i < INITIAL_CAN_POOL; i++) {
      this.canPool.push(this.createCanNode(i));
    }
  }

  /** Syncs dish pose/LED/screen, Code Red button glow & press animation, spare parts and floor fuel cans. */
  update(state: EscapePropsState, dt: number): void {
    if (this.disposed) return;
    this.seconds += Math.max(0, dt);

    if (this.satelliteRig && state.satellite) {
      this.updateSatellite(this.satelliteRig, state.satellite, state.eye);
    }

    if (this.codeRedRigs.length > 0 && state.codeRed) {
      this.updateCodeRed(state.codeRed, state.firstZombieRisen ?? false);
    }

    if (state.supplies) {
      for (const kind of PART_KINDS) {
        const holder = state.supplies.parts[kind];
        const node = this.partNodes[kind];
        if (holder.kind === 'floor') {
          node.visible = true;
          node.position.set(holder.at.x, holder.at.y, holder.at.z);
        } else {
          node.visible = false;
        }
      }
      this.updateFloorCans(state.supplies.cans);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    for (const geo of this.sharedGeometries.values()) geo.dispose();
    this.sharedGeometries.clear();
    for (const mat of this.sharedMaterials.values()) mat.dispose();
    this.sharedMaterials.clear();
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedTextures.length = 0;
    this.codeRedRigs.length = 0;
    this.canPool.length = 0;
  }

  private geometry(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    const cached = this.sharedGeometries.get(key);
    if (cached) return cached;
    const built = make();
    this.sharedGeometries.set(key, built);
    return built;
  }

  private material<T extends THREE.Material>(key: string, make: () => T): T {
    const cached = this.sharedMaterials.get(key);
    if (cached) return cached as T;
    const built = make();
    this.sharedMaterials.set(key, built);
    return built;
  }

  private ownMaterial<T extends THREE.Material>(mat: T): T {
    this.ownedMaterials.push(mat);
    return mat;
  }

  private trackTexture(tex: THREE.Texture | null): THREE.Texture | null {
    if (tex) this.ownedTextures.push(tex);
    return tex;
  }

  private updateSatellite(rig: SatelliteRig, sat: SatelliteState, eye?: Vec3): void {
    const ok = sat.status === 'ok';
    const aligning = !ok && sat.aligningBy !== null;
    const sig = ok ? 1 : aligning ? satelliteSignal(sat) : 0;
    const sweep = SAT_SWEEP_SPAN_RAD * (1 - sig);

    rig.head.rotation.y = aligning && sat.axis === 1 ? sweep : 0;
    rig.head.rotation.x = SAT_BASE_TILT_RAD + (ok ? 0 : aligning && sat.axis === 2 ? sweep : SAT_DOWN_DROOP_RAD);

    const ledHex = ok
      ? SAT_LED_OK
      : aligning
        ? SAT_LED_ALIGN
        : Math.floor(this.seconds * 4) % 2 === 0
          ? SAT_LED_DOWN_ON
          : SAT_LED_DOWN_OFF;
    if (ledHex !== rig.lastLedHex) {
      rig.lastLedHex = ledHex;
      rig.ledMat.color.setHex(ledHex);
    }

    paintSatelliteScreen(rig, sat, sig, eye);
  }

  private updateCodeRed(state: CodeRedState, firstZombieRisen: boolean): void {
    const ready = firstZombieRisen && state.cooldownTicks === 0;
    const alarm = state.alarmTicks > 0;
    const pressed = state.cooldownTicks > CODE_RED_COOLDOWN_TICKS - CODE_RED_PRESS_DEPRESS_TICKS;
    const knobY = pressed ? CODE_RED_KNOB_PRESSED_Y : CODE_RED_KNOB_UP_Y;

    let knobHex: number;
    if (ready) {
      const pulse = 0.5 + 0.5 * Math.sin(this.seconds * 4);
      this.colorScratch.copy(this.colorLo).lerp(this.colorHi, pulse);
      knobHex = this.colorScratch.getHex();
    } else if (alarm) {
      knobHex = this.seconds % 0.5 < 0.25 ? CODE_RED_KNOB_ALARM_HI : CODE_RED_KNOB_DIM;
    } else {
      knobHex = CODE_RED_KNOB_DIM;
    }

    for (let i = 0; i < this.codeRedRigs.length; i++) {
      const rig = this.codeRedRigs[i];
      if (knobHex !== rig.lastKnobHex) {
        rig.lastKnobHex = knobHex;
        rig.knobMat.color.setHex(knobHex);
      }
      if (knobY !== rig.lastKnobY) {
        rig.lastKnobY = knobY;
        rig.knob.position.y = knobY;
      }
    }
  }

  private updateFloorCans(cans: readonly Can[]): void {
    let used = 0;
    for (let i = 0; i < cans.length; i++) {
      const can = cans[i];
      if (can.holder.kind !== 'floor') continue;
      if (used >= this.canPool.length) this.canPool.push(this.createCanNode(this.canPool.length));
      const node = this.canPool[used++];
      node.visible = true;
      node.position.set(can.holder.at.x, can.holder.at.y, can.holder.at.z);
    }
    for (let i = used; i < this.canPool.length; i++) {
      this.canPool[i].visible = false;
    }
  }

  private buildSatellite(place: EscapePropPlace): SatelliteRig {
    const root = new THREE.Group();
    root.name = 'satellite-dish';
    root.position.set(place.x, place.y, place.z);
    if (place.yaw) root.rotation.y = place.yaw;
    this.group.add(root);

    const baseMat = this.material('air-metal', () => new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.38,
    }));
    const reflectorMat = this.material('air-reflector', () => new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.38,
      side: THREE.DoubleSide,
    }));

    const base = new THREE.Mesh(this.geometry('satellite-base', buildSatelliteBaseGeometry), baseMat);
    base.name = 'satellite-base';
    base.castShadow = true;
    base.receiveShadow = true;
    root.add(base);

    const head = new THREE.Group();
    head.name = 'satellite-head';
    head.position.set(0, 73, 0);
    head.rotation.order = 'YXZ';
    head.rotation.x = SAT_BASE_TILT_RAD;
    const reflector = new THREE.Mesh(this.geometry('satellite-reflector', buildSatelliteReflectorGeometry), reflectorMat);
    reflector.name = 'satellite-reflector';
    reflector.castShadow = true;
    reflector.receiveShadow = true;
    head.add(reflector);
    root.add(head);

    let screenContext: CanvasRenderingContext2D | null = null;
    let screenTexture: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 96;
      screenContext = canvas.getContext('2d');
      if (screenContext) {
        screenTexture = new THREE.CanvasTexture(canvas);
        screenTexture.colorSpace = THREE.SRGBColorSpace;
        this.trackTexture(screenTexture);
      }
    }
    const screenMat = this.ownMaterial(new THREE.MeshBasicMaterial(
      screenTexture ? { map: screenTexture } : { color: SAT_SCREEN_OK },
    ));
    const screen = new THREE.Mesh(this.geometry('satellite-screen', () => new THREE.PlaneGeometry(8, 6)), screenMat);
    screen.name = 'satellite-screen';
    screen.position.set(25, 8, 24.18);
    root.add(screen);

    const ledMat = this.ownMaterial(new THREE.MeshBasicMaterial({ color: SAT_LED_OK }));
    const ledGeo = this.geometry('satellite-led', () => {
      const g = new THREE.SphereGeometry(1, 10, 8);
      g.scale(0.85, 0.85, 0.6);
      g.computeBoundingSphere();
      return g;
    });
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.name = 'satellite-led';
    led.position.set(31, 8, 24.35);
    root.add(led);

    return {
      root,
      place,
      head,
      ledMat,
      screenMat,
      screenContext,
      screenTexture,
      lastLedHex: SAT_LED_OK,
      lastScreenMode: -1,
      lastScreenBarWidth: -1,
    };
  }

  private buildCodeRedPost(def: CodeRedPostPlacement, index: number): CodeRedPostRig {
    const root = new THREE.Group();
    root.name = `code-red-post-${def.id || index}`;
    root.position.set(def.x, def.y, def.z);
    root.rotation.y = def.yaw ?? Math.atan2(-def.x, -def.z);
    this.group.add(root);

    const postMat = this.material('code-red-post', () => new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.35,
      roughness: 0.5,
    }));
    const body = new THREE.Mesh(this.geometry('code-red-post-body', buildCodeRedPostBodyGeometry), postMat);
    body.name = 'code-red-post-body';
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    if (typeof document !== 'undefined') {
      const signMat = this.material('code-red-sign', () => {
        const map = this.trackTexture(createCodeRedSignTexture());
        return new THREE.MeshStandardMaterial({
          ...(map ? { map } : {}),
          transparent: true,
          depthWrite: false,
          roughness: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
      });
      const sign = new THREE.Mesh(this.geometry('code-red-sign', () => new THREE.PlaneGeometry(30, 6)), signMat);
      sign.name = 'code-red-sign';
      sign.position.set(0, 36, 6.42);
      root.add(sign);
    }

    const headFrame = new THREE.Group();
    headFrame.name = 'code-red-head';
    headFrame.position.set(0, 44, 2);
    headFrame.rotation.x = 0.5;
    root.add(headFrame);

    const knobMat = this.ownMaterial(new THREE.MeshBasicMaterial({ color: CODE_RED_KNOB_DIM }));
    const knob = new THREE.Mesh(
      this.geometry('code-red-knob', () => new THREE.CylinderGeometry(6.5, 7.5, 5, 20)),
      knobMat,
    );
    knob.name = 'code-red-knob';
    knob.position.set(0, CODE_RED_KNOB_UP_Y, 0);
    headFrame.add(knob);

    return {
      def,
      root,
      knob,
      knobMat,
      lastKnobHex: CODE_RED_KNOB_DIM,
      lastKnobY: CODE_RED_KNOB_UP_Y,
    };
  }

  private buildFuelTank(place: EscapePropPlace, index: number): void {
    const root = new THREE.Group();
    root.name = `fuel-tank-${index}`;
    root.position.set(place.x, place.y, place.z);
    if (place.yaw) root.rotation.y = place.yaw;
    this.group.add(root);

    const metalMat = this.material('air-metal', () => new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.38,
    }));
    const body = new THREE.Mesh(this.geometry('fuel-tank-body', buildFuelTankBodyGeometry), metalMat);
    body.name = 'fuel-tank-body';
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    if (typeof document !== 'undefined') {
      const labelMat = this.material('fuel-tank-label', () => {
        const map = this.trackTexture(createPlateTexture('#4d523d', '#eee7c7', 'QAV-1 INFLAMÁVEL', 'ABASTECIMENTO   /   042'));
        return new THREE.MeshStandardMaterial({
          ...(map ? { map } : {}),
          roughness: 0.86,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
      });
      const labels = new THREE.Mesh(this.geometry('fuel-tank-labels', buildFuelTankLabelsGeometry), labelMat);
      labels.name = 'fuel-tank-label';
      root.add(labels);

      const hazardMat = this.material('fuel-tank-hazard', () => {
        const map = this.trackTexture(createHazardDiamondTexture());
        return new THREE.MeshStandardMaterial({
          ...(map ? { map } : {}),
          roughness: 0.86,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
      });
      const hazard = new THREE.Mesh(this.geometry('fuel-tank-hazard', () => new THREE.PlaneGeometry(14, 14)), hazardMat);
      hazard.name = 'fuel-tank-hazard';
      hazard.position.set(7, 31, 40.2);
      root.add(hazard);

      const gaugeMat = this.material('fuel-tank-gauge', () => {
        const map = this.trackTexture(createGaugeTexture());
        return new THREE.MeshStandardMaterial({
          ...(map ? { map } : {}),
          roughness: 0.86,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
      });
      const gauge = new THREE.Mesh(this.geometry('fuel-tank-gauge', () => new THREE.PlaneGeometry(7.6, 7.6)), gaugeMat);
      gauge.name = 'fuel-tank-gauge';
      gauge.position.set(-8, 36, 41.45);
      root.add(gauge);
    }
  }

  private createCanNode(index: number): THREE.Group {
    const root = new THREE.Group();
    root.name = `fuel-can-${index}`;
    root.visible = false;

    const metalMat = this.material('air-metal', () => new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.38,
    }));
    const body = new THREE.Mesh(this.geometry('jerry-can-body', buildJerryCanBodyGeometry), metalMat);
    body.name = 'jerry-can-body';
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    if (typeof document !== 'undefined') {
      const labelMat = this.material('jerry-can-label', () => {
        const map = this.trackTexture(createPlateTexture('#555b42', '#c3c1a0', '20 L', 'LOTE 07'));
        return new THREE.MeshStandardMaterial({
          ...(map ? { map } : {}),
          roughness: 0.86,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
      });
      const label = new THREE.Mesh(this.geometry('jerry-can-label', () => new THREE.PlaneGeometry(3.5, 1)), labelMat);
      label.name = 'jerry-can-label';
      label.position.set(0, 13.49, 3.3);
      root.add(label);
    }

    this.group.add(root);
    return root;
  }
}
