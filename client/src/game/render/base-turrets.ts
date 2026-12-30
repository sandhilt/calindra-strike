import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  TURRET_AIM_HEIGHT_UNITS,
  TURRET_ARM_TICKS,
  TURRET_FIRE_COOLDOWN_TICKS,
  TURRET_HEAT_MAX,
  TURRET_IDLE_PITCH_RAD,
  TURRET_SMOKE_HEAT,
  type CrashBounds,
  type TurretConsoleDef,
  type TurretConsoleState,
  type TurretDef,
  type TurretSide,
  type TurretState,
  type TurretsState,
  type Vec3,
} from '@calindra-strike/shared';
import { DENSE_SHADE_DARK, DENSE_SHADE_LIT, type DenseEye, type DenseSource } from './dense-smoke.ts';
import { DenseSmoke } from './dense-smoke-view.ts';
import type { SmokeLook } from './prop-motion.ts';
import { DEFAULT_QUALITY, QUALITY, type QualityProfile } from './quality.ts';

/** Head pivot height above the turret mounting floor (world units, matches preview and `TurretDef.y`). */
export const TURRET_HEAD_HEIGHT_UNITS = 42;

/** Console placement with an optional facing override; defaults to inward into the reactor/lab room. */
export interface TurretConsolePlacement extends TurretConsoleDef {
  readonly yaw?: number;
}

const STEEL_DARK_COLOR = 0x343b3f;
const STEEL_INDUSTRIAL_COLOR = 0x7d8689;
const TURRET_ARMOR_COLOR = 0x616a5c;
const GUNMETAL_DARK_COLOR = 0x262b30;
const AMMO_BOX_COLOR = 0x455139;
const BRASS_AMMO_COLOR = 0xcca246;
const HAZARD_YELLOW_COLOR = 0xe2b220;

const CONSOLE_BODY_COLOR = 0x39443f;
const CONSOLE_DARK_COLOR = 0x151a19;
const CONSOLE_STEEL_COLOR = 0x9aa4a0;
const CONSOLE_KEY_COLOR = 0xc9cfc6;
const CONSOLE_RED_COLOR = 0xc4241a;
const CONSOLE_ANTENNA_COLOR = 0x59645f;

const EYE_LIVE_COLOR = 0xff3426;
const EYE_COOLING_BRIGHT = 0xff8a1e;
const EYE_COOLING_DIM = 0x4a1e06;
const EYE_READY_COLOR = 0xffb52e;
const EYE_OFF_COLOR = 0x2b2e2f;

const MUZZLE_FLASH_COLOR = 0xfff0a8;
const MUZZLE_FLASH_SECONDS = 0.045;
const CONSOLE_HOT_SECONDS = 0.6;
const LEVER_OFF_RAD = 1.35;
const LEVER_ON_RAD = 2.95;
const LEVER_RATE = 9;

const LAMP_OFF_COLOR = 0x111514;
const LAMP_LIVE_COLOR = 0x18e07a;
const LAMP_FIRING_COLOR = 0xffffff;
const LAMP_ARM_ON_COLOR = 0xffb300;
const LAMP_ARM_OFF_COLOR = 0x4a3000;
const LAMP_STANDBY_COLOR = 0x7a120b;
const LAMP_JAM_ON_COLOR = 0xff3426;
const LAMP_JAM_OFF_COLOR = 0x5c110a;
const LAMP_JAM_READY_COLOR = 0xffb300;

const BEACON_OFF_COLOR = 0x1a0807;
const BEACON_STANDBY_COLOR = 0x401512;
const BEACON_ARM_ON_COLOR = 0xffb300;
const BEACON_ARM_OFF_COLOR = 0x3b2600;
const BEACON_LIVE_COLOR = 0xff2a1c;

const SCREEN_OFF_COLOR = 0x33120e;
const SCREEN_STANDBY_COLOR = 0x1e2c27;
const SCREEN_ARM_COLOR = 0x3d300d;
const SCREEN_LIVE_COLOR = 0x113626;

const BARREL_OFFSET_X = 5.2;
const BARREL_OFFSET_Y = 1.5;
const MUZZLE_FLASH_Z = -62.2;

const MUZZLE_REACH_UNITS = 62;
const FAN_COLOR = 0xff4b30;
const FAN_OPACITY = 0.1;
const FAN_Y_UNITS = 3;
/** Two fans can cross, so each lies a little above the one before (units). */
const FAN_STEP_UNITS = 0.4;
const FAN_SEGMENTS = 20;

const TURRET_SMOKE_BASE_SIZE = 32;
const TURRET_SMOKE_RADIUS = 11;
const TURRET_SMOKE_LOOK: SmokeLook = { rise: 95, maxAlpha: 0.62 };
const TURRET_SMOKE_DARK = 0.19;
const TURRET_SMOKE_LIT = 0.42;

const FAR_EYE: DenseEye = { x: 1e6, y: 1e6, z: 1e6 };

interface PartTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly rz?: number;
}

interface TurretRig {
  readonly def: TurretDef;
  readonly root: THREE.Group;
  readonly head: THREE.Group;
  readonly eyeMaterial: THREE.MeshBasicMaterial;
  readonly flash: THREE.Mesh;
  readonly smokeSource: { x: number; y: number; z: number; radius: number };
  smoke: DenseSmoke | null;
  lastYaw: number;
  lastPitch: number;
  lastCooldown: number;
  lastEyeHex: number;
  flashLeft: number;
  hotLeft: number;
  barrelSign: -1 | 1;
}

/** One round of a turret, from the mouth of its barrels to the chest of the player whose feet are given. */
export function turretRound(turret: TurretDef, feet: Vec3): { readonly muzzle: Vec3; readonly end: Vec3 } {
  const end = { x: feet.x, y: feet.y + TURRET_AIM_HEIGHT_UNITS, z: feet.z };
  const [dx, dy, dz] = [end.x - turret.x, end.y - turret.y, end.z - turret.z];
  const share = MUZZLE_REACH_UNITS / Math.max(MUZZLE_REACH_UNITS, Math.hypot(dx, dy, dz));
  return { muzzle: { x: turret.x + dx * share, y: turret.y + dy * share, z: turret.z + dz * share }, end };
}

/** The ground a turret covers: a fan of its firing arc and range, flat, with its point under the turret. */
function buildFan({ homeYaw, halfArc, range }: TurretDef): THREE.BufferGeometry {
  const points = [0, 0, 0];
  const faces: number[] = [];
  for (let i = 0; i <= FAN_SEGMENTS; i++) {
    const yaw = homeYaw - halfArc + (2 * halfArc * i) / FAN_SEGMENTS;
    points.push(-Math.sin(yaw) * range, 0, -Math.cos(yaw) * range);
    if (i > 0) faces.push(0, i, i + 1);
  }
  const fan = new THREE.BufferGeometry();
  fan.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  fan.setIndex(faces);
  return fan;
}

