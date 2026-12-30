import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TICK_RATE, type Vec3 } from '@calindra-strike/shared';
import { DEFAULT_QUALITY, QUALITY, type QualityProfile } from './quality.ts';

/** Animation poses of the branch-eating dog. */
export type DogPose = 'idle' | 'run' | 'bite';

/** World-space initial placement of the dog (feet rest at `y`). */
export interface DogPlace extends Vec3 {
  readonly yaw?: number;
}

/** Plain per-frame state driving the dog's position, heading, visibility and animation pose. */
export interface DogState {
  readonly pose: DogPose;
  readonly position?: Vec3;
  readonly yaw?: number;
  readonly visible?: boolean;
  /** Optional deterministic server tick; when omitted, `dt` advances the internal animation clock. */
  readonly tick?: number;
}

const PI = Math.PI;

const FUR_CARAMEL = 0xd0863e;
const FUR_TOASTED = 0x9e5822;
const FUR_CREAM = 0xebd1a7;
const NOSE_COLOR = 0x1d1512;
const EYE_COLOR = 0x140c08;
const COLLAR_COLOR = 0xc22121;
const BRASS_COLOR = 0xe3b84b;
const TWIG_COLOR = 0x5c4028;
const LEAF_COLOR = 0x45bd52;
const LEAF_EMISSIVE = 0x1e6b29;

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

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Neutral fur-stroke detail map multiplied by caramel/toasted/cream vertex colours so one material draws the whole coat. */
function createFurTexture(): THREE.CanvasTexture | null {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    const rng = makeRng(101);
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const len = 4 + rng() * 9;
      ctx.strokeStyle = rng() > 0.45 ? '#b4b4b4' : '#ffffff';
      ctx.globalAlpha = 0.16 + rng() * 0.22;
      ctx.lineWidth = 1 + rng() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng() - 0.5) * 2.5, y + len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
}

function createLeatherTexture(): THREE.CanvasTexture | null {
  return makeCanvasTexture(128, 64, (ctx, w, h) => {
    const rng = makeRng(404);
    ctx.fillStyle = '#a81d1d';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 320; i++) {
      ctx.fillStyle = rng() > 0.5 ? '#7d1212' : '#c9382e';
      ctx.globalAlpha = 0.18 + rng() * 0.18;
      ctx.fillRect(rng() * w, rng() * h, 2 + rng() * 6, 1 + rng() * 3);
    }
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#e0b394';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(w, 8);
    ctx.moveTo(0, h - 8);
    ctx.lineTo(w, h - 8);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  });
}

function createLeafTexture(): THREE.CanvasTexture | null {
  return makeCanvasTexture(64, 128, (ctx, w, h) => {
    const rng = makeRng(505);
    ctx.fillStyle = '#38a848';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = rng() > 0.5 ? '#267833' : '#5ed468';
      ctx.globalAlpha = 0.2;
      ctx.fillRect(rng() * w, rng() * h, 3, 6);
    }
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = '#8ef086';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h);
    ctx.lineTo(w * 0.5, 4);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    for (let y = 24; y < h - 16; y += 22) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5, y);
      ctx.lineTo(w * 0.12, y - 14);
      ctx.moveTo(w * 0.5, y);
      ctx.lineTo(w * 0.88, y - 14);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
}

function normalizeGeometry(source: THREE.BufferGeometry, keepUv: boolean): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  if (geo !== source) source.dispose();
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  if (!keepUv) geo.deleteAttribute('uv');
  return geo;
}

function applyPartTransform(geo: THREE.BufferGeometry, t: PartTransform): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(t.x, t.y, t.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0)),
    new THREE.Vector3(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1),
  );
  geo.applyMatrix4(m);
  return geo;
}

class DogPartBuilder {
  private readonly pieces: THREE.BufferGeometry[] = [];
  private readonly keepUv: boolean;

  constructor(keepUv: boolean) {
    this.keepUv = keepUv;
  }

