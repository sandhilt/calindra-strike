import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TICK_RATE, mineLampCycle, mineLampFailureLevel } from '@calindra-strike/shared';
import type {
  BaseCageDef,
  BaseLampDef,
  Box,
  Vec3,
  BaseSignDef,
  BaseSignKind,
} from '@calindra-strike/shared';
import { DEFAULT_QUALITY, QUALITY, type QualityProfile } from './quality.ts';
import { LampLights } from './lamp-lights.ts';

/** Placements consumed by `SceneryView`; every field is optional so subsets can be rendered or tested in isolation. */
export interface SceneryPlaces {
  readonly signs?: readonly BaseSignDef[];
  readonly lamps?: readonly BaseLampDef[];
  readonly cage?: BaseCageDef | null;
}

/** A failure of the mine's lamps on the server clock: when it started (a server tick), where, and the seed of its lamps. */
export interface MineFailureView {
  readonly startTick: number;
  readonly x: number;
  readonly z: number;
  readonly seed: number;
}

/** Mutable RGB output written in place by `computeLampColor` to avoid per-frame allocations. */
export interface LampRgb {
  r: number;
  g: number;
  b: number;
  /** Glow intensity share in `[0, 1]` used to scale the halo independently of residual dark-glass tint. */
  halo: number;
}

const PI = Math.PI;
const TAU = PI * 2;

const SIGN_ASPECT = 0.75;
const SIGN_TILE_W = 256;
const SIGN_TILE_H = 192;
const SIGN_ATLAS_COLS = 8;
const SIGN_EMISSIVE_POWERED = 0.32;
const SIGN_EMISSIVE_BLACKOUT = 0.06;
const SIGN_FRAME_COLOR = 0x1d2220;

const HOUSING_STEEL_COLOR = 0x2c3230;
const LANTERN_SHADE_COLOR = 0x2b2622;
const CAGE_STEEL_COLOR = 0x7d8685;
const CAGE_BOWL_COLOR = 0xc3221a;
const CAGE_BOWL_INNER_COLOR = 0x4a100c;
const CAGE_BRANCH_COLOR = 0x6b4a2a;

const EMERGENCY_RED = { r: 1.0, g: 0.141, b: 0.086 } as const;
const EMERGENCY_AMBER = { r: 1.0, g: 0.788, b: 0.541 } as const;

const HALO_TEX_SIZE = 32;
const HALO_POINT_SIZE_UNITS = 58;
const HALO_BASE_GAIN = 0.55;

interface PartTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly rz?: number;
}

function normalizeGeometry(source: THREE.BufferGeometry, keepUv: boolean): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  if (geo !== source) source.dispose();
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  if (!keepUv) geo.deleteAttribute('uv');
  return geo;
}

function transformGeometry(geo: THREE.BufferGeometry, t: PartTransform): THREE.BufferGeometry {
  if (t.rx) geo.rotateX(t.rx);
  if (t.ry) geo.rotateY(t.ry);
  if (t.rz) geo.rotateZ(t.rz);
  if (t.x !== 0 || t.y !== 0 || t.z !== 0) geo.translate(t.x, t.y, t.z);
  return geo;
}

/** Collects static primitives with per-vertex colour into a single merged buffer geometry. */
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

  cone(r: number, h: number, segs: number, color: number, t: PartTransform): this {
    return this.add(new THREE.ConeGeometry(r, h, segs), color, t);
  }

  merge(): THREE.BufferGeometry | null {
    if (this.pieces.length === 0) return null;
    const merged = mergeGeometries(this.pieces, false);
    for (const piece of this.pieces) piece.dispose();
    this.pieces.length = 0;
    if (!merged) throw new Error('Failed to merge scenery geometry');
    merged.computeBoundingSphere();
    return merged;
  }
}