/** The zombies the console radar may show, as [x, z] each: the `tr` rows of a snapshot. */
export type RadarBlips = readonly (readonly [x: number, z: number])[];

const NO_BLIPS: RadarBlips = [];

/** A viewer stands near enough to read the screen. */
function viewerNear(def: TurretConsolePlacement, eye: DenseEye): boolean {
  return Math.hypot(eye.x - def.x, eye.z - def.z) <= VIEW_NEAR_UNITS;
}

/** The radar repaints at most this often, and only while a viewer stands at the console (tuning values, seconds and units). */
const RADAR_REPAINT_SECONDS = 0.2;
const VIEW_NEAR_UNITS = 260;

/** What the radar draws: the zombies the turrets could engage (null while off), the turrets and the walled footprint. */
interface RadarFrame {
  blips: readonly (readonly [x: number, z: number])[] | null;
  seconds: number;
  bounds: CrashBounds;
  turrets: readonly TurretDef[];
}

interface ConsoleRig {
  readonly def: TurretConsolePlacement;
  readonly root: THREE.Group;
  readonly lever: THREE.Group;
  readonly turretIndices: readonly number[];
  readonly lamps: readonly THREE.MeshBasicMaterial[];
  readonly lastLampHex: number[];
  readonly beacon: THREE.MeshBasicMaterial;
  readonly screenMat: THREE.MeshBasicMaterial;
  readonly screenCanvas: HTMLCanvasElement | null;
  readonly screenContext: CanvasRenderingContext2D | null;
  readonly screenTexture: THREE.CanvasTexture | null;
  leverAngle: number;
  lastBeaconHex: number;
  /** Seconds since the screen was last painted, which paces the radar sweep. */
  paintClock: number;
  readonly lastScreenSig: number[];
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

  merge(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.pieces, false);
    for (const piece of this.pieces) piece.dispose();
    this.pieces.length = 0;
    if (!merged) throw new Error('Failed to merge turret geometry');
    merged.computeBoundingSphere();
    return merged;
  }
}

/** Chamfered slab whose bevel stays inside `(w, h, d)`. */
function beveledBox(w: number, h: number, d: number, bevel: number): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.2, h * 0.2, d * 0.2);
  const hw = w / 2 - b;
  const hh = h / 2 - b;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();
  const depth = Math.max(0.1, d - b * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
    curveSegments: 1,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Tileable diagonal hazard stripes in white and charcoal so material tint supplies the yellow. */
function createHazardTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#171717';
  for (let offset = -64; offset <= 64; offset += 32) {
    g.beginPath();
    g.moveTo(offset, 0);
    g.lineTo(offset + 14, 0);
    g.lineTo(offset + 78, 64);
    g.lineTo(offset + 64, 64);
    g.closePath();
    g.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 1);
  return texture;
}