  add(source: THREE.BufferGeometry, color: number | null, t: PartTransform): this {
    const geo = normalizeGeometry(source, this.keepUv);
    applyPartTransform(geo, t);
    if (color !== null) {
      const rgb = new THREE.Color(color);
      const count = geo.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) rgb.toArray(colors, i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    this.pieces.push(geo);
    return this;
  }

  merge(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.pieces, false);
    for (const p of this.pieces) p.dispose();
    this.pieces.length = 0;
    if (!merged) throw new Error('Failed to merge dog geometry');
    merged.computeBoundingSphere();
    return merged;
  }
}

function buildTorsoGeometry(): THREE.BufferGeometry {
  const b = new DogPartBuilder(true);
  b.add(new THREE.SphereGeometry(8.2, 14, 12), FUR_CARAMEL, { x: 0, y: 25.8, z: -6.5, sx: 0.86, sy: 0.98, sz: 1.15 });
  b.add(new THREE.SphereGeometry(6.2, 12, 10), FUR_CREAM, { x: 0, y: 23.2, z: -13.2, sx: 0.82, sy: 0.95, sz: 0.72 });
  b.add(new THREE.CylinderGeometry(6.1, 6.7, 16, 12), FUR_CARAMEL, { x: 0, y: 26.8, z: 4.5, rx: PI / 2, sx: 0.92, sy: 1, sz: 0.86 });
  b.add(new THREE.SphereGeometry(7.2, 14, 12), FUR_CARAMEL, { x: 0, y: 26.4, z: 13.5, sx: 0.88, sy: 0.92, sz: 1.08 });
  b.add(new THREE.SphereGeometry(6.5, 12, 10), FUR_TOASTED, { x: 0, y: 31.6, z: 1.5, sx: 0.88, sy: 0.42, sz: 2.05 });
  return b.merge();
}

function buildFrontLegGeometry(): THREE.BufferGeometry {
  const b = new DogPartBuilder(true);
  b.add(new THREE.CylinderGeometry(2.6, 2.0, 11.0, 10), FUR_CARAMEL, { x: 0, y: -5.0, z: 0.2, rx: 0.08 });
  b.add(new THREE.CylinderGeometry(1.9, 1.45, 9.8, 10), FUR_CREAM, { x: 0, y: -14.8, z: 0.5, rx: -0.04 });
  b.add(new THREE.SphereGeometry(2.1, 10, 8), FUR_CREAM, { x: 0, y: -19.7, z: -0.6, sx: 0.95, sy: 0.62, sz: 1.28 });
  return b.merge();
}

function buildBackLegGeometry(): THREE.BufferGeometry {
  const b = new DogPartBuilder(true);
  b.add(new THREE.SphereGeometry(4.2, 12, 10), FUR_CARAMEL, { x: 0, y: -4.5, z: 0.4, rx: -0.22, sx: 0.76, sy: 1.35, sz: 1.05 });
  b.add(new THREE.CylinderGeometry(1.95, 1.45, 12.2, 10), FUR_CREAM, { x: 0, y: -14.8, z: 1.3, rx: 0.14 });
  b.add(new THREE.SphereGeometry(2.1, 10, 8), FUR_CREAM, { x: 0, y: -20.7, z: -0.4, sx: 0.95, sy: 0.62, sz: 1.28 });
  return b.merge();
}

function buildTailGeometry(): THREE.BufferGeometry {
  const b = new DogPartBuilder(true);
  b.add(new THREE.CylinderGeometry(1.3, 1.75, 7.5, 8), FUR_CARAMEL, { x: 0, y: 2.5, z: 2.5, rx: 0.78 });
  b.add(new THREE.CylinderGeometry(1.0, 1.35, 7.0, 8), FUR_CARAMEL, { x: 0, y: 7.8, z: 6.2, rx: 0.32 });
  b.add(new THREE.ConeGeometry(1.05, 5.2, 8), FUR_CREAM, { x: 0, y: 13.0, z: 6.5, rx: -0.28 });
  return b.merge();
}

