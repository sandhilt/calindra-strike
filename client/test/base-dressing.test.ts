import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CollisionWorld, getMaps, inYard } from '@calindra-strike/shared';
import * as THREE from 'three';
import { CISTERN } from '../../shared/src/maps/base/cistern.ts';
import { FUEL_POOL } from '../../shared/src/maps/base/fuel-pool.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { DoorSignsView, signTitle } from '../src/game/render/base-door-signs.ts';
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
  assert.deepEqual(coplanarFaces(view.group).map(({ a, b, at }) => [a.name, b.name, at]), []);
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

test('every card door has a sign on both sides, over the doorway and clear of the walls', (t) => {
  const view = new DoorSignsView(map.barriers!);
  t.after(() => view.dispose());
  const doors = map.barriers!.filter((door) => door.card);
  const at = view.mesh.geometry.getAttribute('position');
  assert.equal(at.count, doors.length * 2 * 4);
  for (let i = 0; i < at.count; i += 4) {
    const sign = new THREE.Box3();
    for (let k = 0; k < 4; k++) sign.expandByPoint(new THREE.Vector3().fromBufferAttribute(at, i + k));
    const door = doors[Math.floor(i / 8)];
    assert.ok(sign.min.y > door.y + door.height);
    assert.ok(!map.boxes.some((b) => b.visible && b.min.x < sign.max.x + 0.1 && b.max.x > sign.min.x - 0.1
      && b.min.y < sign.max.y && b.max.y > sign.min.y && b.min.z < sign.max.z + 0.1 && b.max.z > sign.min.z - 0.1), door.name);
  }
});

test('a sign writes the room without its article', () => {
  assert.equal(signTitle('da enfermaria'), 'ENFERMARIA');
  assert.equal(signTitle('do armazém'), 'ARMAZÉM');
});

test('razor wire coils along the outer walls, above them, and leaves the gates open', (t) => {
  const view = new BaseDressingView();
  t.after(() => view.dispose());
  const wire = vertices(view.group.getObjectByName('dressing-wire')!);
  const { maxX, maxZ } = map.yard!;
  assert.ok(wire.every((p) => p.y > 240 && (Math.abs(p.x) > maxX - 3 || Math.abs(p.z) > maxZ - 3)));
  assert.ok(!wire.some((p) => Math.abs(p.x) > maxX && Math.sign(p.x) * p.z > 910 && Math.sign(p.x) * p.z < 1300));
  for (const [x, z] of [[0, -maxZ], [0, maxZ], [maxX, 0], [-maxX, 0]]) {
    assert.ok(wire.some((p) => Math.hypot(p.x - x, p.z - z) < 40), `wire near ${x}, ${z}`);
  }
});

test('the minefield edge stands outside the walls, clear of every mine', (t) => {
  const view = new BaseDressingView();
  t.after(() => view.dispose());
  const outside = vertices(view.group.getObjectByName('dressing-body')!).filter((p) => p.y < 10 && !inYard(map, p));
  assert.ok(outside.length > 0);
  for (const mine of map.hazards!.mines) {
    assert.ok(!outside.some((p) => Math.hypot(p.x - mine.x, p.z - mine.z) < 10), `a stake on the mine at ${mine.x}, ${mine.z}`);
  }
});

test('the desert floor goes on past the sand of the map', (t) => {
  const view = new BaseDressingView();
  t.after(() => view.dispose());
  const sand = view.group.getObjectByName('dressing-sand')!;
  const down = new THREE.Vector3(0, -1, 0);
  const covered = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x, 500, z), down).intersectObject(sand).length > 0;
  const { maxX, maxZ } = map.bounds;
  for (const [x, z] of [[maxX + 5, 0], [0, -maxZ - 5], [-4000, 4000]]) assert.ok(covered(x, z));
  for (const { x, z } of [{ x: 0, z: 0 }, { x: maxX - 5, z: maxZ - 5 }, ...map.hazards!.mines]) assert.ok(!covered(x, z));
});

test('the fuel cistern stops a shot where it is drawn, and lets one pass under the tank', (t) => {
  const view = new BaseDressingView();
  t.after(() => view.dispose());
  const world = new CollisionWorld(map);
  for (const side of [1, -1]) {
    const [x, z] = [CISTERN.x * side, CISTERN.z * side];
    const passes = (along: number, y: number, across = 0) => world.trace(x + along, y, z + across + 62, 0, 0, -1, 124) === null;
    assert.ok(passes(0, 8) && passes(30, 8) && passes(-60, 8), 'the gaps under the tank are open');
    assert.ok(!passes(CISTERN.cradle.offset, 8) && !passes(-CISTERN.cradle.offset, 8), 'the cradles stop it');
    assert.ok(!passes(0, 22) && !passes(0, CISTERN.axisY) && !passes(60, 70), 'the tank stops it');
    const drawn = new THREE.Box3().setFromPoints(vertices(view.group).filter((p) => p.y >= 0 && Math.hypot(p.x - x, p.z - z) < 120));
    const solids = map.boxes.filter((b) => b.solid && !b.visible && b.mat === 'metal' && Math.hypot((b.min.x + b.max.x) / 2 - x, (b.min.z + b.max.z) / 2 - z) < 60);
    assert.equal(solids.length, 4);
    for (const { min, max } of solids) assert.ok(drawn.containsBox(new THREE.Box3(new THREE.Vector3(min.x, min.y, min.z), new THREE.Vector3(max.x, max.y, max.z)).expandByScalar(-0.01)));
  }
});