/** A mine lamp's level at a server tick: the failure that reaches it while one runs, else its own cycle (`mine-lights.ts`). */
function mineLampLevel(index: number, lamp: BaseLampDef, tick: number, mine: MineFailureView | null): number {
  if (mine) {
    const failed = mineLampFailureLevel(mine, tick - mine.startTick, lamp, index);
    if (failed !== null) return failed;
  }
  return mineLampCycle(index, tick / TICK_RATE);
}

/**
 * Deterministic lamp colour and halo intensity at `seconds` for powered and blackout states. A mine lamp (`failing`) takes
 * its level from `level`: its own cycle, or the failure that reaches it (`mine-lights.ts`).
 */
export function computeLampColor(
  lamp: Pick<BaseLampDef, 'color' | 'flicker' | 'emergency' | 'phase'>,
  seconds: number,
  powered: boolean,
  out: LampRgb,
  level = 1,
): LampRgb {
  const baseR = ((lamp.color >> 16) & 0xff) / 255;
  const baseG = ((lamp.color >> 8) & 0xff) / 255;
  const baseB = (lamp.color & 0xff) / 255;
  const ph = lamp.phase;

  if (!powered) {
    if (lamp.emergency === 'red') {
      const pulse = Math.sin(seconds * 5 + ph) > 0 ? 1 : 0.45;
      out.r = EMERGENCY_RED.r * pulse;
      out.g = EMERGENCY_RED.g * pulse;
      out.b = EMERGENCY_RED.b * pulse;
      out.halo = pulse;
      return out;
    }
    if (lamp.emergency === 'amber') {
      const pulse = 0.6 + 0.12 * Math.sin(seconds * 2 + ph);
      out.r = EMERGENCY_AMBER.r * pulse;
      out.g = EMERGENCY_AMBER.g * pulse;
      out.b = EMERGENCY_AMBER.b * pulse;
      out.halo = pulse * 0.75;
      return out;
    }
    out.r = baseR * 0.05;
    out.g = baseG * 0.05;
    out.b = baseB * 0.05;
    out.halo = 0;
    return out;
  }

  let v = 1;
  if (lamp.flicker === 'steady') {
    v = 0.96 + 0.04 * Math.sin(seconds * 2.3 + ph);
  } else if (lamp.flicker === 'flicker') {
    const n = Math.sin(seconds * 23 + ph) * Math.sin(seconds * 7.3 + ph * 2) + Math.sin(seconds * 1.9 + ph);
    v = n > -0.25 ? 1 : n > -0.6 ? 0.35 : 0.04;
  } else if (lamp.flicker === 'stutter') {
    const cycle = (((seconds + ph) % 5.5) + 5.5) % 5.5;
    v = cycle < 0.9 ? (Math.sin(seconds * 46 + ph) > 0 ? 1 : 0.05) : 1;
  } else {
    v = level;
  }

  const lit = 0.12 + 0.88 * v;
  out.r = baseR * lit;
  out.g = baseG * lit;
  out.b = baseB * lit;
  out.halo = v;
  return out;
}