function buildHeadFurGeometry(): THREE.BufferGeometry {
  const b = new DogPartBuilder(true);
  b.add(new THREE.CylinderGeometry(4.2, 5.5, 11.5, 12), FUR_CARAMEL, { x: 0, y: 4.2, z: -2.5, rx: -0.52 });
  b.add(new THREE.SphereGeometry(5.6, 14, 12), FUR_CARAMEL, { x: 0, y: 10.2, z: -6.8, sx: 0.96, sy: 0.94, sz: 1.08 });
  b.add(new THREE.CylinderGeometry(2.1, 3.2, 7.6, 10), FUR_CREAM, { x: 0, y: 8.6, z: -13.6, rx: -PI / 2 + 0.08, sx: 1.05, sy: 1, sz: 0.84 });
  b.add(new THREE.BoxGeometry(3.4, 1.4, 6.2), FUR_CREAM, { x: 0, y: 6.5, z: -13.0, rx: 0.14 });
  for (const side of [-1, 1] as const) {
    b.add(new THREE.SphereGeometry(0.82, 8, 6), FUR_CREAM, { x: side * 2.55, y: 13.0, z: -11.2, sx: 1.2, sy: 0.65, sz: 0.6 });
    b.add(new THREE.ConeGeometry(2.3, 5.2, 8), FUR_CARAMEL, { x: side * 4.2, y: 14.5, z: -5.8, rx: -0.18, rz: -side * 0.38, sx: 0.9, sy: 1, sz: 0.45 });
    b.add(new THREE.ConeGeometry(1.75, 4.4, 8), FUR_TOASTED, { x: side * 5.6, y: 15.6, z: -7.2, rx: -0.55, rz: -side * 1.45, sx: 0.95, sy: 1, sz: 0.42 });
  }
  return b.merge();
}

function buildCollarGeometry(): THREE.BufferGeometry {
  const b = new DogPartBuilder(true);
  b.add(new THREE.TorusGeometry(4.85, 0.95, 8, 18), null, { x: 0, y: 3.6, z: -2.2, rx: PI / 2 - 0.52 });
  return b.merge();
}

/** Nose, eyes, brass collar clasp/ring/tag, and the forked brown git branch twig held in the mouth. */
function buildHeadDetailsGeometry(): THREE.BufferGeometry {
  const b = new DogPartBuilder(false);
  b.add(new THREE.BoxGeometry(1.8, 1.5, 1.2), BRASS_COLOR, { x: 0, y: 1.3, z: -6.4, rx: -0.45 });
  b.add(new THREE.TorusGeometry(0.65, 0.18, 6, 10), BRASS_COLOR, { x: 0, y: 0.25, z: -6.8 });
  b.add(new THREE.CylinderGeometry(1.55, 1.55, 0.35, 14), BRASS_COLOR, { x: 0, y: -1.35, z: -7.0, rx: PI / 2 });

  b.add(new THREE.SphereGeometry(1.45, 10, 8), NOSE_COLOR, { x: 0, y: 9.2, z: -17.5, sx: 1.18, sy: 0.85, sz: 0.95 });
  for (const side of [-1, 1] as const) {
    b.add(new THREE.SphereGeometry(1.05, 10, 8), EYE_COLOR, { x: side * 2.65, y: 11.4, z: -11.4 });
  }

  // Forked brown twig held across the mouth.
  b.add(new THREE.CylinderGeometry(0.32, 0.42, 15.5, 7), TWIG_COLOR, { x: 1.2, y: 7.3, z: -15.2, rz: PI / 2 - 0.12 });
  b.add(new THREE.CylinderGeometry(0.24, 0.32, 6.2, 7), TWIG_COLOR, { x: 5.4, y: 9.2, z: -15.4, ry: 0.2, rz: -0.58 });
  return b.merge();
}