function createConsoleNameplateTexture(side: TurretSide): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 340;
  canvas.height = 120;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.fillStyle = '#dfe4dc';
  c.fillRect(0, 0, 340, 120);
  c.strokeStyle = '#1b211e';
  c.lineWidth = 6;
  c.strokeRect(8, 8, 324, 104);
  c.fillStyle = '#1b211e';
  c.textAlign = 'center';
  c.font = '700 46px "Saira Condensed", Barlow, Arial, sans-serif';
  c.fillText('TORRETAS', 170, 56);
  c.fillText(side === 'east' ? 'LESTE' : 'OESTE', 170, 100);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildTurretBaseMetal(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  const up = new THREE.Vector3(0, 1, 0);
  const scaleOne = new THREE.Vector3(1, 1, 1);

  // Floor mounting collar and 3 splayed armored tripod legs (feet sit flush at y = 0).
  b.cylinder(11.5, 13.5, 4, 12, STEEL_DARK_COLOR, { x: 0, y: 2, z: 0 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    b.cylinder(5.5, 6.8, 2.5, 8, STEEL_DARK_COLOR, { x: ca * 22, y: 1.25, z: sa * 22 });
    // Anchor bolt embeds inside foot pad (y = 0.2..3.4) so its bottom never shares y = 0 with the dark pad.
    b.cylinder(0.9, 0.9, 3.2, 6, STEEL_INDUSTRIAL_COLOR, { x: ca * 24.5, y: 1.8, z: sa * 24.5 });

    const legVec = new THREE.Vector3(ca * (9 - 22), 26 - 2.5, sa * (9 - 22));
    const legQuat = new THREE.Quaternion().setFromUnitVectors(up, legVec.clone().normalize());
    const legMat = new THREE.Matrix4().compose(new THREE.Vector3(ca * 15.5, 14.25, sa * 15.5), legQuat, scaleOne);
    b.addMatrix(new THREE.CylinderGeometry(2.6, 3.6, legVec.length(), 8), STEEL_DARK_COLOR, legMat);

    const braceVec = new THREE.Vector3(ca * -14, 11, sa * -14);
    const braceQuat = new THREE.Quaternion().setFromUnitVectors(up, braceVec.clone().normalize());
    const braceMat = new THREE.Matrix4().compose(new THREE.Vector3(ca * 11, 7.5, sa * 11), braceQuat, scaleOne);
    b.addMatrix(new THREE.CylinderGeometry(1.3, 1.3, 16, 6), STEEL_INDUSTRIAL_COLOR, braceMat);
  }

  // Central hydraulic pedestal column and azimuth bearing ring.
  b.cylinder(9.5, 11.5, 28, 14, STEEL_DARK_COLOR, { x: 0, y: 16, z: 0 });
  b.cylinder(12.2, 12.6, 4.5, 16, STEEL_INDUSTRIAL_COLOR, { x: 0, y: 32, z: 0 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    b.cylinder(0.75, 0.75, 1.4, 6, STEEL_INDUSTRIAL_COLOR, {
      x: Math.cos(a) * 11.2,
      y: 34.55,
      z: Math.sin(a) * 11.2,
    });
  }

  // U-shaped trunnion yoke rising to y = 42.
  b.add(beveledBox(24, 3.6, 14, 0.8), STEEL_DARK_COLOR, { x: 0, y: 35.8, z: 0 });
  for (const s of [-1, 1] as const) {
    b.add(beveledBox(3.4, 9.5, 11, 0.7), STEEL_DARK_COLOR, { x: s * 11.5, y: 40.5, z: 0 });
    b.cylinder(2.6, 2.6, 4.4, 10, STEEL_INDUSTRIAL_COLOR, { x: s * 11.5, y: 42, z: 0, rz: Math.PI / 2 });
  }

  return b.merge();
}

function buildTurretBaseHazard(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(10.6, 10.6, 4.4, 14);
  geo.translate(0, 27.5, 0);
  geo.computeBoundingSphere();
  return geo;
}

function buildTurretHeadMetal(): THREE.BufferGeometry {
  const b = new ColoredBuilder();

  // Main armored receiver housing, sloped front glacis and rear counterweight (looks along -z).
  b.add(beveledBox(21, 17, 30, 1.8), TURRET_ARMOR_COLOR, { x: 0, y: 0.5, z: -2 });
  b.add(beveledBox(17, 13, 10, 1.5), TURRET_ARMOR_COLOR, { x: 0, y: 0, z: -17.5 });
  b.add(beveledBox(18, 12, 11, 1.2), TURRET_ARMOR_COLOR, { x: 0, y: 1, z: 14.5 });

  for (const s of [-1, 1] as const) {
    b.add(beveledBox(1.8, 11, 18, 0.4), STEEL_INDUSTRIAL_COLOR, { x: s * 11.2, y: 0.5, z: -1 });
  }

  // Rear heatsink fins.
  for (let i = -3; i <= 3; i++) {
    b.box(1.0, 9.5, 3.2, GUNMETAL_DARK_COLOR, { x: i * 2.3, y: 1, z: 20.8 });
  }

  // Twin heavy barrels with jackets, cooling rings and slotted muzzle brakes (end at z = -59.0).
  for (const s of [-1, 1] as const) {
    const bx = s * BARREL_OFFSET_X;
    const by = BARREL_OFFSET_Y;
    b.cylinder(3.2, 3.6, 6, 10, STEEL_INDUSTRIAL_COLOR, { x: bx, y: by, z: -21, rx: Math.PI / 2 });
    b.cylinder(2.7, 2.8, 18, 10, GUNMETAL_DARK_COLOR, { x: bx, y: by, z: -31, rx: Math.PI / 2 });
    for (let rz = -25; rz >= -38; rz -= 4.2) {
      b.cylinder(3.05, 3.05, 1.1, 10, STEEL_INDUSTRIAL_COLOR, { x: bx, y: by, z: rz, rx: Math.PI / 2 });
    }
    b.cylinder(1.75, 2.0, 15, 10, GUNMETAL_DARK_COLOR, { x: bx, y: by, z: -46, rx: Math.PI / 2 });
    b.cylinder(2.6, 2.3, 6.2, 8, GUNMETAL_DARK_COLOR, { x: bx, y: by, z: -55.9, rx: Math.PI / 2 });
    b.cylinder(2.85, 2.85, 1.2, 8, STEEL_INDUSTRIAL_COLOR, { x: bx, y: by, z: -53.2, rx: Math.PI / 2 });
    b.cylinder(2.85, 2.85, 1.2, 8, STEEL_INDUSTRIAL_COLOR, { x: bx, y: by, z: -58.3, rx: Math.PI / 2 });
  }

  // Twin-barrel stabilizer bridge and recoil rod.
  b.add(beveledBox(14.5, 4.4, 3.0, 0.5), STEEL_INDUSTRIAL_COLOR, { x: 0, y: 1.5, z: -39 });
  b.cylinder(1.1, 1.1, 19, 8, STEEL_INDUSTRIAL_COLOR, { x: 0, y: -2.5, z: -30, rx: Math.PI / 2 });

  // Left-flank olive ammo box and lid clasps.
  b.add(beveledBox(4.5, 2.2, 12, 0.3), STEEL_INDUSTRIAL_COLOR, { x: -13.2, y: -5.5, z: -1 });
  b.add(beveledBox(11, 14, 17, 1.0), AMMO_BOX_COLOR, { x: -17.5, y: -1.5, z: -1 });
  b.box(1.2, 3.2, 2.4, GUNMETAL_DARK_COLOR, { x: -23.1, y: 2.5, z: -5.5 });
  b.box(1.2, 3.2, 2.4, GUNMETAL_DARK_COLOR, { x: -23.1, y: 2.5, z: 3.5 });

  // Linked brass cartridge belt arching from ammo box into the receiver feed port.
  const beltCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-17.5, 5.2, -3.5),
    new THREE.Vector3(-16.2, 9.2, -4.5),
    new THREE.Vector3(-13.2, 8.6, -5.0),
    new THREE.Vector3(-10.5, 4.2, -5.0),
  ]);
  const binorm = new THREE.Vector3(0, 0, 1);
  const beltCount = 11;
  for (let i = 0; i < beltCount; i++) {
    const u = i / (beltCount - 1);
    const pt = beltCurve.getPoint(u);
    const tan = beltCurve.getTangent(u);
    const norm = new THREE.Vector3().crossVectors(tan, binorm).normalize();
    const basis = new THREE.Matrix4().makeBasis(tan, norm, binorm).setPosition(pt);
    const shell = new THREE.CylinderGeometry(0.45, 0.52, 4.2, 6);
    shell.rotateX(Math.PI / 2);
    b.addMatrix(shell, BRASS_AMMO_COLOR, basis);
    b.addMatrix(new THREE.BoxGeometry(1.0, 0.7, 2.0), GUNMETAL_DARK_COLOR, basis);
  }

  // Top optical sensor pod, sun hood, recessed lens bezel and laser rangefinder aperture.
  b.add(beveledBox(11.5, 8.5, 13, 1.1), TURRET_ARMOR_COLOR, { x: 0, y: 12.2, z: -8.5 });
  b.add(beveledBox(12.2, 1.6, 5.2, 0.3), GUNMETAL_DARK_COLOR, { x: 0, y: 16.4, z: -14.8 });
  b.add(new THREE.TorusGeometry(3.4, 0.75, 6, 14), STEEL_INDUSTRIAL_COLOR, { x: 0, y: 12.2, z: -15.0 });
  b.cylinder(1.15, 1.15, 2.2, 8, GUNMETAL_DARK_COLOR, { x: 3.8, y: 12.2, z: -15.2, rx: Math.PI / 2 });

  return b.merge();
}

function buildTurretEyeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(3.1, 12, 10);
  geo.scale(1, 1, 0.55);
  geo.computeBoundingSphere();
  return geo;
}

