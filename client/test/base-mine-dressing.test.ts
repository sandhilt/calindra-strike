import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildBase } from '../../shared/src/maps/base/index.ts';
import { MINE_DRESSING, mineRockBounds, mineRockPatches } from '../../shared/src/maps/base/mine-dressing.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { MineDressingView } from '../src/game/render/base-mine-dressing.ts';

const map = buildBase();

test('the mine dressing is a few draw calls with no light, no shadow and no coplanar face', (t) => {
  const view = new MineDressingView(map);
  t.after(() => view.dispose());
  let draws = 0;
  view.group.traverse((o) => {
    assert.ok(!(o instanceof THREE.Light));
    assert.equal(o.castShadow, false);
    if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) draws++;
  });
  assert.ok(draws <= 9, `${draws} draw calls (six existing, three added)`);
  for (const name of ['mine-rock-skin', 'mine-tools', 'mine-mineral-glow']) assert.ok(view.group.getObjectByName(name), `${name} is present`);
  assert.deepEqual(coplanarFaces(view.group).map(({ a, b, at }) => [a.name, b.name, at]), []);
  let added = 0, total = 0;
  for (const mesh of view.group.children) {
    assert.ok(mesh instanceof THREE.Mesh);
    const triangles = (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
    total += triangles;
    if (['mine-rock-skin', 'mine-tools', 'mine-mineral-glow'].includes(mesh.name)) added += triangles;
  }
  // Each original 14-triangle cone becomes three 42-triangle, three-ring mineral spikes.
  added += MINE_DRESSING.spikes.length * (126 - 14);
  assert.ok(added <= 25000, `${added} added triangles`);
  t.diagnostic(`${draws} draws (${draws - 6} added); ${total} triangles (${added} added)`);
});

test('the rock skin has a solid backing, clears map objects, and covers both the hall and tunnels', () => {
  const before = JSON.stringify(map.boxes);
  const patches = mineRockPatches(map);
  assert.ok(patches.filter(p => p.relief).length > 100, 'substantial rock faces, not just isolated boulders');
  assert.ok(patches.some(p => !p.relief), 'the rock goes on flat where something stands in the way');
  assert.ok(patches.some(p => p.ceiling && Math.abs(p.at.x) < 1000));
  assert.ok(patches.some(p => !p.ceiling && Math.abs(p.at.x) > 1100));
  for (const patch of patches) {
    const bounds = mineRockBounds(patch);
    const { at, normal: n } = patch;
    const behind = { x: at.x - n.x, y: at.y - n.y, z: at.z - n.z };
    assert.ok(map.boxes.some(b => b.solid && behind.x >= b.min.x && behind.x <= b.max.x && behind.y >= b.min.y && behind.y <= b.max.y && behind.z >= b.min.z && behind.z <= b.max.z), `unbacked skin at ${JSON.stringify(at)}`);
    if (patch.relief) assert.ok(!map.boxes.some(b => b.solid && bounds.min.x < b.max.x && bounds.max.x > b.min.x && bounds.min.y < b.max.y && bounds.max.y > b.min.y && bounds.min.z < b.max.z && bounds.max.z > b.min.z), `skin inside a map object at ${JSON.stringify(at)}`);
  }
  assert.equal(JSON.stringify(map.boxes), before, 'no collision or map mutation');
});

test('every added vertex stays within its reserved shallow wall or ceiling volume', (t) => {
  const view = new MineDressingView(map);
  t.after(() => view.dispose());
  const bounds = mineRockPatches(map).map(mineRockBounds);
  for (const mesh of view.group.children) {
    if (!(mesh instanceof THREE.Mesh) || !['mine-rock-skin', 'mine-tools', 'mine-mineral-glow'].includes(mesh.name)) continue;
    const positions = mesh.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      assert.ok(bounds.some(b => x >= b.min.x - 0.001 && x <= b.max.x + 0.001 && y >= b.min.y - 0.001 && y <= b.max.y + 0.001 && z >= b.min.z - 0.001 && z <= b.max.z + 0.001), `${mesh.name} outside the reserved volume at ${x},${y},${z}`);
    }
  }
});

test('rebuilding the cave is deterministic and disposing it releases every merged resource', () => {
  const first = new MineDressingView(map);
  const second = new MineDressingView(map);
  let geometries = 0, materials = 0;
  const count = first.group.children.length;
  for (const node of first.group.children) {
    assert.ok(node instanceof THREE.Mesh);
    const other = second.group.getObjectByName(node.name);
    assert.ok(other instanceof THREE.Mesh);
    for (const name of ['position', 'color']) {
      assert.deepEqual(node.geometry.getAttribute(name).array, other.geometry.getAttribute(name).array);
    }
    node.geometry.addEventListener('dispose', () => geometries++);
    assert.ok(node.material instanceof THREE.Material);
    node.material.addEventListener('dispose', () => materials++);
  }
  first.dispose();
  second.dispose();
  assert.equal(geometries, count);
  assert.equal(materials, count);
  assert.equal(first.group.children.length, 0);
});
