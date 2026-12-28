import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { coplanarFaces, findCoplanarPairs, overlapDepth, type PlanarFace, type Vec3 } from '../src/debug/coplanar-faces.ts';

/** A square of side `size` lying in the plane z = `z` (normal +z when `up`, else -z), as two triangles of plain numbers. */
function square(owner: number, finish: string, z: number, x0 = 0, y0 = 0, size = 4, up = true): PlanarFace[] {
  const n: Vec3 = [0, 0, up ? 1 : -1];
  const quad: [Vec3, Vec3, Vec3, Vec3] = [[x0, y0, z], [x0 + size, y0, z], [x0 + size, y0 + size, z], [x0, y0 + size, z]];
  const tris: [Vec3, Vec3, Vec3][] = [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]];
  return tris.map((corners) => {
    const min = [0, 1, 2].map((k) => Math.min(...corners.map((c) => c[k]))) as unknown as Vec3;
    const max = [0, 1, 2].map((k) => Math.max(...corners.map((c) => c[k]))) as unknown as Vec3;
    return { owner, finish, corners, normal: n, offset: n[2] * z, min, max };
  });
}

test('two overlapping squares in one plane with different finishes z-fight', () => {
  const pairs = findCoplanarPairs([...square(0, 'white', 1), ...square(1, 'lime', 1, 2, 2)]);
  assert.ok(pairs.length >= 1);
  assert.deepEqual(new Set(pairs.map((p) => [p.a, p.b].sort().join())), new Set(['0,1']));
});

test('faces that touch only at an edge do not overlap', () => {
  assert.deepEqual(findCoplanarPairs([...square(0, 'white', 1), ...square(1, 'lime', 1, 4, 0)]), []);
});

test('an identical appearance is not reported, a different vertex colour is', () => {
  const a = square(0, 'white', 1);
  const b = square(1, 'white', 1, 1, 1);
  assert.deepEqual(findCoplanarPairs([...a, ...b]), []);
  const shaded = b.map((f) => ({ ...f, finish: 'white|0,0,0' }));
  assert.ok(findCoplanarPairs([...a, ...shaded]).length > 0);
});

test('planes 0.03 apart are separate for the depth buffer; planes within 0.02 fight', () => {
  assert.deepEqual(findCoplanarPairs([...square(0, 'white', 1), ...square(1, 'lime', 1.03, 1, 1)]), []);
  assert.ok(findCoplanarPairs([...square(0, 'white', 1), ...square(1, 'lime', 1.015, 1, 1)]).length > 0);
});

test('a pair straddling two plane bands is found exactly as often as a pair inside one band', () => {
  const inOneBand = findCoplanarPairs([...square(0, 'white', 1.0), ...square(1, 'lime', 1.0199, 1, 1)]);
  const straddling = findCoplanarPairs([...square(0, 'white', 1.0199), ...square(1, 'lime', 1.0201, 1, 1)]);
  assert.ok(inOneBand.length > 0);
  assert.equal(straddling.length, inOneBand.length);
});

test('opposite-facing faces do not fight: only one of them can face the eye', () => {
  assert.deepEqual(findCoplanarPairs([...square(0, 'white', 1), ...square(1, 'lime', 1, 1, 1, 4, false)]), []);
});

test('the overlap depth is zero when one axis separates the triangles', () => {
  const [a] = square(0, 'white', 1, 0, 0, 4);
  const [, b] = square(1, 'white', 1, 10, 10, 4);
  assert.equal(overlapDepth(a, b), 0);
});

test('a scene: coplanar meshes are reported with their names, world position and pulled flag', () => {
  const scene = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  floor.name = 'floor';
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa5fa00 }));
  strip.name = 'lime strip';
  strip.position.set(0.5, 0, 0.5);
  scene.add(floor, strip);
  scene.updateMatrixWorld(true);
  const [hit] = coplanarFaces(scene);
  assert.ok(hit, 'one hit');
  assert.deepEqual([hit.a.name, hit.b.name].sort(), ['floor', 'lime strip']);
  assert.equal(hit.pulled, false);
  assert.ok(Math.abs(hit.at[1]) < 1e-6, 'at the floor');
  assert.ok(hit.at[0] >= 0.5 - 1e-6 && hit.at[0] <= 2 + 1e-6);
  assert.equal(hit.a.bounds.min.length, 3);
});

test('triangles of one mesh drawn with different material groups are compared by their material', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 2, 0], 3));
  geometry.addGroup(0, 3, 0);
  geometry.addGroup(3, 3, 1);
  const mesh = new THREE.Mesh(geometry, [new THREE.MeshStandardMaterial({ color: 0xff0000 }), new THREE.MeshStandardMaterial({ color: 0x00ff00 })]);
  const scene = new THREE.Group();
  scene.add(mesh);
  scene.updateMatrixWorld(true);
  // Two identical triangles in one plane: one is red and one green, so they fight within the mesh itself.
  const hits = coplanarFaces(scene);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].a.mesh, hits[0].b.mesh);
});

test('a rune pressed on its host is reported as pulled, so it does not count as a flicker', () => {
  const scene = new THREE.Group();
  const host = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial({ color: 0x333333 }));
  const rune = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xa5fa00, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  scene.add(host, rune);
  scene.updateMatrixWorld(true);
  const hits = coplanarFaces(scene);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].pulled, true);
});

test('invisible meshes are not checked', () => {
  const scene = new THREE.Group();
  const a = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial());
  const b = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial());
  b.visible = false;
  scene.add(a, b);
  scene.updateMatrixWorld(true);
  assert.deepEqual(coplanarFaces(scene), []);
});

test('instances of an instanced mesh are placed at their own matrices', () => {
  const scene = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial());
  const instanced = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshStandardMaterial({ color: 0xff0000 }), 2);
  instanced.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 0));
  instanced.setMatrixAt(1, new THREE.Matrix4().makeTranslation(50, 0, 50));
  scene.add(floor, instanced);
  scene.updateMatrixWorld(true);
  const hits = coplanarFaces(scene);
  assert.equal(hits.length, 1, 'only the instance on the floor overlaps it');
});

test('faces the caller marks unseen are left out of the scene check', () => {
  const scene = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa5fa00 }));
  scene.add(floor, strip);
  scene.updateMatrixWorld(true);
  assert.equal(coplanarFaces(scene).length, 1, 'the two faces are checked by default');
  assert.deepEqual(coplanarFaces(scene, { unseen: (n) => n[1] > 0.5 }), [], 'upward faces left out: nothing is left to fight');
  assert.equal(coplanarFaces(scene, { unseen: (n) => n[1] < -0.5 }).length, 1, 'faces that point elsewhere are still checked');
});
