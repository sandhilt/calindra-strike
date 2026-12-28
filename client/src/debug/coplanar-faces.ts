import { Box3, Matrix4, Mesh, Object3D, Vector3, type BufferAttribute, type InstancedMesh, type InterleavedBufferAttribute, type Material } from 'three';

/**
 * Coplanar faces: two faces that face the same way, lie within `COPLANAR_DISTANCE_UNITS` of one plane and overlap, and are drawn
 * with different appearances (a different material, or different vertex colours on the same material). The depth buffer cannot
 * order them, so they z-fight and flicker. Faces with an identical appearance are not reported: they cannot be told apart on
 * screen, whichever wins the pixel. Debug mode highlights the hits, and the tests hold the shipped models and maps clean.
 */

/** Faces closer than this (world units) are one plane to the depth buffer at the game's near and far planes. */
export const COPLANAR_DISTANCE_UNITS = 0.02;
/** Two faces must overlap by more than this (units) along every axis, so faces that only touch at an edge are not reported. */
export const OVERLAP_DEPTH_UNITS = 0.01;

export type Vec3 = readonly [number, number, number];

/** One triangle as plain numbers, so the pairing rules need no three.js. */
export interface PlanarFace {
  /** The caller's index for the face's owner (a mesh), returned as is in a pair. */
  owner: number;
  /** How the face is drawn: the material and, when it has them, the vertex colours. Equal appearances never fight visibly. */
  finish: string;
  corners: readonly [Vec3, Vec3, Vec3];
  /** Unit normal of the triangle. */
  normal: Vec3;
  /** Offset of the plane: normal · corner. */
  offset: number;
  min: Vec3;
  max: Vec3;
}