/** Soft radial halo sprite texture built in memory (works identically with or without a DOM). */
function createHaloTexture(): THREE.DataTexture {
  const size = HALO_TEX_SIZE;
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
  const tex = new THREE.DataTexture(pixels, size, size);
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Paints one 512x384 preview sign tile scaled onto a cell of the packed sign atlas. */
function drawSignTile(
  g: CanvasRenderingContext2D,
  kind: BaseSignKind,
  title: string,
  subtitle: string,
  ox: number,
  oy: number,
): void {
  const sx = SIGN_TILE_W / 512;
  const sy = SIGN_TILE_H / 384;
  g.save();
  g.translate(ox, oy);
  g.scale(sx, sy);

  const redBar = kind === 'dog' || kind === 'shock' || kind === 'restricted';
  g.fillStyle = '#ffd023';
  g.fillRect(0, 0, 512, 384);
  g.strokeStyle = '#15150d';
  g.lineWidth = 14;
  g.strokeRect(14, 14, 484, 356);

  g.fillStyle = '#15150d';
  g.save();
  g.translate(256, 128);
  if (kind === 'radiation') {
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      const a = -PI / 2 + PI / 3 + i * 2.0944;
      g.arc(0, 0, 88, a - 0.5236, a + 0.5236);
      g.arc(0, 0, 27, a + 0.5236, a - 0.5236, true);
      g.fill();
    }
    g.beginPath();
    g.arc(0, 0, 17, 0, TAU);
    g.fill();
  } else if (kind === 'biohazard') {
    g.lineWidth = 15;
    for (let i = 0; i < 3; i++) {
      const a = -PI / 2 + i * 2.0944;
      g.beginPath();
      g.arc(Math.cos(a) * 44, Math.sin(a) * 44 + 8, 38, a + 0.55, a - 0.55 + TAU);
      g.stroke();
    }
    g.beginPath();
    g.arc(0, 8, 15, 0, TAU);
    g.fill();
  } else if (kind === 'minefield') {
    g.beginPath();
    g.arc(0, -12, 62, 0, TAU);
    g.fill();
    g.fillRect(-34, 34, 68, 40);
    g.fillStyle = '#ffd023';
    for (const q of [-1, 1] as const) {
      g.beginPath();
      g.arc(q * 25, -8, 17, 0, TAU);
      g.fill();
    }
    g.beginPath();
    g.moveTo(0, 12);
    g.lineTo(-9, 32);
    g.lineTo(9, 32);
    g.fill();
    for (let i = -1; i <= 1; i++) g.fillRect(i * 17 - 2, 46, 4, 28);
  } else if (kind === 'restricted') {
    g.fillStyle = '#b81f16';
    g.beginPath();
    g.arc(0, 4, 92, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(-62, -13, 124, 34);
  } else if (kind === 'shock') {
    const pts: readonly (readonly [number, number])[] = [
      [14, -92], [-50, 14], [-6, 14], [-20, 92], [52, -22], [8, -22], [40, -92],
    ];
    g.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
    g.closePath();
    g.fill();
  } else {
    const dogPts: readonly (readonly [number, number])[] = [
      [-96, -24], [-62, -52], [-40, -72], [-30, -46], [60, -40], [92, -78], [80, -20], [74, 70],
      [54, 70], [48, 18], [-14, 18], [-20, 70], [-40, 70], [-44, 4], [-66, -8], [-94, -6],
    ];
    g.beginPath();
    dogPts.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
    g.closePath();
    g.fill();
  }
  g.restore();

  if (redBar) {
    g.fillStyle = '#b81f16';
    g.fillRect(21, 240, 470, 123);
    g.fillStyle = '#ffffff';
  }
  g.textAlign = 'center';
  g.font = '700 62px "Saira Condensed", "Arial Narrow", Arial, sans-serif';
  g.fillText(title, 256, 302, 450);
  g.font = '600 34px Barlow, Arial, sans-serif';
  g.fillText(subtitle, 256, 346, 450);
  g.restore();
}

interface SignAtlasResult {
  readonly texture: THREE.CanvasTexture | null;
  readonly cols: number;
  readonly rows: number;
  readonly indexByKey: Map<string, number>;
}

function buildSignAtlas(signs: readonly BaseSignDef[]): SignAtlasResult {
  const indexByKey = new Map<string, number>();
  const unique: BaseSignDef[] = [];
  for (const s of signs) {
    const key = `${s.kind}|${s.title}|${s.subtitle}`;
    if (!indexByKey.has(key)) {
      indexByKey.set(key, unique.length);
      unique.push(s);
    }
  }
  const cols = Math.min(SIGN_ATLAS_COLS, Math.max(1, unique.length));
  const rows = Math.max(1, Math.ceil(unique.length / cols));
  if (typeof document === 'undefined' || unique.length === 0) {
    return { texture: null, cols, rows, indexByKey };
  }
  const canvas = document.createElement('canvas');
  canvas.width = cols * SIGN_TILE_W;
  canvas.height = rows * SIGN_TILE_H;
  const g = canvas.getContext('2d');
  if (!g) return { texture: null, cols, rows, indexByKey };
  for (let i = 0; i < unique.length; i++) {
    const s = unique[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    drawSignTile(g, s.kind, s.title, s.subtitle, col * SIGN_TILE_W, row * SIGN_TILE_H);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, cols, rows, indexByKey };
}

function cagePlaques(cage: BaseCageDef): BaseSignDef[] {
  const cos = Math.cos(cage.yaw);
  const sin = Math.sin(cage.yaw);
  const toWorld = (lx: number, lz: number): { x: number; z: number } => ({
    x: cage.x + lx * cos + lz * sin,
    z: cage.z - lx * sin + lz * cos,
  });
  const back = toWorld(0, -(cage.halfExtent + 1.4));
  const side = toWorld(cage.halfExtent + 1.4, 0);
  const y = cage.y + 108;
  return [
    {
      id: 'cage-plaque-back',
      kind: 'dog',
      title: 'CONTENÇÃO',
      subtitle: 'O cão que come branch fugiu',
      x: back.x,
      y,
      z: back.z,
      yaw: cage.yaw + PI,
      width: 96,
    },
    {
      id: 'cage-plaque-side',
      kind: 'dog',
      title: 'CONTENÇÃO',
      subtitle: 'O cão que come branch fugiu',
      x: side.x,
      y,
      z: side.z,
      yaw: cage.yaw + PI / 2,
      width: 96,
    },
  ];
}

function buildSignGeometries(
  signs: readonly BaseSignDef[],
  atlas: SignAtlasResult,
): { faces: THREE.BufferGeometry; frames: THREE.BufferGeometry } {
  const facePieces: THREE.BufferGeometry[] = [];
  const frameBuilder = new ColoredBuilder();
  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);

  for (const s of signs) {
    const h = s.width * SIGN_ASPECT;
    const key = `${s.kind}|${s.title}|${s.subtitle}`;
    const idx = atlas.indexByKey.get(key) ?? 0;
    const col = idx % atlas.cols;
    const row = Math.floor(idx / atlas.cols);
    const u0 = col / atlas.cols;
    const u1 = (col + 1) / atlas.cols;
    const vTop = 1 - row / atlas.rows;
    const vBot = 1 - (row + 1) / atlas.rows;

    euler.set(0, s.yaw, 0);
    quat.setFromEuler(euler);
    mat.compose(new THREE.Vector3(s.x, s.y, s.z), quat, one);

    const plane = normalizeGeometry(new THREE.PlaneGeometry(s.width, h), true);
    const uv = plane.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) > 0.5 ? u1 : u0, uv.getY(i) > 0.5 ? vTop : vBot);
    }
    plane.applyMatrix4(mat);
    facePieces.push(plane);

    // Backing steel plate sits 0.2..0.8 units behind the sign plane, staying clear of both sign face and wall.
    const backing = new THREE.BoxGeometry(s.width + 2.4, h + 2.4, 0.6);
    backing.translate(0, 0, -0.5);
    frameBuilder.addMatrix(backing, SIGN_FRAME_COLOR, mat);
  }

  const faces = mergeGeometries(facePieces, false);
  for (const p of facePieces) p.dispose();
  if (!faces) throw new Error('Failed to merge sign faces');
  faces.computeBoundingSphere();

  const frames = frameBuilder.merge();
  if (!frames) throw new Error('Failed to merge sign frames');
  return { faces, frames };
}