/** Two veined green leaves sprouting from the forked branch in the dog's mouth (`m-DogModel.txt`). */
function buildBranchLeavesGeometry(): THREE.BufferGeometry {
  const leafPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.75, 0.8),
    new THREE.Vector2(1.35, 2.0),
    new THREE.Vector2(1.1, 3.4),
    new THREE.Vector2(0.45, 4.4),
    new THREE.Vector2(0.01, 4.9),
  ];
  const b = new DogPartBuilder(true);
  b.add(new THREE.LatheGeometry(leafPts, 10), null, { x: 6.7, y: 11.0, z: -15.7, rx: 0.18, ry: 0.25, rz: -0.55, sx: 1, sy: 1, sz: 0.22 });
  b.add(new THREE.LatheGeometry(leafPts, 10), null, { x: 8.4, y: 8.1, z: -15.1, rx: -0.22, ry: -0.15, rz: -1.25, sx: 0.92, sy: 0.92, sz: 0.22 });
  return b.merge();
}

/**
 * The caramel dog that eats git branches (`m-DogModel.txt`), with its forked twig and two green leaves in the mouth,
 * red stitched leather collar with brass tag, and articulated idle, run and bite poses. Uses 10 shared/merged meshes,
 * zero lights, and zero per-frame allocations.
 */
export class DogView {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly legs: readonly [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  private readonly shadowMeshes: THREE.Mesh[] = [];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly defaultPlace: DogPlace;
  private seconds = 0;
  private disposed = false;

  constructor(
    place: DogPlace = { x: 0, y: 0, z: 0 },
    profile: QualityProfile = QUALITY[DEFAULT_QUALITY],
  ) {
    this.defaultPlace = place;
    this.group.name = 'base-dog';
    this.group.position.set(place.x, place.y, place.z);
    this.group.rotation.y = place.yaw ?? 0;

    const furTex = createFurTexture();
    const leatherTex = createLeatherTexture();
    const leafTex = createLeafTexture();
    if (furTex) this.ownedTextures.push(furTex);
    if (leatherTex) this.ownedTextures.push(leatherTex);
    if (leafTex) this.ownedTextures.push(leafTex);

    const furMat = new THREE.MeshStandardMaterial({
      ...(furTex ? { map: furTex } : {}),
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: COLLAR_COLOR,
      ...(leatherTex ? { map: leatherTex } : {}),
      roughness: 0.62,
      metalness: 0.08,
    });
    const detailsMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.25,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: LEAF_COLOR,
      ...(leafTex ? { map: leafTex } : {}),
      emissive: LEAF_EMISSIVE,
      emissiveIntensity: 0.55,
      roughness: 0.52,
      metalness: 0.04,
    });
    this.ownedMaterials.push(furMat, collarMat, detailsMat, leafMat);

    const torsoGeo = buildTorsoGeometry();
    const frontLegGeo = buildFrontLegGeometry();
    const backLegGeo = buildBackLegGeometry();
    const tailGeo = buildTailGeometry();
    const headFurGeo = buildHeadFurGeometry();
    const collarGeo = buildCollarGeometry();
    const detailsGeo = buildHeadDetailsGeometry();
    const leavesGeo = buildBranchLeavesGeometry();
    this.ownedGeometries.push(torsoGeo, frontLegGeo, backLegGeo, tailGeo, headFurGeo, collarGeo, detailsGeo, leavesGeo);

    const addPart = (parent: THREE.Object3D, name: string, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.name = name;
      m.castShadow = profile.shadows;
      m.receiveShadow = true;
      parent.add(m);
      this.shadowMeshes.push(m);
      return m;
    };

    this.body.name = 'dog-body';
    this.group.add(this.body);
    addPart(this.body, 'dog-torso', torsoGeo, furMat);

    const makeLeg = (name: string, geo: THREE.BufferGeometry, x: number, y: number, z: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.name = name;
      pivot.position.set(x, y, z);
      addPart(pivot, `${name}-mesh`, geo, furMat);
      this.body.add(pivot);
      return pivot;
    };
    const fl = makeLeg('dog-leg-fl', frontLegGeo, -5.6, 21.0, -10.5);
    const fr = makeLeg('dog-leg-fr', frontLegGeo, 5.6, 21.0, -10.5);
    const bl = makeLeg('dog-leg-bl', backLegGeo, -5.8, 22.0, 13.2);
    const br = makeLeg('dog-leg-br', backLegGeo, 5.8, 22.0, 13.2);
    this.legs = [fl, fr, bl, br];