/** One pair of coplanar triangles and where they meet (world units). */
export interface PlanarPair {
  a: number;
  b: number;
  distance: number;
  /** Centre of the box the two overlap in. */
  at: Vec3;
  /** Area of that box within the plane (units squared). */
  area: number;
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Overlap depth of two triangles along the edge axes of both: the least overlap, or 0 when an axis separates them. */
export function overlapDepth(a: PlanarFace, b: PlanarFace): number {
  let least = Infinity;
  for (const t of [a, b]) {
    for (let k = 0; k < 3; k++) {
      const axis = cross(t.normal, sub(t.corners[(k + 1) % 3], t.corners[k]));
      const length = Math.hypot(axis[0], axis[1], axis[2]);
      if (length === 0) continue;
      const u: Vec3 = [axis[0] / length, axis[1] / length, axis[2] / length];
      const range = (face: PlanarFace): [number, number] => {
        const v = face.corners.map((c) => dot(c, u));
        return [Math.min(...v), Math.max(...v)];
      };
      const [a0, a1] = range(a);
      const [b0, b1] = range(b);
      const depth = Math.min(a1, b1) - Math.max(a0, b0);
      if (depth <= OVERLAP_DEPTH_UNITS) return 0;
      least = Math.min(least, depth);
    }
  }
  return least;
}

/** Faces are grouped by their unit normal, rounded to this step: parallel faces land in one group. */
const NORMAL_STEP = 1e-3;
const normalKey = (n: Vec3): string => n.map((c) => Math.round(c / NORMAL_STEP)).join(',');

/**
 * Every pair of faces that z-fights. Faces are grouped by normal and by plane (offsets within one tolerance band, with the
 * next band joined so that a pair straddling two bands is found once). Inside a group they are swept along the axis where
 * their boxes are spread out, so only boxes that overlap in that axis are compared.
 */
export function findCoplanarPairs(faces: readonly PlanarFace[]): PlanarPair[] {
  const byNormal = new Map<string, Map<number, number[]>>();
  faces.forEach((face, i) => {
    const key = normalKey(face.normal);
    const bands = byNormal.get(key) ?? new Map<number, number[]>();
    byNormal.set(key, bands);
    const band = Math.floor(face.offset / COPLANAR_DISTANCE_UNITS);
    const members = bands.get(band);
    if (members) members.push(i);
    else bands.set(band, [i]);
  });
  const pairs: PlanarPair[] = [];
  for (const bands of byNormal.values()) {
    for (const [band, members] of bands) {
      // A pair is reported from its lower band: the list of band b holds band b and b + 1, and only pairs with a member in b.
      const list = [...members, ...(bands.get(band + 1) ?? [])];
      if (list.length < 2) continue;
      const axis = widestAxis(faces, list);
      list.sort((i, j) => faces[i].min[axis] - faces[j].min[axis]);
      for (let p = 0; p < list.length; p++) {
        const a = faces[list[p]];
        for (let q = p + 1; q < list.length && faces[list[q]].min[axis] < a.max[axis]; q++) {
          const b = faces[list[q]];
          if (!inBand(a, band) && !inBand(b, band)) continue;
          if (a.finish === b.finish) continue;
          const distance = Math.abs(a.offset - b.offset);
          if (distance > COPLANAR_DISTANCE_UNITS || overlapDepth(a, b) === 0) continue;
          const lo = [0, 1, 2].map((k) => Math.max(a.min[k], b.min[k]));
          const hi = [0, 1, 2].map((k) => Math.min(a.max[k], b.max[k]));
          const spread = hi.map((h, k) => h - lo[k]).sort((x, y) => y - x);
          pairs.push({
            a: a.owner, b: b.owner, distance,
            at: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
            area: spread[0] * spread[1],
          });
        }
      }
    }
  }
  return pairs;
}

const inBand = (face: PlanarFace, band: number): boolean => Math.floor(face.offset / COPLANAR_DISTANCE_UNITS) === band;

function widestAxis(faces: readonly PlanarFace[], list: readonly number[]): 0 | 1 | 2 {
  let best: 0 | 1 | 2 = 0;
  let bestSpread = -Infinity;
  for (const k of [0, 1, 2] as const) {
    let lo = Infinity, hi = -Infinity;
    for (const i of list) {
      lo = Math.min(lo, faces[i].min[k]);
      hi = Math.max(hi, faces[i].max[k]);
    }
    if (hi - lo > bestSpread) { bestSpread = hi - lo; best = k; }
  }
  return best;
}

export interface CoplanarSurface {
  mesh: Mesh;
  /** The mesh's name, or its geometry type when it has none. */
  name: string;
  /** Its material's name, or type and colour. */
  material: string;
  /** The mesh's world bounds (units). */
  bounds: { min: Vec3; max: Vec3 };
}

/**
 * One hit per pair of meshes. `at` is the world position of the centre of the largest overlap, where the two meshes meet, and
 * `pulled` says one of them is drawn toward the eye (a negative polygon offset): that side wins every pixel, so a rune pressed
 * on its host does not flicker.
 */
export interface CoplanarHit {
  a: CoplanarSurface;
  b: CoplanarSurface;
  at: Vec3;
  distance: number;
  /** Triangle pairs between the two meshes. */
  contacts: number;
  pulled: boolean;
}

function visibleChain(node: Object3D): boolean {
  for (let up: Object3D | null = node; up; up = up.parent) if (!up.visible) return false;
  return true;
}

function describeMaterial(material: Material): string {
  if (material.name) return material.name;
  const colour = (material as Material & { color?: { getHexString(): string } }).color;
  return colour ? `${material.type}#${colour.getHexString()}` : material.type;
}

const materialsOf = (mesh: Mesh): Material[] => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]);

const pulledToward = (mesh: Mesh): boolean =>
  materialsOf(mesh).some((m) => m.polygonOffset && (m.polygonOffsetFactor < 0 || m.polygonOffsetUnits < 0));

/** The appearance of a triangle: its material and its three vertex colours, if the geometry has them. */
function finishAt(colours: BufferAttribute | InterleavedBufferAttribute | null, vertices: readonly number[], uuids: string): string {
  if (!colours) return uuids;
  return uuids + '|' + vertices.map((v) => [0, 1, 2].map((k) => Math.round(colours.getComponent(v, k) * 255)).join(',')).join(';');
}

