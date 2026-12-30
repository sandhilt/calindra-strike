import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from '@calindra-strike/shared';
import type { QualityProfile } from './quality.ts';
import type { LavaDetail } from './volcano-lava.ts';

/**
 * Shared deterministic helpers, pooled builders and quality-budget mapping for Base Militar hazard views.
 * Zero `Math.random`, zero THREE lights, zero shadow flags, zero DOM dependencies.
 */

export const TAU = Math.PI * 2;
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
export const GOLDEN_CONJUGATE = 0.6180339887498949;
export const FAR_EYE: Vec3 = { x: 1e6, y: 1e6, z: 1e6 };

/** Quality numbers derived purely from `QualityProfile` (never branching on tier names). */
export interface HazardQuality {
  /** 1 on high, 0.75 on low, 0.5 on performance (halves particles without hiding danger). */
  readonly particleScale: number;
  /** Decorative extras (mist, water pour columns, lava embers, scorch marks): off when `eruptionFx <= 0`. */
  readonly decorations: boolean;
  /** Shader octave level passed to `LAVA_GLSL` (2 high, 1 low, 0 performance). */
  readonly lavaDetail: LavaDetail;
  /** Whether lava and green radioactive liquid shaders animate. */
  readonly lavaAnimated: boolean;
  /** Drum models of the casks carry the furniture's detail (vents, straps, label) on high and low. */
  readonly drumDetail: boolean;
  /** Whether flood water animates flat surface ripples. */
  readonly waterRipples: boolean;
}

export function hazardQualityOf(profile: QualityProfile): HazardQuality {
  const fx = clamp01(profile.eruptionFx);
  return {
    particleScale: 0.5 + 0.5 * fx,
    decorations: fx > 0,
    lavaDetail: profile.lavaDetail,
    lavaAnimated: profile.lavaAnimated,
    drumDetail: profile.furnitureDetail,
    waterRipples: profile.waterRipples,
  };
}

/** Scales a base particle budget by `particleScale`, keeping at least 1 so active hazards remain legible. */
export function budgetedCount(base: number, scale: number): number {
  return Math.max(1, Math.round(base * scale));
}

