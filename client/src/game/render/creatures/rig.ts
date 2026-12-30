// Builder with bones. Every piece lands in ONE geometry with flat vertex colours and skin weights: one draw call per creature.
import * as THREE from 'three';

export { THREE };

/** A position in the creature's own (rest) coordinates. */
export type Point = readonly number[];
/** Skin weight of one vertex: bone `first`, bone `second`, and the share (0..1) that goes to `second`. */
export type Weight = readonly [first: number, second: number, share: number];
export type Bind = (geometry: THREE.BufferGeometry, vertex: number) => Weight;

/** Offset, Euler rotation and scale of a piece, in the creature's units. Missing fields are neutral. */
export interface Placement {
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly rz?: number;
  readonly sx?: number;
  readonly sy?: number;
  readonly sz?: number;
}

interface Chain {
  readonly first: number;
  readonly n: number;
}

interface BoneSpec {
  readonly name: string;
  readonly parent: number;
  readonly at: THREE.Vector3;
}

interface Part {
  readonly g: THREE.BufferGeometry;
  readonly color: THREE.Color;
  readonly weights: readonly Weight[];
}

interface TubeInfo {
  readonly segments: number;
  readonly sides: number;
}

/** The tube shape of each taper() geometry, read by along(name, null). */
const TUBES = new WeakMap<THREE.BufferGeometry, TubeInfo>();

/** A geometry with its skinned mesh, the Pose that animate() receives, and its triangle count. */
export interface Built {
  readonly mesh: THREE.SkinnedMesh;
  readonly pose: Pose;
  readonly tris: number;
}

/** A rest-space point as a Vector3. */
export const vec = (p: Point): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);

const curveOf = (points: readonly Point[]): THREE.CatmullRomCurve3 =>
  new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));

export class Builder {
  /** Scale the whole creature with group.scale; joints and pieces follow. */
  readonly group = new THREE.Group();
  private readonly bones: BoneSpec[] = [{ name: 'root', parent: -1, at: new THREE.Vector3() }];
  private readonly index = new Map<string, number>([['root', 0]]);
  private readonly chains = new Map<string, Chain>();
  private readonly parts: Part[] = [];
  private bind: Bind = () => [0, 0, 0];

  /** Declares a joint. `at` = pivot in the creature's own (rest) coordinates. Rotations of the bone turn its pieces and its children around it. */
  bone(name: string, at: Point, parent = 'root'): string {
    if (this.index.has(name)) throw new Error('bone twice: ' + name);
    const parentIndex = this.boneIndex(parent);
    this.index.set(name, this.bones.length);
    this.bones.push({ name, parent: parentIndex, at: new THREE.Vector3(at[0], at[1], at[2]) });
    return name;
  }

  /** Declares n joints (name0, name1, ...) equally spaced along the curve through points, for tentacles, tails and spines. */
  chain(name: string, points: readonly Point[], n: number, parent = 'root'): string {
    const curve = curveOf(points);
    const first = this.bones.length;
    for (let i = 0; i < n; i++) {
      const p = curve.getPointAt(i / n);
      this.bone(name + i, [p.x, p.y, p.z], i ? name + (i - 1) : parent);
    }
    this.chains.set(name, { first, n });
    return name;
  }

  /** Pieces added inside fn follow one bone rigidly. */
  on(name: string, fn: () => void): void {
    const i = this.boneIndex(name);
    this.scope(() => [i, i, 0], fn);
  }

  /** Pieces added inside fn follow a chain: u = 0..1 places a rigid piece (ring, cup, plug) at that share of it; u = null bends a taper() tube along it. */
  along(name: string, u: number | null, fn: () => void): void {
    const chain = this.chains.get(name);
    if (!chain) throw new Error('no chain: ' + name);
    const at = (s: number): Weight => {
      const f = Math.max(0, Math.min(chain.n - 1, s * chain.n - 0.5)), i = Math.floor(f);
      return [chain.first + i, chain.first + Math.min(chain.n - 1, i + 1), f - i];
    };
    this.scope((geometry, vertex) => {
      if (u !== null) return at(u);
      const tube = TUBES.get(geometry);
      if (!tube) throw new Error('along(..., null) needs a taper() tube');
      return at(Math.floor(vertex / (tube.sides + 1)) / tube.segments);
    }, fn);
  }

  /** Pieces added inside fn take their weights from bind(geometry, vertex). */
  scope(bind: Bind, fn: () => void): void {
    const before = this.bind;
    this.bind = bind;
    try {
      fn();
    } finally {
      this.bind = before;
    }
  }

