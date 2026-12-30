import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BASE_SANDBOX } from '../../shared/src/maps/base/sandbox.ts';
import type { SandboxTube } from '@calindra-strike/shared';
import * as models from '../src/game/render/sandbox-models.ts';
import { installFakeDocument } from './fake-document.ts';

installFakeDocument();

const AISLE = { minZ: -60, maxZ: 60, minX: -1360 };
const TUBE_RADIUS = 29;
const FRONT_DEPTH = 110;
const FRONT_HALF_WIDTH = 40;

/** The corners and the centre of a footprint: a prop is in a zone when any of these points is. */
function samples(box: models.Footprint): { x: number; z: number }[] {
  const xs = [box.minX, (box.minX + box.maxX) / 2, box.maxX];
  const zs = [box.minZ, (box.minZ + box.maxZ) / 2, box.maxZ];
  return xs.flatMap((x) => zs.map((z) => ({ x, z })));
}

/** The point is in front of a standing tube, in the zone its yaw faces: past its base, and within the width of the tube's face. */
function inFrontOf(tube: SandboxTube, point: { x: number; z: number }): boolean {
  const front = { x: Math.sin(tube.yaw), z: Math.cos(tube.yaw) };
  const side = { x: front.z, z: -front.x };
  const dx = point.x - tube.x;
  const dz = point.z - tube.z;
  const along = dx * front.x + dz * front.z;
  const across = dx * side.x + dz * side.z;
  return along > TUBE_RADIUS && along < FRONT_DEPTH && Math.abs(across) < FRONT_HALF_WIDTH;
}

test('no prop stands in the aisle from the door to the console', () => {
  for (const box of models.PROP_FOOTPRINTS) {
    const overlapsAisle = box.maxZ > AISLE.minZ && box.minZ < AISLE.maxZ && box.maxX > AISLE.minX;
    assert.equal(overlapsAisle, false, box.name);
  }
});

test('no prop stands in front of a standing tube', () => {
  const standing = BASE_SANDBOX.tubes.filter((tube) => !tube.lying);
  for (const box of models.PROP_FOOTPRINTS) {
    for (const tube of standing) {
      assert.equal(samples(box).some((point) => inFrontOf(tube, point)), false, `${box.name} in front of the tube at ${tube.x}, ${tube.z}`);
    }
  }
});

test('no prop lies on a lying tube or a broken one', () => {
  const lying = [...BASE_SANDBOX.tubes, ...BASE_SANDBOX.broken].filter((tube) => tube.lying);
  for (const tube of lying) {
    const box = { name: `lying tube at ${tube.x}, ${tube.z}`, minX: tube.x - 37, maxX: tube.x + 37, minZ: tube.z - TUBE_RADIUS, maxZ: tube.z + TUBE_RADIUS };
    for (const prop of models.PROP_FOOTPRINTS) {
      const overlaps = prop.minX < box.maxX && prop.maxX > box.minX && prop.minZ < box.maxZ && prop.maxZ > box.minZ;
      assert.equal(overlaps, false, `${prop.name} on the ${box.name}`);
    }
  }
});

test('the props are flush to the room: every footprint sits inside the room walls', () => {
  const { minX, maxX, minZ, maxZ } = BASE_SANDBOX.room;
  for (const box of models.PROP_FOOTPRINTS) {
    assert.ok(box.minX >= minX && box.maxX <= maxX && box.minZ >= minZ && box.maxZ <= maxZ, box.name);
  }
});

test('a lying tube lies on its side, with its glass on the floor', () => {
  const lying = BASE_SANDBOX.tubes.find((tube) => tube.lying);
  assert.ok(lying);
  const frame = models.tubeFrame(lying, BASE_SANDBOX.room.y);
  const top = new THREE.Vector3(0, models.TUBE.glassHeight / 2, 0).applyMatrix4(frame);
  const bottom = new THREE.Vector3(0, -models.TUBE.glassHeight / 2, 0).applyMatrix4(frame);
  assert.ok(Math.abs(top.y - bottom.y) < 1e-6, 'the axis is horizontal');
  assert.ok(Math.abs(top.distanceTo(bottom) - models.TUBE.glassHeight) < 1e-6, 'the glass is as long as the tube');
  const glassLow = new THREE.Vector3(0, 0, models.TUBE.glassRadius).applyMatrix4(frame);
  assert.ok(glassLow.y - BASE_SANDBOX.room.y >= 0, 'the glass does not sink into the floor');
});