    this.tail.name = 'dog-tail';
    this.tail.position.set(0, 30.2, 19.5);
    addPart(this.tail, 'dog-tail-mesh', tailGeo, furMat);
    this.body.add(this.tail);

    this.head.name = 'dog-head';
    this.head.position.set(0, 29.8, -12.8);
    addPart(this.head, 'dog-head-fur', headFurGeo, furMat);
    addPart(this.head, 'dog-head-collar', collarGeo, collarMat);
    addPart(this.head, 'dog-head-details', detailsGeo, detailsMat);
    addPart(this.head, 'dog-branch-leaves', leavesGeo, leafMat);
    this.body.add(this.head);
  }

  /** Applies shadow-casting quality tier without rebuilding meshes. */
  setQuality(profile: QualityProfile): void {
    for (const m of this.shadowMeshes) m.castShadow = profile.shadows;
  }

  /** Updates world placement, visibility and articulated idle/run/bite poses with zero allocations. */
  update(state: DogState, dt = 0): void {
    if (this.disposed) return;
    const visible = state.visible ?? true;
    this.group.visible = visible;
    if (!visible) return;

    const pos = state.position ?? this.defaultPlace;
    this.group.position.set(pos.x, pos.y, pos.z);
    if (state.yaw !== undefined) this.group.rotation.y = state.yaw;

    if (state.tick !== undefined) this.seconds = state.tick / TICK_RATE;
    else this.seconds += Math.max(0, dt);
    const t = this.seconds;

    const [fl, fr, bl, br] = this.legs;
    if (state.pose === 'run') {
      const swingA = Math.sin(t * 15) * 0.7;
      const swingB = Math.sin(t * 15 + PI) * 0.7;
      fl.rotation.x = swingA;
      fr.rotation.x = swingB;
      bl.rotation.x = swingB;
      br.rotation.x = swingA;
      this.body.position.y = Math.abs(Math.sin(t * 15)) * 2.4;
      this.body.rotation.x = 0.06;
      this.tail.rotation.y = Math.sin(t * 16) * 0.5;
      this.tail.rotation.x = -0.18;
      this.head.rotation.set(-0.08 + Math.sin(t * 15) * 0.05, 0, 0);
    } else if (state.pose === 'bite') {
      fl.rotation.x = -0.25;
      fr.rotation.x = -0.25;
      bl.rotation.x = 0.22;
      br.rotation.x = 0.22;
      this.body.position.y = Math.max(0, Math.sin(t * 22)) * 1.2;
      this.body.rotation.x = 0.14;
      this.tail.rotation.y = Math.sin(t * 5) * 0.35;
      this.tail.rotation.x = -0.3;
      this.head.rotation.set(0.22 + Math.sin(t * 22) * 0.32, 0, Math.sin(t * 18) * 0.14);
    } else {
      fl.rotation.x = 0;
      fr.rotation.x = 0;
      bl.rotation.x = 0;
      br.rotation.x = 0;
      this.body.position.y = Math.sin(t * 2.4) * 0.35;
      this.body.rotation.x = 0;
      this.tail.rotation.y = Math.sin(t * 10) * 0.42;
      this.tail.rotation.x = 0.08;
      this.head.rotation.set(Math.sin(t * 1.8) * 0.05, Math.sin(t * 0.9) * 0.12, Math.sin(t * 1.1) * 0.06);
    }
  }

  /** Disposes every geometry, material and canvas texture once (idempotent). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    this.group.clear();
    for (const geo of this.ownedGeometries) geo.dispose();
    for (const mat of this.ownedMaterials) mat.dispose();
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
    this.ownedTextures.length = 0;
    this.shadowMeshes.length = 0;
  }
}