/** Star-shaped muzzle flash pointing forward along -z, merged into one geometry. */
function buildMuzzleFlashGeometry(): THREE.BufferGeometry {
  const core = normalizeGeometry(new THREE.SphereGeometry(4.2, 8, 6), false);
  core.scale(1, 1, 1.8);
  const hSpike = normalizeGeometry(new THREE.ConeGeometry(2.6, 13, 5), false);
  hSpike.rotateZ(Math.PI / 2);
  const hSpike2 = normalizeGeometry(new THREE.ConeGeometry(2.6, 13, 5), false);
  hSpike2.rotateZ(-Math.PI / 2);
  const vSpike = normalizeGeometry(new THREE.ConeGeometry(2.6, 13, 5), false);
  const vSpike2 = normalizeGeometry(new THREE.ConeGeometry(2.6, 13, 5), false);
  vSpike2.rotateX(Math.PI);
  const pieces = [core, hSpike, hSpike2, vSpike, vSpike2];
  const merged = mergeGeometries(pieces, false);
  for (const p of pieces) p.dispose();
  if (!merged) throw new Error('Failed to merge muzzle flash geometry');
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Static turret console trim, sloped desk, keys, lamp collars, monitor shell and twin antennas.
 * Sits atop and proud of the 80x50x44 map cabinet box (`rooms.ts`), leaving z = 22 free of coplanar overlaps.
 */
function buildConsoleBodyGeometry(lampCount: number): THREE.BufferGeometry {
  const b = new ColoredBuilder();

  // Front cabinet rails and louvers (embedded slightly into z = 22 so no back face sits coplanar on the cabinet).
  for (const x of [-38, 38] as const) {
    b.box(4, 50, 1.8, CONSOLE_STEEL_COLOR, { x, y: 25, z: 22.4 });
  }
  for (let i = 0; i < 5; i++) {
    b.box(26, 1.6, 1.2, CONSOLE_DARK_COLOR, { x: -18, y: 16 + i * 5, z: 22.4 });
  }

  // Sloped operator desk at (0, 55, 8) rotated +0.42 rad around X.
  const deskMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 55, 8),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, 0, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const addOnDesk = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number): void => {
    geo.translate(x, y, z);
    b.addMatrix(geo, color, deskMatrix);
  };
  addOnDesk(new THREE.BoxGeometry(84, 5, 34), CONSOLE_BODY_COLOR, 0, 0, 0);
  // Side bolsters are slightly longer in Z (34.6 vs 34) so they never share end planes with the desk slab.
  for (const x of [-41.2, 41.2] as const) {
    addOnDesk(new THREE.BoxGeometry(3, 8, 34.6), CONSOLE_STEEL_COLOR, x, 1, 0);
  }
  for (let i = 0; i < 24; i++) {
    addOnDesk(
      new THREE.BoxGeometry(3.4, 1.8, 3.4),
      CONSOLE_KEY_COLOR,
      -33 + (i % 8) * 4.6,
      3.1,
      -4 + Math.floor(i / 8) * 4.8,
    );
  }
  for (let i = 0; i < lampCount; i++) {
    addOnDesk(new THREE.CylinderGeometry(3.4, 3.8, 2.2, 14), CONSOLE_STEEL_COLOR, -28 + i * 18, 3.3, -11);
  }
  addOnDesk(new THREE.BoxGeometry(24, 2.6, 26), CONSOLE_DARK_COLOR, 25, 3.3, 0);
  for (const x of [16, 34] as const) {
    addOnDesk(new THREE.BoxGeometry(2.4, 7, 5), CONSOLE_STEEL_COLOR, x, 7, -5);
  }

  // Tilted radar monitor shell and support posts at (0, 87, -12), rx = -0.1.
  const monMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 87, -12),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const addOnMon = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number): void => {
    geo.translate(x, y, z);
    b.addMatrix(geo, color, monMatrix);
  };
  addOnMon(new THREE.BoxGeometry(82, 48, 7), CONSOLE_BODY_COLOR, 0, 0, 0);
  addOnMon(new THREE.BoxGeometry(78, 44, 1.4), CONSOLE_DARK_COLOR, 0, 0, 3.4);
  for (const x of [-22, 22] as const) {
    addOnMon(new THREE.BoxGeometry(5, 20, 5), CONSOLE_STEEL_COLOR, x, -28, -3);
  }

  // Twin rear radio aerials.
  for (const x of [-30, -24] as const) {
    b.cylinder(1.8, 1.8, 64, 10, CONSOLE_ANTENNA_COLOR, { x, y: 142, z: -17 });
  }

  return b.merge();
}

function buildConsoleLeverGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  for (const x of [-9, 9] as const) {
    b.box(1.8, 1.8, 15, CONSOLE_STEEL_COLOR, { x, y: 0, z: -7.5 });
  }
  b.box(20.4, 2.1, 2.4, CONSOLE_STEEL_COLOR, { x: 0, y: 0, z: -14.2 });
  b.cylinder(2.2, 2.2, 13, 12, CONSOLE_RED_COLOR, { x: 0, y: 0, z: -19, rx: Math.PI / 2 });
  b.add(new THREE.SphereGeometry(3.6, 14, 10), CONSOLE_RED_COLOR, { x: 0, y: 0, z: -25 });
  return b.merge();
}

function smokeShareOf(state: TurretState): number {
  if (state.jam !== 'ok') return 1;
  if (state.heat < TURRET_SMOKE_HEAT) return 0;
  return Math.min(1, (state.heat - TURRET_SMOKE_HEAT) / (TURRET_HEAT_MAX - TURRET_SMOKE_HEAT));
}

function eyeHexOf(state: TurretState, powered: boolean, seconds: number): number {
  if (!powered) return EYE_OFF_COLOR;
  if (state.jam === 'cooling') return Math.floor(seconds * 5) % 2 === 0 ? EYE_COOLING_BRIGHT : EYE_COOLING_DIM;
  if (state.jam === 'ready') return EYE_READY_COLOR;
  return state.live ? EYE_LIVE_COLOR : EYE_OFF_COLOR;
}

function deskLampHex(
  consoleState: TurretConsoleState,
  turret: TurretState | undefined,
  hotLeft: number,
  powered: boolean,
  seconds: number,
): number {
  if (!powered) return LAMP_OFF_COLOR;
  if (turret && turret.jam === 'cooling') return Math.floor(seconds * 4) % 2 === 0 ? LAMP_JAM_ON_COLOR : LAMP_JAM_OFF_COLOR;
  if (turret && turret.jam === 'ready') return LAMP_JAM_READY_COLOR;
  if (consoleState.armed) {
    return hotLeft > 0 && seconds % 0.2 < 0.1 ? LAMP_FIRING_COLOR : LAMP_LIVE_COLOR;
  }
  if (consoleState.wanted) return seconds % 0.4 < 0.2 ? LAMP_ARM_ON_COLOR : LAMP_ARM_OFF_COLOR;
  return LAMP_STANDBY_COLOR;
}

function beaconHex(consoleState: TurretConsoleState, powered: boolean, seconds: number): number {
  if (!powered) return BEACON_OFF_COLOR;
  if (consoleState.armed) return BEACON_LIVE_COLOR;
  if (consoleState.wanted) return seconds % 0.4 < 0.2 ? BEACON_ARM_ON_COLOR : BEACON_ARM_OFF_COLOR;
  return BEACON_STANDBY_COLOR;
}