export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function smoothstep(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

/** Deterministic pseudo-random float in `[0, 1)` derived purely from integer indices (no `Math.random`). */
export function hash01(index: number, salt = 0): number {
  let h = (Math.imul(index | 0, 0x27d4eb2d) ^ Math.imul((salt | 0) + 1, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Soft fade near the camera eye so clouds/steam never blind a player walking through them. */
export function nearEyeFade(x: number, y: number, z: number, eye: Vec3, fadeRadius = 72): number {
  const dist = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
  return smoothstep(dist / fadeRadius);
}

export interface PartTransform {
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

function normalizeGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  if (geo !== source) source.dispose();
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  geo.deleteAttribute('uv');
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

/** Merges static primitives with per-vertex colour into a single draw-call geometry. */
export class ColoredBuilder {
  private readonly pieces: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, color: number, t?: PartTransform): this {
    const geo = normalizeGeometry(source);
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
    const geo = normalizeGeometry(source);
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

  get empty(): boolean {
    return this.pieces.length === 0;
  }

  merge(): THREE.BufferGeometry | null {
    if (this.pieces.length === 0) return null;
    const merged = mergeGeometries(this.pieces, false);
    for (const piece of this.pieces) piece.dispose();
    this.pieces.length = 0;
    if (!merged) throw new Error('Failed to merge hazard geometry');
    merged.computeBoundingSphere();
    return merged;
  }
}

/** Procedural soft billowy puff texture built in memory (works identically in browsers and Node). */
export function createPuffTexture(): THREE.DataTexture {
  const size = 48;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const v = ((y + 0.5) / size) * 2 - 1;
      const turn = Math.atan2(v, u);
      const folds = 0.5 * Math.sin(4.7 * u + 1.9 * Math.sin(4.1 * v + 1))
        + 0.5 * Math.sin(6.1 * v + 1.8 * Math.sin(5.3 * u + 2));
      const edge = Math.hypot(u, v) + 0.06 * Math.sin(5 * turn + 1.1) + 0.05 * folds;
      const body = smoothstep((0.94 - edge) / 0.58);
      const shade = 0.82 + 0.18 * folds;
      const off = (y * size + x) * 4;
      const lum = Math.round(255 * shade);
      pixels[off] = lum;
      pixels[off + 1] = lum;
      pixels[off + 2] = lum;
      pixels[off + 3] = Math.round(255 * body);
    }
  }
  const tex = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Single-draw-call two-layer flame cone geometry: an outer orange tongue enclosing an inner bright yellow core.
 * Using vertex colors keeps both flame layers in one `InstancedMesh`.
 */
/** Writes one jagged electric ribbon segment (two triangles, 6 vertices = 18 floats) into `positions` at `offset`. */
export function writeArcSegment(
  positions: Float32Array,
  offset: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  halfWidth: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  // Cross with up (or fallback X when nearly vertical) to get a ribbon perpendicular vector.
  let px = -dz;
  let py = 0;
  let pz = dx;
  const len = Math.hypot(px, pz);
  if (len < 1e-4) {
    px = halfWidth;
    py = 0;
    pz = 0;
  } else {
    const s = halfWidth / len;
    px *= s;
    pz *= s;
  }
  const qx = 0;
  const qy = Math.abs(dy) < 0.8 * Math.hypot(dx, dy, dz) ? halfWidth : 0;
  const qz = 0;
  const ox = px + qx;
  const oy = py + qy;
  const oz = pz + qz;
  let o = offset;
  // Tri 1: a-o, b-o, b+o
  positions[o++] = ax - ox; positions[o++] = ay - oy; positions[o++] = az - oz;
  positions[o++] = bx - ox; positions[o++] = by - oy; positions[o++] = bz - oz;
  positions[o++] = bx + ox; positions[o++] = by + oy; positions[o++] = bz + oz;
  // Tri 2: a-o, b+o, a+o
  positions[o++] = ax - ox; positions[o++] = ay - oy; positions[o++] = az - oz;
  positions[o++] = bx + ox; positions[o++] = by + oy; positions[o++] = bz + oz;
  positions[o++] = ax + ox; positions[o++] = ay + oy; positions[o++] = az + oz;
  return o;
}

/**
 * Shared decorative ground scorch decal pool used by detonated mines and burning wrecks.
 * Gated at the source by `HazardQuality.decorations` (not built on `performance`).
 */
export class ScorchPool {
  private readonly parent: THREE.Group;
  private readonly puffTex: THREE.DataTexture;
  private readonly maxCount: number;
  private mesh: THREE.InstancedMesh | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.MeshBasicMaterial | null = null;
  private readonly dummy = new THREE.Object3D();
  private used = 0;
  private lastUsed = 0;
  private enabled = false;

  constructor(parent: THREE.Group, puffTex: THREE.DataTexture, maxCount: number, quality: HazardQuality) {
    this.parent = parent;
    this.puffTex = puffTex;
    this.maxCount = maxCount;
    this.setQuality(quality);
  }

  setQuality(quality: HazardQuality): void {
    if (quality.decorations === this.enabled) return;
    this.enabled = quality.decorations;
    if (this.enabled) this.build();
    else this.drop();
  }

  beginFrame(): void {
    this.used = 0;
  }

  add(x: number, y: number, z: number, radius: number, yaw: number): void {
    if (!this.mesh || this.used >= this.maxCount) return;
    this.dummy.position.set(x, y + 0.6, z);
    this.dummy.rotation.set(0, yaw, 0);
    this.dummy.scale.set(radius, 1, radius);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(this.used++, this.dummy.matrix);
  }

  endFrame(): void {
    if (!this.mesh) return;
    if (this.used === 0 && this.lastUsed === 0) return;
    this.mesh.count = this.used;
    this.mesh.visible = this.used > 0;
    if (this.used > 0) this.mesh.instanceMatrix.needsUpdate = true;
    this.lastUsed = this.used;
  }

  dispose(): void {
    this.drop();
  }

  private build(): void {
    if (this.mesh || this.maxCount <= 0) return;
    const geo = new THREE.PlaneGeometry(2, 2);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: this.puffTex,
      color: 0x0d0a08,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, this.maxCount);
    mesh.name = 'hazards-scorch';
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.geometry = geo;
    this.material = mat;
    this.mesh = mesh;
    this.lastUsed = 0;
    this.parent.add(mesh);
  }

  private drop(): void {
    if (!this.mesh) return;
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.geometry?.dispose();
    this.material?.dispose();
    this.mesh = null;
    this.geometry = null;
    this.material = null;
    this.lastUsed = 0;
  }
}
