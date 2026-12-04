import { Mesh, Object3D, Vector3 } from 'three';

/** Planes closer than this (model units) are the same plane to the depth buffer on a viewmodel. */
export const COPLANAR_DISTANCE_UNITS = 0.02;
/** A normal this close to parallel counts as the same direction. */
const PARALLEL_DOT = 0.9999;
/** Two faces must overlap by more than this (model units) along every axis, so faces that only touch at an edge are not reported. */
const OVERLAP_DEPTH_UNITS = 0.01;

interface Tri { mesh: Mesh; p: [Vector3, Vector3, Vector3]; n: Vector3; d: number }
export interface CoplanarPair { a: Mesh; b: Mesh; distance: number }

function trianglesOf(root: Object3D): Tri[] {
  root.updateMatrixWorld(true);
  const out: Tri[] = [];
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    for (let up: Object3D | null = mesh; up; up = up.parent) if (!up.visible) return;
    const pos = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.getIndex();
    const count = index ? index.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      const p = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld)) as [Vector3, Vector3, Vector3];
      const n = new Vector3().subVectors(p[1], p[0]).cross(new Vector3().subVectors(p[2], p[0]));
      if (n.lengthSq() < 1e-12) continue;
      n.normalize();
      out.push({ mesh, p, n, d: n.dot(p[0]) });
    }
  });
  return out;
}

/** Overlap depth of two triangles seen along their shared normal: the smallest overlap over the edge axes of both, or 0 when one axis separates them. */
function overlapDepth(a: Tri, b: Tri): number {
  let least = Infinity;
  for (const t of [a, b]) {
    for (let k = 0; k < 3; k++) {
      const edge = new Vector3().subVectors(t.p[(k + 1) % 3], t.p[k]);
      const axis = new Vector3().crossVectors(t.n, edge).normalize();
      const range = (tri: Tri): [number, number] => {
        const v = tri.p.map((q) => q.dot(axis));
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

/** Faces of different meshes and materials that face the same way, lie within `COPLANAR_DISTANCE_UNITS` of one plane and overlap: they z-fight and flicker. */
export function coplanarFaces(root: Object3D): CoplanarPair[] {
  const tris = trianglesOf(root);
  const found = new Map<string, CoplanarPair>();
  for (let i = 0; i < tris.length; i++) {
    for (let j = i + 1; j < tris.length; j++) {
      const a = tris[i];
      const b = tris[j];
      if (a.mesh === b.mesh || a.mesh.material === b.mesh.material || a.n.dot(b.n) < PARALLEL_DOT) continue;
      const distance = Math.abs(a.d - b.d);
      if (distance > COPLANAR_DISTANCE_UNITS || overlapDepth(a, b) === 0) continue;
      found.set(a.mesh.id + ':' + b.mesh.id, { a: a.mesh, b: b.mesh, distance });
    }
  }
  return [...found.values()];
}