test('a standing tube faces the aisle through its yaw: its plate is on the front', () => {
  const tube = BASE_SANDBOX.tubes[0];
  const plate = new THREE.Vector3(0, -41, 29.6).applyMatrix4(models.plateMatrix(tube, BASE_SANDBOX.room.y));
  assert.ok(Math.abs(plate.x - tube.x) < 1e-6 && plate.z > tube.z, 'the first row faces +z, into the aisle');
});

test('the plate of a dead one leans on the floor before its tube, with its name up and toward the aisle', () => {
  const lying = BASE_SANDBOX.tubes.filter((tube) => tube.lying);
  assert.ok(lying.length > 0);
  for (const tube of lying) {
    const matrix = models.plateMatrix(tube, BASE_SANDBOX.room.y);
    const at = new THREE.Vector3().setFromMatrixPosition(matrix);
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(matrix);
    assert.ok(normal.z * tube.z < 0 && normal.y > 0.5, `faces up and to the aisle at ${tube.x}`);
    assert.ok(up.y > 0.3, 'the letters stand upright');
    assert.ok(Math.hypot(at.x - tube.x, at.z - tube.z) > models.TUBE.baseBottom, 'outside the glass');
    const plate = models.plateGeometry().applyMatrix4(matrix);
    plate.computeBoundingBox();
    assert.ok(plate.boundingBox && plate.boundingBox.min.y > BASE_SANDBOX.room.y, 'above the floor');
  }
});

test('the name atlas holds one cell per creature and the plate maps into its cell', () => {
  const cells = Array.from({ length: 18 }, (_, wire) => models.atlasCell(wire));
  assert.equal(new Set(cells.map((cell) => `${cell.ox},${cell.oy}`)).size, 18, 'no two creatures share a cell');
  const uv = new THREE.BufferAttribute(new Float32Array(6 * 2 * 2), 2);
  models.setPlateName(uv, 1, 5);
  const cell = models.atlasCell(5);
  for (let j = 0; j < 6; j++) {
    const u = uv.getX(6 + j);
    const v = uv.getY(6 + j);
    assert.ok(u >= cell.ox - 1e-6 && u <= cell.ox + cell.cw + 1e-6, `u ${u}`);
    assert.ok(v >= cell.oy - 1e-6 && v <= cell.oy + cell.ch + 1e-6, `v ${v}`);
  }
});

test('the broken glass is jagged: ten shards per tube, the same in every round', () => {
  const tube = BASE_SANDBOX.broken[0];
  const first = models.shardParts(tube, BASE_SANDBOX.room.y, 0);
  const again = models.shardParts(tube, BASE_SANDBOX.room.y, 0);
  assert.equal(first.length, 10);
  assert.deepEqual(first.map((part) => part.geometry.getAttribute('position').getY(3)), again.map((part) => part.geometry.getAttribute('position').getY(3)));
});

test('the duct grille is drawn at the end of the trail, on the west wall', () => {
  const parts = models.ductGrille(BASE_SANDBOX.trailEnd, BASE_SANDBOX.room.y);
  assert.ok(parts.length > 0);
  for (const part of parts) {
    const at = new THREE.Vector3().setFromMatrixPosition(part.matrix);
    assert.ok(Math.abs(at.x - BASE_SANDBOX.trailEnd.x) < 1.5, 'against the wall');
  }
});

test('union keeps every corner of every part', () => {
  const parts = [
    { geometry: new THREE.BoxGeometry(1, 1, 1), matrix: new THREE.Matrix4().makeTranslation(10, 0, 0) },
    { geometry: new THREE.SphereGeometry(1, 4, 3), matrix: new THREE.Matrix4() },
  ];
  const merged = models.union(parts);
  const expected = parts.reduce((n, part) => n + part.geometry.toNonIndexed().getAttribute('position').count, 0);
  assert.equal(merged.getAttribute('position').count, expected);
  assert.ok(merged.getAttribute('uv') && merged.getAttribute('normal'));
});
