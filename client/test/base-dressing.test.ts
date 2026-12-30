import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import * as THREE from 'three';
import { FUEL_POOL } from '../../shared/src/maps/base/fuel-pool.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { BaseDressingView } from '../src/game/render/base-dressing.ts';

const map = getMaps().find((candidate) => candidate.id === 'base')!;

/** The bounds of each connected drawing in a merged mesh would be costly: the vertices are enough to find a piece. */
function vertices(root: THREE.Object3D): THREE.Vector3[] {
  const found: THREE.Vector3[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments)) return;
    const at = o.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) found.push(new THREE.Vector3().fromBufferAttribute(at, i));
  });
  return found;
}

test('the dressing is a handful of draw calls with no light, no shadow and no coplanar face', (t) => {
  const view = new BaseDressingView();
  t.after(() => view.dispose());
  let draws = 0;
  view.group.traverse((o) => {
    assert.ok(!(o instanceof THREE.Light));
    assert.equal(o.castShadow, false);
    if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) draws++;
  });
  assert.ok(draws <= 6, `${draws} draw calls`);
  assert.deepEqual(coplanarFaces(view.group), []);
});

test('the dressing is the same on both halves of the base', (t) => {
  const view = new BaseDressingView();
  t.after(() => view.dispose());
  const key = (x: number, y: number, z: number) => [x, y, z].map((v) => Math.round(v * 10) + 0).join();
  const points = vertices(view.group);
  const known = new Set(points.map((p) => key(p.x, p.y, p.z)));
  const alone = points.filter((p) => !known.has(key(-p.x, p.y, -p.z)));
  assert.equal(alone.length, 0);
});

test('a solid kerb closes each fuel pool and holds the water and the rods', (t) => {
  const view = new BaseDressingView();
  t.after(() => view.dispose());
  for (const side of [1, -1]) {
    const [x, z] = [FUEL_POOL.x * side, FUEL_POOL.z * side];
    const kerbAt = (px: number, pz: number) => map.boxes.find((b) => b.solid && b.visible && b.min.y === FUEL_POOL.y
      && b.min.x < px && b.max.x > px && b.min.z < pz && b.max.z > pz);
    for (const [dx, dz] of [[FUEL_POOL.width / 2 + 1, 0], [-FUEL_POOL.width / 2 - 1, 0], [0, FUEL_POOL.depth / 2 + 1], [0, -FUEL_POOL.depth / 2 - 1]]) {
      const kerb = kerbAt(x + dx, z + dz);
      assert.ok(kerb && kerb.max.y > FUEL_POOL.y + FUEL_POOL.waterDepth, `kerb at ${x + dx}, ${z + dz}`);
    }
    const inPool = vertices(view.group).filter((p) => Math.hypot(p.x - x, p.z - z) < 160 && Math.abs(p.y - FUEL_POOL.y) < 60);
    assert.ok(inPool.length > 15 * 24);
    assert.ok(inPool.every((p) => Math.abs(p.x - x) <= FUEL_POOL.width / 2 + 0.01 && Math.abs(p.z - z) <= FUEL_POOL.depth / 2 + 0.01));
  }
});