function lampGlowHeight(fixture: BaseLampDef['fixture']): number {
  if (fixture === 'lantern') return 9.0;
  if (fixture === 'bulkhead') return 1.2;
  return 2.2;
}

function buildLampHousingsGeometry(lamps: readonly BaseLampDef[]): THREE.BufferGeometry | null {
  const b = new ColoredBuilder();
  for (const l of lamps) {
    if (l.fixture === 'tube') {
      // Mounting rail sits cleanly above glow bar (y + 1.25 .. y + 2.55 vs glow y - 1.1 .. y + 1.1).
      b.box(l.width + 6, 1.3, l.depth + 4, HOUSING_STEEL_COLOR, { x: l.x, y: l.y + 1.9, z: l.z });
      if (l.width >= l.depth) {
        for (const s of [-1, 1] as const) {
          b.box(2.0, 2.2, l.depth + 2, HOUSING_STEEL_COLOR, { x: l.x + s * (l.width / 2 + 1.3), y: l.y, z: l.z });
        }
      } else {
        for (const s of [-1, 1] as const) {
          b.box(l.width + 2, 2.2, 2.0, HOUSING_STEEL_COLOR, { x: l.x, y: l.y, z: l.z + s * (l.depth / 2 + 1.3) });
        }
      }
    } else if (l.fixture === 'bulkhead') {
      b.box(l.width + 3, 0.9, l.depth + 3, HOUSING_STEEL_COLOR, { x: l.x, y: l.y + 1.15, z: l.z });
    } else {
      // Mine lantern suspended from ceiling: conduit stem, hexagonal shade and lower guard rim.
      b.cylinder(0.85, 0.85, 4.4, 6, LANTERN_SHADE_COLOR, { x: l.x, y: l.y + 8.6, z: l.z });
      b.cone(8.8, 4.8, 6, LANTERN_SHADE_COLOR, { x: l.x, y: l.y + 7.2, z: l.z });
      b.box(l.width + 1.6, 1.1, l.depth + 1.6, LANTERN_SHADE_COLOR, { x: l.x, y: l.y - 5.25, z: l.z });
    }
  }
  return b.merge();
}

