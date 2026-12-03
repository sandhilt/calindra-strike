import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';
import { BASEBOARD_DEPTH_UNITS, WASH_FLOOR_UNITS, WASH_PIECE_UNITS, WASH_WALL_UNITS, quadsPerSheet, washMesh, type NeonWash } from '../src/game/render/neon-wash.ts';

const NORTH_WALL: NeonWash = { kind: 'neonWash', x: 0, y: 0, z: -100, yaw: Math.PI, width: 200, color: 0xa5fa00 };
const WEST_WALL: NeonWash = { kind: 'neonWash', x: -100, y: 0, z: 0, yaw: -Math.PI / 2, width: 200, color: 0xa5fa00 };

function vertices(mesh: ReturnType<typeof washMesh>) {
  return Array.from({ length: mesh.positions.length / 3 }, (_, i) => ({
    x: mesh.positions[i * 3], y: mesh.positions[i * 3 + 1], z: mesh.positions[i * 3 + 2],
    level: mesh.colors[i * 3 + 1],
  }));
}

test('the wash lies on the room side of a north wall, climbing the wall and reaching over the floor', () => {
  const points = vertices(washMesh([NORTH_WALL]));
  for (const p of points) {
    assert.ok(p.z > -100, 'never behind the wall');
    assert.ok(Math.abs(p.x) <= 100 + 1e-9, 'never past the ends of the strip');
  }
  assert.equal(Math.max(...points.map((p) => p.y)).toFixed(1), (6 + WASH_WALL_UNITS).toFixed(1));
  assert.equal(Math.max(...points.map((p) => p.z)).toFixed(1), (-100 + BASEBOARD_DEPTH_UNITS + WASH_FLOOR_UNITS).toFixed(1));
});

test('a west wall turns the same wash toward +x', () => {
  const points = vertices(washMesh([WEST_WALL]));
  for (const p of points) assert.ok(p.x > -100, 'never behind the wall');
  assert.equal(Math.max(...points.map((p) => p.x)).toFixed(1), (-100 + BASEBOARD_DEPTH_UNITS + WASH_FLOOR_UNITS).toFixed(1));
});

test('the light is brightest at the baseboard and gone at the far edge of each sheet', () => {
  const mesh = washMesh([NORTH_WALL]);
  const points = vertices(mesh);
  const wall = points.slice(0, points.length / 2);
  const floor = points.slice(points.length / 2);
  const columns = Math.ceil(NORTH_WALL.width / WASH_PIECE_UNITS) + 1;
  for (const sheet of [wall, floor]) {
    const levels = sheet.map((p) => p.level);
    for (let row = 1; row < levels.length / columns; row++) assert.ok(levels[row * columns] <= levels[(row - 1) * columns]);
    assert.equal(levels.at(-1), 0);
    assert.ok(levels[0] > 0.3);
  }
  assert.equal(mesh.indices.length, 2 * quadsPerSheet(NORTH_WALL.width) * 6, 'two sheets');
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const [a, b, c] = [mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]].map((k) => points[k]);
    assert.ok(Math.max(a.x, b.x, c.x) - Math.min(a.x, b.x, c.x) <= WASH_PIECE_UNITS + 1e-6, 'no triangle spans a whole wall');
  }
});

test('only high and low draw the neon wash', () => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].neonWash), ['high', 'low']);
});