  /** Index of a declared bone, for code that weighs vertices by bone number. */
  boneIndex(name: string): number {
    const i = this.index.get(name);
    if (i === undefined) throw new Error('no bone: ' + name);
    return i;
  }

  add(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: Placement = {}): void {
    const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = at;
    const bind = this.bind;
    const n = geometry.getAttribute('position').count;
    const weights = Array.from({ length: n }, (_, i) => bind(geometry, i));
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    this.parts.push({ g: geometry.clone().applyMatrix4(matrix), color: new THREE.Color(color), weights });
  }

  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, at?: Placement): void {
    this.add(new THREE.BoxGeometry(w, h, d), color, at);
  }

  cylinder(top: number, bottom: number, h: number, segments: number, color: THREE.ColorRepresentation, at?: Placement): void {
    this.add(new THREE.CylinderGeometry(top, bottom, h, segments), color, at);
  }

  /** Merges every piece into one SkinnedMesh with the given material and returns it with its Pose. `neon` pairs a light's rest colour with the colour it glows in, baked into the `neon` attribute; `spill` is the share of it that lands on the shell nearby. */
  finish(material: THREE.Material, neon: readonly (readonly [number, number])[] = [], spill = SPILL_SHARE): Built {
    const lit = new Map(neon.map(([rest, on]) => [rest, new THREE.Color(on)]));
    const pos: number[] = [], nor: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [];
    this.group.updateMatrix();
    const bonesAt = this.bones.map((spec) => spec.at.clone().applyMatrix4(this.group.matrix));
    for (const part of this.parts) {
      const { color, weights } = part;
      const g = part.g.applyMatrix4(this.group.matrix);
      const base = pos.length / 3;
      const p = g.getAttribute('position'), m = g.getAttribute('normal');
      for (let i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i), p.getZ(i));
        nor.push(m.getX(i), m.getY(i), m.getZ(i));
        col.push(color.r, color.g, color.b);
        const [a, b, f] = weights[i];
        si.push(a, b, 0, 0);
        sw.push(1 - f, f, 0, 0);
      }
      if (g.index) for (const i of g.index.array) idx.push(base + i);
      else for (let i = 0; i < p.count; i++) idx.push(base + i);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('neon', new THREE.Float32BufferAttribute(bakeNeon(this.parts, lit, spill), 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    geo.setIndex(idx);
    const bones = this.bones.map((spec) => {
      const o = new THREE.Bone();
      o.name = spec.name;
      return o;
    });
    this.bones.forEach((spec, i) => {
      if (spec.parent >= 0) {
        bones[i].position.copy(bonesAt[i]).sub(bonesAt[spec.parent]);
        bones[spec.parent].add(bones[i]);
      } else {
        bones[i].position.copy(bonesAt[i]);
      }
    });
    const mesh = new THREE.SkinnedMesh(geo, material);
    mesh.add(bones[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
    mesh.frustumCulled = false;
    return { mesh, pose: new Pose(bones, this.index, this.chains), tris: idx.length / 3 };
  }
}

/** How far a light reaches the shell around it (units), and the most of its colour that lands there (tuning). */
const SPILL_UNITS = 9;
const SPILL_SHARE = 0.24;
/** Points taken on each light to stand for its shape. */
const SPILL_SAMPLES = 4;

/** Neon colour of every vertex: its own when the piece is a light, else what the lights nearby throw on it. Baked in the rest pose, so it costs nothing per frame. */
function bakeNeon(parts: readonly Part[], lit: ReadonlyMap<number, THREE.Color>, spill: number): number[] {
  const lamps: { x: number; y: number; z: number; on: THREE.Color }[] = [];
  for (const { g, color } of parts) {
    const on = lit.get(color.getHex());
    if (!on) continue;
    const p = g.getAttribute('position');
    for (let k = 0; k < SPILL_SAMPLES; k++) {
      const i = Math.floor((k + 0.5) * p.count / SPILL_SAMPLES);
      lamps.push({ x: p.getX(i), y: p.getY(i), z: p.getZ(i), on });
    }
  }
  const out: number[] = [];
  for (const { g, color } of parts) {
    const on = lit.get(color.getHex());
    const p = g.getAttribute('position');
    // Dark paint returns little light, so a black eye socket stays black around its lit iris.
    const paint = Math.min(1, 0.12 + 5 * (0.3 * color.r + 0.6 * color.g + 0.1 * color.b));
    for (let i = 0; i < p.count; i++) {
      if (on) {
        out.push(on.r, on.g, on.b);
        continue;
      }
      let r = 0, green = 0, b = 0;
      for (const lamp of lamps) {
        const d2 = (p.getX(i) - lamp.x) ** 2 + (p.getY(i) - lamp.y) ** 2 + (p.getZ(i) - lamp.z) ** 2;
        if (d2 >= SPILL_UNITS ** 2) continue;
        const share = paint * spill * (1 - Math.sqrt(d2) / SPILL_UNITS) ** 2;
        r = Math.max(r, lamp.on.r * share);
        green = Math.max(green, lamp.on.g * share);
        b = Math.max(b, lamp.on.b * share);
      }
      out.push(r, green, b);
    }
  }
  return out;
}

/** What animate(pose, t, hot) moves. All bones are back at rest before each call; axes are the creature's own (x right, y up, z to the viewer). */
export class Pose {
  readonly bones: THREE.Bone[];
  private readonly index: ReadonlyMap<string, number>;
  private readonly chains: ReadonlyMap<string, Chain>;
  private readonly rest: THREE.Vector3[];

  constructor(bones: THREE.Bone[], index: ReadonlyMap<string, number>, chains: ReadonlyMap<string, Chain>) {
    this.bones = bones;
    this.index = index;
    this.chains = chains;
    this.rest = bones.map((b) => b.position.clone());
  }

  reset(): void {
    this.bones.forEach((b, i) => {
      b.position.copy(this.rest[i]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    });
  }

  bone(name: string): THREE.Bone {
    const i = this.index.get(name);
    if (i === undefined) throw new Error('no bone: ' + name);
    return this.bones[i];
  }

  /** Rotation in radians around the pivot. */
  turn(name: string, x = 0, y = 0, z = 0): void {
    this.bone(name).rotation.set(x, y, z);
  }

  /** Offset from rest. */
  move(name: string, x = 0, y = 0, z = 0): void {
    const b = this.bone(name);
    b.position.x += x;
    b.position.y += y;
    b.position.z += z;
  }

  /** Children scale too. Use it to blink an eye (y near 0.1), pulse a light, breathe. */
  size(name: string, x = 1, y = x, z = x): void {
    this.bone(name).scale.set(Math.max(0.001, x), Math.max(0.001, y), Math.max(0.001, z));
  }

  /** Every bone's name: the Sandbox closes the eyes of a creature by name (`eye`, `iris`, `pupil`). */
  names(): string[] {
    return [...this.index.keys()];
  }

  /** fn(i, k) returns [rx, ry, rz] of joint i, with k = 0 at the base and 1 at the tip. Rotations add up along the chain, so keep each small. */
  wave(chain: string, fn: (i: number, k: number) => readonly [number, number, number]): void {
    const c = this.chains.get(chain);
    if (!c) throw new Error('no chain: ' + chain);
    for (let i = 0; i < c.n; i++) this.bones[c.first + i].rotation.set(...fn(i, i / Math.max(1, c.n - 1)));
  }
}

/** Everything repeats every LOOP seconds, so a clip can loop. */
export const LOOP = 6;
/** Sine that repeats `times` (a whole number) per LOOP, phase in turns. */
export const osc = (t: number, times: number, phase = 0): number => Math.sin(2 * Math.PI * (t * Math.round(times) / LOOP + phase));
/** calm value to agitated value. */
export const mix = (calm: number, agitated: number, hot: number): number => calm + (agitated - calm) * hot;
/** 0..1 bump of `width` seconds centred at second `at` of the loop: blinks, snaps, twitches. */
export const bump = (t: number, at: number, width: number): number => {
  let d = Math.abs(((t % LOOP) + LOOP) % LOOP - at);
  d = Math.min(d, LOOP - d);
  return d >= width / 2 ? 0 : 0.5 + 0.5 * Math.cos(2 * Math.PI * d / width);
};

/** A tapered tentacle through points, from radius r0 to r1. */
export function taper(points: readonly Point[], r0: number, r1: number, segments = 24, sides = 8): THREE.TubeGeometry {
  const path = curveOf(points);
  const g = new THREE.TubeGeometry(path, segments, 1, sides);
  const pos = g.getAttribute('position');
  for (let i = 0; i <= segments; i++) {
    const c = path.getPointAt(i / segments), r = r0 + (r1 - r0) * i / segments;
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      pos.setXYZ(k, c.x + (pos.getX(k) - c.x) * r, c.y + (pos.getY(k) - c.y) * r, c.z + (pos.getZ(k) - c.z) * r);
    }
  }
  g.computeVertexNormals();
  return markTube(g, segments, sides);
}

/** Records the tube shape of a geometry built from a tube path, so along(name, null) can bend it. */
export function markTube<G extends THREE.BufferGeometry>(g: G, segments: number, sides: number): G {
  TUBES.set(g, { segments, sides });
  return g;
}