function buildCageGeometries(cage: BaseCageDef): { steel: THREE.BufferGeometry; props: THREE.BufferGeometry } {
  const steel = new ColoredBuilder();
  const props = new ColoredBuilder();
  const rootMat = new THREE.Matrix4().compose(
    new THREE.Vector3(cage.x, cage.y, cage.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, cage.yaw, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const localMat = (
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): THREE.Matrix4 =>
    new THREE.Matrix4()
      .compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1),
      )
      .premultiply(rootMat);

  const rBar = cage.halfExtent - 4; // 92 when halfExtent is 96
  const barTop = cage.height - 8; // 144

  // Four walls of vertical bars; front (+z, e=0) middle four bars are snapped and bent outward.
  for (let e = 0; e < 4; e++) {
    const a = (e * PI) / 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    for (let i = 0; i < 9; i++) {
      const u = -88 + i * 22;
      const bx = ca * u + sa * rBar;
      const bz = -sa * u + ca * rBar;
      const broken = e === 0 && i > 2 && i < 7;
      if (broken) {
        steel.addMatrix(
          new THREE.CylinderGeometry(3, 3, 66, 8),
          CAGE_STEEL_COLOR,
          localMat(bx, 34, bz + 12, 0.72, 0, (i - 4.5) * 0.28),
        );
        steel.addMatrix(
          new THREE.CylinderGeometry(3, 3, 20, 8),
          CAGE_STEEL_COLOR,
          localMat(bx, barTop - 10, bz + 3, 0.28, 0, (i - 4.5) * 0.12),
        );
      } else {
        steel.addMatrix(
          new THREE.CylinderGeometry(3, 3, barTop - 8.4, 8),
          CAGE_STEEL_COLOR,
          localMat(bx, 8.2 + (barTop - 8.4) / 2, bz),
        );
      }
    }
  }

  // Top and bottom square rails; east/west rails stop 0.2 units shy of north/south inner faces (zero coplanar corners).
  for (const h of [4, cage.height - 4] as const) {
    for (const s of [-1, 1] as const) {
      steel.addMatrix(new THREE.BoxGeometry(cage.halfExtent * 2, 8, 8), CAGE_STEEL_COLOR, localMat(0, h, s * rBar));
      steel.addMatrix(
        new THREE.BoxGeometry(8, 8, cage.halfExtent * 2 - 16.4),
        CAGE_STEEL_COLOR,
        localMat(s * rBar, h, 0),
      );
    }
  }

  // Broken restraint chain trailing out across the floor (all links rest cleanly above y = 0).
  for (let i = 0; i < 14; i++) {
    const flat = i % 2 === 1;
    steel.addMatrix(
      new THREE.TorusGeometry(5, 1.4, 6, 10),
      CAGE_STEEL_COLOR,
      localMat(10 + i * 7, flat ? 1.5 : 3.4, -8 + Math.sin(i) * 6, flat ? PI / 2 : PI / 2 - 0.35, 0, i),
    );
  }

  // Red dog bowl and scattered chewed branches inside the cage.
  props.addMatrix(new THREE.CylinderGeometry(16, 12, 8.4, 16), CAGE_BOWL_COLOR, localMat(-30, 4.2, -30));
  props.addMatrix(new THREE.CylinderGeometry(13.2, 10, 0.6, 16), CAGE_BOWL_INNER_COLOR, localMat(-30, 8.75, -30));
  for (let i = 0; i < 9; i++) {
    props.addMatrix(
      new THREE.CylinderGeometry(1.5, 2.6, 34 + i * 3, 6),
      CAGE_BRANCH_COLOR,
      localMat(-50 + i * 11, 2.6, 30 + Math.cos(i * 3) * 20, PI / 2, 0, i * 1.3),
    );
  }

  const steelGeo = steel.merge();
  const propsGeo = props.merge();
  if (!steelGeo || !propsGeo) throw new Error('Failed to merge S4 cage geometry');
  return { steel: steelGeo, props: propsGeo };
}