/** Remaps DenseSmoke's charcoal soot buffer to neutral industrial grey in place, with zero allocations. */
function tintTurretSmokeGrey(smoke: DenseSmoke): void {
  const attr = smoke.points.geometry.getAttribute('color');
  if (!(attr instanceof THREE.BufferAttribute) || !(attr.array instanceof Float32Array)) return;
  const arr = attr.array;
  const span = DENSE_SHADE_LIT - DENSE_SHADE_DARK;
  for (let i = 0; i < arr.length; i += 4) {
    const facing = Math.min(1, Math.max(0, (arr[i + 1] - DENSE_SHADE_DARK) / span));
    const shade = TURRET_SMOKE_DARK + (TURRET_SMOKE_LIT - TURRET_SMOKE_DARK) * facing;
    arr[i] = shade * 0.96;
    arr[i + 1] = shade;
    arr[i + 2] = shade * 1.03;
  }
  attr.needsUpdate = true;
}

function writeSigSlot(sig: number[], slot: number, value: number): boolean {
  if (sig[slot] === value) return false;
  sig[slot] = value;
  return true;
}

/**
 * The radar's contents inside its frame: the walled footprint, the turrets of this side, the zombies they could engage
 * (blinking red) and the sweep line. Returns how many blips show, for the count under the radar.
 */
function paintRadarContents(g: CanvasRenderingContext2D, radar: RadarFrame, side: TurretSide): number {
  const { bounds } = radar;
  const px = (x: number): number => 12 + ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * 330;
  const pz = (z: number): number => 66 + ((z - bounds.minZ) / (bounds.maxZ - bounds.minZ)) * 270;
  g.save();
  g.beginPath();
  g.rect(12, 66, 330, 270);
  g.clip();
  g.strokeStyle = '#2f7d63';
  g.lineWidth = 2;
  g.strokeRect(px(bounds.minX), pz(bounds.minZ), px(bounds.maxX) - px(bounds.minX), pz(bounds.maxZ) - pz(bounds.minZ));
  g.fillStyle = '#88e0b8';
  for (const turret of radar.turrets) {
    if (turret.side === side) g.fillRect(px(turret.x) - 4, pz(turret.z) - 4, 8, 8);
  }
  let shown = 0;
  for (const [x, z] of radar.blips ?? []) {
    const bx = px(x);
    const bz = pz(z);
    if (bx < 12 || bx > 342 || bz < 66 || bz > 336) continue;
    shown += 1;
    g.fillStyle = radar.seconds % 0.5 < 0.32 ? '#ff3426' : '#8a1a12';
    g.beginPath();
    g.arc(bx, bz, 6, 0, Math.PI * 2);
    g.fill();
  }
  const sweepY = 66 + ((radar.seconds * 70) % 270);
  g.strokeStyle = '#4dffa633';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(12, sweepY);
  g.lineTo(342, sweepY);
  g.stroke();
  g.restore();
  return shown;
}

/** Paints a console screen when its state changed, or when the radar is due; each paint restarts the radar pace clock. */
function paintConsoleScreen(
  rig: ConsoleRig,
  consoleState: TurretConsoleState,
  turrets: readonly TurretState[],
  hotByTurret: readonly TurretRig[],
  powered: boolean,
  radar: RadarFrame,
  radarDue: boolean,
): void {
  const armPct = consoleState.wanted && !consoleState.armed
    ? Math.round((1 - consoleState.armTicks / TURRET_ARM_TICKS) * 100)
    : 0;
  const sig = rig.lastScreenSig;
  let dirty = false;
  if (writeSigSlot(sig, 0, powered ? 1 : 0)) dirty = true;
  if (writeSigSlot(sig, 1, consoleState.wanted ? 1 : 0)) dirty = true;
  if (writeSigSlot(sig, 2, consoleState.armed ? 1 : 0)) dirty = true;
  if (writeSigSlot(sig, 3, armPct)) dirty = true;
  for (let i = 0; i < rig.turretIndices.length; i++) {
    const idx = rig.turretIndices[i];
    const t = turrets[idx];
    const base = 4 + i * 4;
    const jamCode = !t ? -1 : t.jam === 'ok' ? 0 : t.jam === 'cooling' ? 1 : 2;
    const hot = (hotByTurret[idx]?.hotLeft ?? 0) > 0 ? 1 : 0;
    if (writeSigSlot(sig, base, jamCode)) dirty = true;
    if (writeSigSlot(sig, base + 1, t?.live ? 1 : 0)) dirty = true;
    if (writeSigSlot(sig, base + 2, hot)) dirty = true;
    if (writeSigSlot(sig, base + 3, t?.kills ?? -1)) dirty = true;
  }
  if (!dirty && !radarDue) return;
  rig.paintClock = 0;

  if (!rig.screenContext || !rig.screenTexture) {
    const hex = !powered
      ? SCREEN_OFF_COLOR
      : consoleState.armed
        ? SCREEN_LIVE_COLOR
        : consoleState.wanted
          ? SCREEN_ARM_COLOR
          : SCREEN_STANDBY_COLOR;
    rig.screenMat.color.setHex(hex);
    return;
  }

  const g = rig.screenContext;
  const sideLabel = rig.def.side === 'east' ? 'LESTE' : 'OESTE';
  const live = consoleState.armed && powered;
  const arming = consoleState.wanted && !consoleState.armed && powered;
  const accent = !powered ? '#ff5a3c' : live ? '#4dffa6' : arming ? '#ffc93a' : '#8aa39a';

  g.fillStyle = '#040a08';
  g.fillRect(0, 0, 640, 352);
  if (!powered) {
    g.fillStyle = accent;
    g.textAlign = 'center';
    g.font = '700 62px "Saira Condensed", Barlow, Arial, sans-serif';
    g.fillText('SEM ENERGIA', 320, 170);
    g.font = '500 30px "Saira Condensed", Barlow, Arial, sans-serif';
    g.fillText('Religue pela chave', 320, 222);
    rig.screenTexture.needsUpdate = true;
    return;
  }

  g.fillStyle = accent;
  g.fillRect(0, 0, 640, 50);
  g.fillStyle = '#04110c';
  g.textAlign = 'left';
  g.font = '700 32px "Saira Condensed", Barlow, Arial, sans-serif';
  g.fillText(`TORRETAS ${sideLabel}`, 14, 36);
  g.textAlign = 'right';
  g.fillText(live ? 'ARMADAS' : arming ? `ARMANDO ${armPct}%` : 'DESLIGADAS', 626, 36);

  // Left radar grid frame.
  g.fillStyle = '#07120e';
  g.fillRect(12, 66, 330, 270);
  g.strokeStyle = '#12352a';
  g.lineWidth = 1;
  for (let x = 45; x < 342; x += 33) {
    g.beginPath();
    g.moveTo(x, 66);
    g.lineTo(x, 336);
    g.stroke();
  }
  for (let y = 99; y < 336; y += 33) {
    g.beginPath();
    g.moveTo(12, y);
    g.lineTo(342, y);
    g.stroke();
  }
  g.strokeStyle = '#2f7d63';
  g.lineWidth = 2;
  g.strokeRect(12, 66, 330, 270);
  const shown = radar.blips ? paintRadarContents(g, radar, rig.def.side) : 0;

  // Right status cards for each turret on this console's side.
  for (let i = 0; i < rig.turretIndices.length; i++) {
    const idx = rig.turretIndices[i];
    const t = turrets[idx];
    const firing = (hotByTurret[idx]?.hotLeft ?? 0) > 0;
    const y = 66 + i * 92;
    g.strokeStyle = '#2f7d63';
    g.strokeRect(356, y, 270, 82);
    g.textAlign = 'left';
    g.fillStyle = '#dff5ea';
    g.font = '700 28px "Saira Condensed", Barlow, Arial, sans-serif';
    g.fillText(`TORRETA ${i + 1}`, 370, y + 34);
    g.font = '500 25px "Saira Condensed", Barlow, Arial, sans-serif';
    const jammed = t ? t.jam !== 'ok' : false;
    g.fillStyle = jammed || firing ? '#ff6a50' : accent;
    const label = jammed
      ? 'Superaquecida'
      : !live
        ? arming
          ? 'Armando'
          : 'Parada'
        : firing
          ? 'Atirando'
          : 'Vigiando';
    g.fillText(label, 370, y + 66);
    const kills = t?.kills ?? 0;
    g.textAlign = 'right';
    g.fillStyle = '#dff5ea';
    g.fillText(`${kills} ${kills === 1 ? 'abate' : 'abates'}`, 614, y + 66);
  }

  g.textAlign = 'left';
  g.font = '700 30px "Saira Condensed", Barlow, Arial, sans-serif';
  g.fillStyle = accent;
  g.fillText(live ? (shown ? `${shown} ${shown === 1 ? 'zumbi à vista' : 'zumbis à vista'}` : 'Área livre') : 'Radar desligado', 358, 286);
  g.font = '500 25px "Saira Condensed", Barlow, Arial, sans-serif';
  g.fillStyle = '#dff5ea';
  g.fillText(arming ? 'Aguarde...' : live ? 'A alavanca desliga' : 'A alavanca arma', 358, 324);
  rig.screenTexture.needsUpdate = true;
}

