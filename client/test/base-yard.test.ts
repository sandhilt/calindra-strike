import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import * as THREE from 'three';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { BaseYardView } from '../src/game/render/base-yard.ts';

const map = getMaps().find((candidate) => candidate.id === 'base')!;

function vertices(root: THREE.Object3D, names?: readonly string[]): THREE.Vector3[] {
  const found: THREE.Vector3[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || (names && !names.includes(o.name))) return;
    const at = o.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) found.push(new THREE.Vector3().fromBufferAttribute(at, i));
  });
  return found;
}

test('the yard is a few draw calls with no coplanar face and no light', (t) => {
  const view = new BaseYardView(map.boxes);
  t.after(() => view.dispose());
  let draws = 0;
  view.group.traverse((o) => {
    assert.ok(!(o instanceof THREE.Light));
    if (o instanceof THREE.Mesh) draws++;
  });
  assert.ok(draws <= 6, `${draws} draw calls`);
  assert.deepEqual(coplanarFaces(view.group).map(({ a, b, at }) => [a.name, b.name, at]), []);
});

test('no cooling tower stands where a player can walk: each one is wholly beyond the desert', (t) => {
  const view = new BaseYardView(map.boxes);
  t.after(() => view.dispose());
  const { maxX, maxZ } = map.bounds;
  const towers = vertices(view.group, ['yard-towers']);
  assert.ok(towers.length > 0);
  assert.equal(towers.filter((p) => Math.abs(p.x) > maxX || Math.abs(p.z) > maxZ).length, towers.length);
});

test('disposal frees each material once, the one two meshes share included', () => {
  const view = new BaseYardView(map.boxes);
  const freed = new Map<THREE.Material, number>();
  view.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || freed.has(o.material)) return;
    freed.set(o.material, 0);
    o.material.addEventListener('dispose', () => freed.set(o.material, freed.get(o.material)! + 1));
  });
  view.dispose();
  assert.ok(freed.size > 0);
  assert.deepEqual([...freed.values()], [...freed.values()].map(() => 1));
});