/**
 * Base Militar static scenery: Portuguese warning signs (single packed atlas), ceiling lamps across corridors, vents,
 * rooms, underground levels and mine (instanced glow meshes, halos and high-tier nearby lights),
 * and the broken dog containment cage on S4.
 */
export class SceneryView {
  readonly group = new THREE.Group();
  private readonly lamps: readonly BaseLampDef[];
  private readonly lampGlowMesh: THREE.InstancedMesh | null = null;
  private readonly signMaterial: THREE.MeshStandardMaterial | null = null;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  private halosEnabled: boolean;
  private haloPoints: THREE.Points | null = null;
  private haloGeometry: THREE.BufferGeometry | null = null;
  private haloMaterial: THREE.PointsMaterial | null = null;
  private haloTexture: THREE.DataTexture | null = null;
  private haloColorAttr: THREE.BufferAttribute | null = null;
  private lampLights: LampLights | null = null;
  private readonly boxes: readonly Box[];
  private readonly floors: readonly { y: number }[];

  private readonly scratchRgb: LampRgb = { r: 1, g: 1, b: 1, halo: 1 };
  private readonly scratchColor = new THREE.Color();
  private lastTick = 0;
  private lastPowered = true;
  private lastMine: MineFailureView | null = null;
  private disposed = false;

  constructor(places: SceneryPlaces, profile: QualityProfile = QUALITY[DEFAULT_QUALITY], boxes: readonly Box[] = [], floors: readonly { y: number }[] = []) {
    this.group.name = 'base-scenery';
    this.halosEnabled = profile.neonWash;
    this.lamps = places.lamps ?? [];
    this.boxes = boxes;
    this.floors = floors;
    if (this.lamps.length > 0 && profile.lampLights > 0) this.buildLights(profile.lampLights);

    const allSigns: BaseSignDef[] = [...(places.signs ?? [])];
    if (places.cage) allSigns.push(...cagePlaques(places.cage));

    if (allSigns.length > 0) {
      const atlas = buildSignAtlas(allSigns);
      if (atlas.texture) this.ownedTextures.push(atlas.texture);
      const { faces, frames } = buildSignGeometries(allSigns, atlas);
      this.ownedGeometries.push(faces, frames);

      const signMat = new THREE.MeshStandardMaterial({
        ...(atlas.texture ? { map: atlas.texture, emissiveMap: atlas.texture } : { color: 0xffd023 }),
        emissive: 0xffffff,
        emissiveIntensity: SIGN_EMISSIVE_POWERED,
        roughness: 0.6,
      });
      const frameMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.45,
        roughness: 0.65,
      });
      this.ownedMaterials.push(signMat, frameMat);
      this.signMaterial = signMat;