/**
 * Base Militar automated turrets and east/west control consoles. Static sub-parts are merged and shared across turrets
 * and consoles, lamps and eyes update in place without adding lights, and overheat smoke reuses `DenseSmoke` lazily
 * only on tiers where `QualityProfile.ventSmoke` is enabled.
 */
export class TurretsView {
  readonly group = new THREE.Group();
  private readonly turretRigs: TurretRig[];
  private readonly consoleRigs: ConsoleRig[];
  private readonly sharedGeometries = new Map<string, THREE.BufferGeometry>();
  private readonly sharedMaterials = new Map<string, THREE.Material>();
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private smokeEnabled: boolean;
  /** One fan per turret, empty on a tier without them. */
  private readonly fans: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private seconds = 0;
  /** Reused every frame, so the radar's inputs cost no allocation. */
  private readonly radarFrame: RadarFrame;
  private disposed = false;

  /** `bounds` is the walled footprint the radar maps onto its frame. */
  constructor(
    turrets: readonly TurretDef[],
    consoles: readonly TurretConsolePlacement[],
    profile: QualityProfile = QUALITY[DEFAULT_QUALITY],
    bounds: CrashBounds,
  ) {
    this.group.name = 'base-turrets';
    this.smokeEnabled = profile.ventSmoke;
    this.turretRigs = turrets.map((def, index) => this.buildTurret(def, index));
    this.consoleRigs = consoles.map((def, index) => this.buildConsole(def, index, turrets));
    this.radarFrame = { blips: null, seconds: 0, bounds, turrets };
    this.setFans(profile.fx.turretFan);
  }

  private setFans(on: boolean): void {
    if (on === this.fans.length > 0) return;
    if (!on) {
      this.dropFans();
      return;
    }
    for (const { def } of this.turretRigs) {
      const fan = new THREE.Mesh(buildFan(def), new THREE.MeshBasicMaterial({
        color: FAN_COLOR, transparent: true, opacity: FAN_OPACITY, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }));
      fan.name = 'turret-fan';
      fan.position.set(def.x, FAN_Y_UNITS + this.fans.length * FAN_STEP_UNITS, def.z);
      fan.visible = false;
      this.fans.push(fan);
      this.group.add(fan);
    }
  }

  private dropFans(): void {
    for (const fan of this.fans) {
      fan.removeFromParent();
      fan.geometry.dispose();
      fan.material.dispose();
    }
    this.fans.length = 0;
  }

  /** Switches smoke budgeting when the graphics tier changes, disposing active puffs immediately when off. */
  setQuality(profile: QualityProfile): void {
    this.setFans(profile.fx.turretFan);
    this.smokeEnabled = profile.ventSmoke;
    if (!this.smokeEnabled) {
      for (const rig of this.turretRigs) this.dropSmoke(rig);
    }
  }