/** Triangles of one mesh (or of each instance of an instanced mesh) placed in the world. */
function facesOf(mesh: Mesh, owner: number, out: PlanarFace[]): void {
  const pos = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.getIndex();
  const colours = mesh.geometry.getAttribute('color') ?? null;
  const uuids = materialsOf(mesh).map((m) => m.uuid);
  // A mesh with material groups draws each triangle with its group's material.
  // With one material the groups are ignored, as three.js does (every BoxGeometry has six groups).
  const materialAt = (first: number): string => {
    if (!Array.isArray(mesh.material)) return uuids[0];
    const group = mesh.geometry.groups.find((g) => first >= g.start && first < g.start + g.count);
    return uuids[group?.materialIndex ?? 0] ?? '';
  };
  const count = index ? index.count : pos.count;
  const transforms: Matrix4[] = [];
  if ((mesh as InstancedMesh).isInstancedMesh) {
    const instanced = mesh as InstancedMesh;
    for (let i = 0; i < instanced.count; i++) {
      const m = new Matrix4();
      instanced.getMatrixAt(i, m);
      transforms.push(m.premultiply(mesh.matrixWorld));
    }
  } else {
    transforms.push(mesh.matrixWorld);
  }
  const v = new Vector3();
  for (const transform of transforms) {
    for (let i = 0; i < count; i += 3) {
      const vertices = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      const corners = vertices.map((at) => v.fromBufferAttribute(pos, at).applyMatrix4(transform).toArray() as unknown as Vec3) as unknown as [Vec3, Vec3, Vec3];
      const n = cross(sub(corners[1], corners[0]), sub(corners[2], corners[0]));
      const length = Math.hypot(n[0], n[1], n[2]);
      if (length * length < 1e-12) continue;
      const normal: Vec3 = [n[0] / length, n[1] / length, n[2] / length];
      out.push({
        owner, finish: finishAt(colours, vertices, materialAt(i)), corners, normal, offset: dot(normal, corners[0]),
        min: [0, 1, 2].map((k) => Math.min(...corners.map((c) => c[k]))) as unknown as Vec3,
        max: [0, 1, 2].map((k) => Math.max(...corners.map((c) => c[k]))) as unknown as Vec3,
      });
    }
  }
}

function surfaceOf(mesh: Mesh): CoplanarSurface {
  const box = new Box3().setFromObject(mesh);
  return {
    mesh,
    name: mesh.name || mesh.geometry.type,
    material: describeMaterial(materialsOf(mesh)[0]),
    bounds: { min: box.min.toArray() as unknown as Vec3, max: box.max.toArray() as unknown as Vec3 },
  };
}

export interface CoplanarOptions {
  /** Faces whose outward normal this accepts are left out: undersides and other faces no player can see from where they stand. */
  unseen?: (normal: Vec3) => boolean;
}

/**
 * The coplanar faces of a scene, one hit per pair of meshes. Invisible meshes (and their children) are not checked, nor are the
 * faces `options.unseen` names.
 */
export function coplanarFaces(root: Object3D, options: CoplanarOptions = {}): CoplanarHit[] {
  root.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  const faces: PlanarFace[] = [];
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || !visibleChain(mesh)) return;
    facesOf(mesh, meshes.push(mesh) - 1, faces);
  });
  const unseen = options.unseen;
  const seen = unseen ? faces.filter((face) => !unseen(face.normal)) : faces;
  const hits = new Map<string, { hit: CoplanarHit; area: number }>();
  for (const pair of findCoplanarPairs(seen)) {
    const key = Math.min(pair.a, pair.b) + '|' + Math.max(pair.a, pair.b);
    const seen = hits.get(key);
    if (seen) {
      seen.hit.contacts++;
      if (pair.area > seen.area) {
        seen.area = pair.area;
        Object.assign(seen.hit, { at: pair.at, distance: pair.distance });
      }
      continue;
    }
    const a = meshes[pair.a], b = meshes[pair.b];
    const hit: CoplanarHit = {
      a: surfaceOf(a), b: surfaceOf(b), at: pair.at, distance: pair.distance, contacts: 1,
      pulled: pulledToward(a) || pulledToward(b),
    };
    hits.set(key, { hit, area: pair.area });
  }
  return [...hits.values()].map(({ hit }) => hit);
}