      const signMesh = new THREE.Mesh(faces, signMat);
      signMesh.name = 'scenery-signs';
      const frameMesh = new THREE.Mesh(frames, frameMat);
      frameMesh.name = 'scenery-sign-frames';
      this.group.add(signMesh, frameMesh);
    }

    if (this.lamps.length > 0) {
      const housingsGeo = buildLampHousingsGeometry(this.lamps);
      if (housingsGeo) {
        this.ownedGeometries.push(housingsGeo);
        const housingMat = new THREE.MeshStandardMaterial({
          vertexColors: true,
          metalness: 0.45,
          roughness: 0.6,
        });
        this.ownedMaterials.push(housingMat);
        const housingMesh = new THREE.Mesh(housingsGeo, housingMat);
        housingMesh.name = 'scenery-lamp-housings';
        this.group.add(housingMesh);
      }

      const glowGeo = new THREE.BoxGeometry(1, 1, 1);
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.ownedGeometries.push(glowGeo);
      this.ownedMaterials.push(glowMat);
      const glowMesh = new THREE.InstancedMesh(glowGeo, glowMat, this.lamps.length);
      glowMesh.name = 'scenery-lamp-glows';

      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const p = new THREE.Vector3();
      const s = new THREE.Vector3();
      const c = new THREE.Color();
      for (let i = 0; i < this.lamps.length; i++) {
        const l = this.lamps[i];
        p.set(l.x, l.y, l.z);
        s.set(l.width, lampGlowHeight(l.fixture), l.depth);
        m.compose(p, q, s);
        glowMesh.setMatrixAt(i, m);
        c.setHex(l.color);
        glowMesh.setColorAt(i, c);
      }
      glowMesh.instanceMatrix.needsUpdate = true;
      if (glowMesh.instanceColor) {
        glowMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        glowMesh.instanceColor.needsUpdate = true;
      }
      this.lampGlowMesh = glowMesh;
      this.group.add(glowMesh);

      if (this.halosEnabled) this.buildHalos();
      this.update(0, true);
    }

    if (places.cage) {
      const { steel, props } = buildCageGeometries(places.cage);
      this.ownedGeometries.push(steel, props);
      const steelMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.65,
        roughness: 0.4,
      });
      const propsMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.15,
        roughness: 0.8,
      });
      this.ownedMaterials.push(steelMat, propsMat);
      const steelMesh = new THREE.Mesh(steel, steelMat);
      steelMesh.name = 'scenery-cage-steel';
      steelMesh.castShadow = true;
      steelMesh.receiveShadow = true;
      const propsMesh = new THREE.Mesh(props, propsMat);
      propsMesh.name = 'scenery-cage-props';
      propsMesh.castShadow = true;
      propsMesh.receiveShadow = true;
      this.group.add(steelMesh, propsMesh);
    }
  }

  private buildHalos(): void {
    if (this.haloPoints || this.lamps.length === 0) return;
    const count = this.lamps.length;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const l = this.lamps[i];
      const drop = l.fixture === 'bulkhead' ? 2 : 4;
      positions[i * 3] = l.x;
      positions[i * 3 + 1] = l.y - drop;
      positions[i * 3 + 2] = l.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const colorAttr = new THREE.BufferAttribute(colors, 3);
    colorAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('color', colorAttr);
    geo.computeBoundingSphere();

    const tex = createHaloTexture();
    const mat = new THREE.PointsMaterial({
      map: tex,
      size: HALO_POINT_SIZE_UNITS,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.name = 'scenery-lamp-halos';

    this.haloGeometry = geo;
    this.haloMaterial = mat;
    this.haloTexture = tex;
    this.haloColorAttr = colorAttr;
    this.haloPoints = pts;
    this.group.add(pts);
  }

  private dropHalos(): void {
    if (!this.haloPoints) return;
    this.haloPoints.removeFromParent();
    this.haloGeometry?.dispose();
    this.haloMaterial?.dispose();
    this.haloTexture?.dispose();
    this.haloPoints = null;
    this.haloGeometry = null;
    this.haloMaterial = null;
    this.haloTexture = null;
    this.haloColorAttr = null;
  }

  private buildLights(count: number): void {
    this.lampLights = new LampLights(this.lamps, this.boxes, count, this.floors);
    this.group.add(this.lampLights.group);
  }

  /** The camera is sampled a few times per second; the six physical lights ease between selected lamps each frame. */
  updateLights(dt: number, eye: Vec3): void {
    this.lampLights?.update(dt, eye);
  }

  /** Gates lamp halo points at the source on `profile.neonWash` (high & low only, never built on performance). */
  setQuality(profile: QualityProfile): void {
    if (this.disposed) return;
    this.halosEnabled = profile.neonWash;
    if (profile.lampLights === 0) {
      this.lampLights?.dispose();
      this.lampLights = null;
    } else if (!this.lampLights && this.lamps.length > 0) {
      this.buildLights(profile.lampLights);
      this.update(this.lastTick, this.lastPowered, this.lastMine);
    }
    if (!this.halosEnabled) {
      this.dropHalos();
    } else if (this.lamps.length > 0 && !this.haloPoints) {
      this.buildHalos();
      this.update(this.lastTick, this.lastPowered, this.lastMine);
    }
  }

  /**
   * Updates lamp flicker, mine wiring dropouts, blackout dimming and red/amber emergency glow in place. `mine` is the
   * failure of the mine's lamps on the server clock, or null while none runs.
   */
  update(tick: number, powered = true, mine: MineFailureView | null = null): void {
    if (this.disposed) return;
    this.lastTick = tick;
    this.lastPowered = powered;
    this.lastMine = mine;

    if (this.signMaterial) {
      const target = powered ? SIGN_EMISSIVE_POWERED : SIGN_EMISSIVE_BLACKOUT;
      if (this.signMaterial.emissiveIntensity !== target) this.signMaterial.emissiveIntensity = target;
    }

    if (!this.lampGlowMesh) return;
    const seconds = tick / TICK_RATE;
    const haloArr = this.haloColorAttr ? (this.haloColorAttr.array as Float32Array) : null;

    for (let i = 0; i < this.lamps.length; i++) {
      const lamp = this.lamps[i];
      const level = lamp.flicker === 'failing' ? mineLampLevel(i, lamp, tick, mine) : 1;
      const rgb = computeLampColor(lamp, seconds, powered, this.scratchRgb, level);
      this.lampLights?.setState(i, rgb);
      this.scratchColor.setRGB(rgb.r, rgb.g, rgb.b);
      this.lampGlowMesh.setColorAt(i, this.scratchColor);
      if (haloArr) {
        const g = rgb.halo * HALO_BASE_GAIN;
        haloArr[i * 3] = rgb.r * g;
        haloArr[i * 3 + 1] = rgb.g * g;
        haloArr[i * 3 + 2] = rgb.b * g;
      }
    }
    if (this.lampGlowMesh.instanceColor) this.lampGlowMesh.instanceColor.needsUpdate = true;
    if (this.haloColorAttr) this.haloColorAttr.needsUpdate = true;
  }

  /** Disposes every geometry, material and texture once (idempotent). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.dropHalos();
    this.lampLights?.dispose();
    this.lampLights = null;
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