  /** Syncs turret heads, muzzle flashes, overheat smoke, console levers, status lamps and monitor screens. */
  update(
    state: TurretsState,
    powered: boolean,
    dt: number,
    eye: DenseEye = FAR_EYE,
    radar: RadarBlips | null = null,
  ): void {
    if (this.disposed) return;
    const step = Math.max(0, dt);
    this.seconds += step;

    for (let i = 0; i < this.turretRigs.length; i++) {
      const rig = this.turretRigs[i];
      const t = state.turrets[i];
      if (!t) continue;

      if (t.yaw !== rig.lastYaw || t.pitch !== rig.lastPitch) {
        rig.lastYaw = t.yaw;
        rig.lastPitch = t.pitch;
        rig.head.rotation.set(t.pitch, t.yaw, 0, 'YXZ');
      }

      const shotNow = t.cooldownTicks > 0 && (
        rig.lastCooldown >= 0
          ? t.cooldownTicks > rig.lastCooldown
          : t.cooldownTicks >= TURRET_FIRE_COOLDOWN_TICKS - 1
      );
      rig.lastCooldown = t.cooldownTicks;
      if (shotNow) {
        rig.flashLeft = MUZZLE_FLASH_SECONDS;
        rig.hotLeft = CONSOLE_HOT_SECONDS;
        rig.barrelSign = rig.barrelSign > 0 ? -1 : 1;
        rig.flash.position.set(rig.barrelSign * BARREL_OFFSET_X, BARREL_OFFSET_Y, MUZZLE_FLASH_Z);
        rig.flash.rotation.z = (this.seconds * 13 + i) % (Math.PI * 2);
      } else {
        if (rig.flashLeft > 0) rig.flashLeft = Math.max(0, rig.flashLeft - step);
        if (rig.hotLeft > 0) rig.hotLeft = Math.max(0, rig.hotLeft - step);
      }
      rig.flash.visible = rig.flashLeft > 0 || t.cooldownTicks >= TURRET_FIRE_COOLDOWN_TICKS;

      const fan = this.fans[i];
      if (fan) fan.visible = powered && t.live && t.jam === 'ok';

      const eyeHex = eyeHexOf(t, powered, this.seconds);
      if (eyeHex !== rig.lastEyeHex) {
        rig.lastEyeHex = eyeHex;
        rig.eyeMaterial.color.setHex(eyeHex);
      }

      const smokeShare = smokeShareOf(t);
      if (!this.smokeEnabled || smokeShare <= 0) {
        this.dropSmoke(rig);
      } else {
        if (!rig.smoke) {
          rig.smoke = new DenseSmoke([rig.smokeSource], TURRET_SMOKE_BASE_SIZE, TURRET_SMOKE_LOOK, 0);
          rig.smoke.points.name = `turret-smoke-${i}`;
          this.group.add(rig.smoke.points);
        }
        rig.smoke.update(step, smokeShare, eye);
        tintTurretSmokeGrey(rig.smoke);
      }
    }

    const lerp = Math.min(1, step * LEVER_RATE);
    for (let i = 0; i < this.consoleRigs.length; i++) {
      const rig = this.consoleRigs[i];
      const cs = state.consoles[rig.def.side];
      const targetAngle = cs.wanted ? LEVER_ON_RAD : LEVER_OFF_RAD;
      if (step === 0) rig.leverAngle = targetAngle;
      else rig.leverAngle += (targetAngle - rig.leverAngle) * lerp;
      rig.lever.rotation.x = rig.leverAngle;

      for (let j = 0; j < rig.lamps.length; j++) {
        const turretIndex = rig.turretIndices[j];
        const turretState = turretIndex !== undefined ? state.turrets[turretIndex] : undefined;
        const hotLeft = turretIndex !== undefined ? (this.turretRigs[turretIndex]?.hotLeft ?? 0) : 0;
        const hex = deskLampHex(cs, turretState, hotLeft, powered, this.seconds);
        if (hex !== rig.lastLampHex[j]) {
          rig.lastLampHex[j] = hex;
          rig.lamps[j].color.setHex(hex);
        }
      }

      const nextBeacon = beaconHex(cs, powered, this.seconds);
      if (nextBeacon !== rig.lastBeaconHex) {
        rig.lastBeaconHex = nextBeacon;
        rig.beacon.color.setHex(nextBeacon);
      }

      rig.paintClock += step;
      if (!viewerNear(rig.def, eye)) continue;
      const radarOn = powered && cs.armed;
      this.radarFrame.blips = radarOn ? radar ?? NO_BLIPS : null;
      this.radarFrame.seconds = this.seconds;
      paintConsoleScreen(rig, cs, state.turrets, this.turretRigs, powered, this.radarFrame, radarOn && rig.paintClock >= RADAR_REPAINT_SECONDS);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    for (const rig of this.turretRigs) this.dropSmoke(rig);
    this.dropFans();
    for (const geo of this.sharedGeometries.values()) geo.dispose();
    this.sharedGeometries.clear();
    for (const mat of this.sharedMaterials.values()) mat.dispose();
    this.sharedMaterials.clear();
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedTextures.length = 0;
    this.turretRigs.length = 0;
    this.consoleRigs.length = 0;
  }

  private dropSmoke(rig: TurretRig): void {
    if (!rig.smoke) return;
    rig.smoke.dispose();
    rig.smoke = null;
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

  private trackTexture(texture: THREE.Texture | null): THREE.Texture | null {
    if (texture) this.ownedTextures.push(texture);
    return texture;
  }

  private buildTurret(def: TurretDef, index: number): TurretRig {
    const root = new THREE.Group();
    root.name = `turret-${def.id || index}`;
    root.position.set(def.x, def.y - TURRET_HEAD_HEIGHT_UNITS, def.z);
    this.group.add(root);

    const metalMat = this.material('turret-metal', () => new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.6,
      roughness: 0.5,
    }));
    const hazardMat = this.material('hazard-yellow', () => {
      const map = this.trackTexture(createHazardTexture());
      return new THREE.MeshStandardMaterial({
        color: HAZARD_YELLOW_COLOR,
        ...(map ? { map } : {}),
        metalness: 0.25,
        roughness: 0.55,
      });
    });
    const flashMat = this.material('muzzle-flash', () => new THREE.MeshBasicMaterial({
      color: MUZZLE_FLASH_COLOR,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));

    const baseMetal = new THREE.Mesh(this.geometry('turret-base-metal', buildTurretBaseMetal), metalMat);
    baseMetal.name = 'turret-base';
    baseMetal.castShadow = true;
    baseMetal.receiveShadow = true;
    root.add(baseMetal);

    const baseHazard = new THREE.Mesh(this.geometry('turret-base-hazard', buildTurretBaseHazard), hazardMat);
    baseHazard.name = 'turret-hazard';
    baseHazard.receiveShadow = true;
    root.add(baseHazard);

    const head = new THREE.Group();
    head.name = 'turret-head';
    head.position.set(0, TURRET_HEAD_HEIGHT_UNITS, 0);
    head.rotation.set(TURRET_IDLE_PITCH_RAD, def.homeYaw, 0, 'YXZ');
    root.add(head);

    const headMetal = new THREE.Mesh(this.geometry('turret-head-metal', buildTurretHeadMetal), metalMat);
    headMetal.name = 'turret-head-metal';
    headMetal.castShadow = true;
    headMetal.receiveShadow = true;
    head.add(headMetal);

    const eyeMaterial = this.ownMaterial(new THREE.MeshBasicMaterial({ color: EYE_OFF_COLOR }));
    const eyeMesh = new THREE.Mesh(this.geometry('turret-eye', buildTurretEyeGeometry), eyeMaterial);
    eyeMesh.name = 'turret-eye';
    eyeMesh.position.set(0, 12.2, -15.0);
    head.add(eyeMesh);

    const flash = new THREE.Mesh(this.geometry('turret-flash', buildMuzzleFlashGeometry), flashMat);
    flash.name = 'turret-muzzle-flash';
    flash.position.set(BARREL_OFFSET_X, BARREL_OFFSET_Y, MUZZLE_FLASH_Z);
    flash.visible = false;
    head.add(flash);

    const smokeSource: { x: number; y: number; z: number; radius: number } = {
      x: def.x,
      y: def.y + 10,
      z: def.z,
      radius: TURRET_SMOKE_RADIUS,
    };

    return {
      def,
      root,
      head,
      eyeMaterial,
      flash,
      smokeSource,
      smoke: null,
      lastYaw: def.homeYaw,
      lastPitch: TURRET_IDLE_PITCH_RAD,
      lastCooldown: -1,
      lastEyeHex: EYE_OFF_COLOR,
      flashLeft: 0,
      hotLeft: 0,
      barrelSign: 1,
    };
  }

  private buildConsole(def: TurretConsolePlacement, index: number, turrets: readonly TurretDef[]): ConsoleRig {
    const root = new THREE.Group();
    root.name = `turret-console-${def.side}-${index}`;
    root.position.set(def.x, def.y, def.z);
    root.rotation.y = def.yaw ?? (def.side === 'east' ? -Math.PI / 2 : Math.PI / 2);
    this.group.add(root);

    const turretIndices: number[] = [];
    for (let i = 0; i < turrets.length; i++) {
      if (turrets[i].side === def.side) turretIndices.push(i);
    }
    const lampCount = Math.max(2, turretIndices.length);

    const bodyMat = this.material('console-body', () => new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.48,
      roughness: 0.52,
    }));
    const hazardMat = this.material('hazard-yellow', () => {
      const map = this.trackTexture(createHazardTexture());
      return new THREE.MeshStandardMaterial({
        color: HAZARD_YELLOW_COLOR,
        ...(map ? { map } : {}),
        metalness: 0.25,
        roughness: 0.55,
      });
    });

    const body = new THREE.Mesh(
      this.geometry(`console-body:${lampCount}`, () => buildConsoleBodyGeometry(lampCount)),
      bodyMat,
    );
    body.name = 'console-body';
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    const hazard = new THREE.Mesh(
      this.geometry('console-hazard', () => new THREE.BoxGeometry(71.2, 5, 0.8)),
      hazardMat,
    );
    hazard.name = 'console-hazard';
    hazard.position.set(0, 46, 22.5);
    hazard.receiveShadow = true;
    root.add(hazard);

    if (typeof document !== 'undefined') {
      const plateMat = this.material(`console-nameplate:${def.side}`, () => {
        const map = this.trackTexture(createConsoleNameplateTexture(def.side));
        return new THREE.MeshStandardMaterial({
          ...(map ? { map } : {}),
          roughness: 0.6,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
      });
      const nameplate = new THREE.Mesh(this.geometry('console-nameplate', () => new THREE.PlaneGeometry(34, 12)), plateMat);
      nameplate.name = 'console-nameplate';
      nameplate.position.set(19, 28, 22.7);
      root.add(nameplate);
    }

    // Desk frame holds the moving knife switch and per-turret lamps so they align cleanly with the sloped desk.
    const deskFrame = new THREE.Group();
    deskFrame.name = 'console-desk-frame';
    deskFrame.position.set(0, 55, 8);
    deskFrame.rotation.x = 0.42;
    root.add(deskFrame);

    const lever = new THREE.Group();
    lever.name = 'console-lever';
    lever.position.set(25, 8, -5);
    lever.rotation.x = LEVER_OFF_RAD;
    const leverMesh = new THREE.Mesh(this.geometry('console-lever', buildConsoleLeverGeometry), bodyMat);
    leverMesh.name = 'console-lever-mesh';
    lever.add(leverMesh);
    deskFrame.add(lever);

    const lampGeo = this.geometry('console-lamp', () => new THREE.SphereGeometry(2.7, 14, 8));
    const lamps: THREE.MeshBasicMaterial[] = [];
    const lastLampHex: number[] = [];
    for (let i = 0; i < lampCount; i++) {
      const mat = this.ownMaterial(new THREE.MeshBasicMaterial({ color: LAMP_OFF_COLOR }));
      const mesh = new THREE.Mesh(lampGeo, mat);
      mesh.name = `console-lamp-${i}`;
      mesh.position.set(-28 + i * 18, 4.6, -11);
      deskFrame.add(mesh);
      lamps.push(mat);
      lastLampHex.push(LAMP_OFF_COLOR);
    }

    // Monitor screen canvas (created only when DOM exists; falls back to flat status tint in headless Node).
    let screenCanvas: HTMLCanvasElement | null = null;
    let screenContext: CanvasRenderingContext2D | null = null;
    let screenTexture: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      screenCanvas = document.createElement('canvas');
      screenCanvas.width = 640;
      screenCanvas.height = 352;
      screenContext = screenCanvas.getContext('2d');
      if (screenContext) {
        screenTexture = new THREE.CanvasTexture(screenCanvas);
        screenTexture.colorSpace = THREE.SRGBColorSpace;
        this.trackTexture(screenTexture);
      }
    }
    const screenMat = this.ownMaterial(new THREE.MeshBasicMaterial(
      screenTexture ? { map: screenTexture } : { color: SCREEN_STANDBY_COLOR },
    ));
    const monFrame = new THREE.Group();
    monFrame.name = 'console-monitor-frame';
    monFrame.position.set(0, 87, -12);
    monFrame.rotation.x = -0.1;
    const screenMesh = new THREE.Mesh(this.geometry('console-screen', () => new THREE.PlaneGeometry(74, 40.7)), screenMat);
    screenMesh.name = 'console-screen';
    screenMesh.position.set(0, 0, 4.25);
    monFrame.add(screenMesh);
    root.add(monFrame);

    const beacon = this.ownMaterial(new THREE.MeshBasicMaterial({ color: BEACON_OFF_COLOR }));
    const beaconMesh = new THREE.Mesh(
      this.geometry('console-beacon', () => new THREE.CylinderGeometry(3, 3.4, 6, 14)),
      beacon,
    );
    beaconMesh.name = 'console-beacon';
    beaconMesh.position.set(34, 114, -12);
    root.add(beaconMesh);

    return {
      def,
      root,
      lever,
      turretIndices,
      lamps,
      lastLampHex,
      beacon,
      screenMat,
      screenCanvas,
      screenContext,
      screenTexture,
      leverAngle: LEVER_OFF_RAD,
      lastBeaconHex: BEACON_OFF_COLOR,
      paintClock: 0,
      lastScreenSig: new Array<number>(4 + turretIndices.length * 4).fill(-2),
    };
  }
}

export type { DenseSource };
