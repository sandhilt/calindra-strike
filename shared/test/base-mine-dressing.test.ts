import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOORWAYS } from '../src/maps/base/doors.ts';
import { scale } from '../src/maps/base/geometry.ts';
import { BASE_HAZARDS } from '../src/maps/base/hazards.ts';
import { FLOOR_Y, HALL, SUMPS, TUNNEL_ROOF } from '../src/maps/base/mine.ts';
import { type Brick, MINE_DRESSING } from '../src/maps/base/mine-dressing.ts';
import { footprint, inside, SHAFT, type Footprint } from '../src/maps/base/underground.ts';

const game = ([x1, z1, x2, z2]: Footprint): Footprint => footprint(scale(x1), scale(z1), scale(x2), scale(z2));
const mirror = ([x1, z1, x2, z2]: Footprint): Footprint => footprint(-x1, -z1, -x2, -z2);
const SHAFT_RECTS = [SHAFT, mirror(SHAFT)].map(game);
const SUMP_RECTS = [...SUMPS, ...SUMPS.map(mirror)].map(game);
const DOOR_RECTS = DOORWAYS.map((door) => (door.along === 'x'
  ? footprint(door.x - door.width / 2, door.z - 28, door.x + door.width / 2, door.z + 28)
  : footprint(door.x - 28, door.z - door.width / 2, door.x + 28, door.z + door.width / 2)));
const DRAINS = BASE_HAZARDS.lava.drains.map(({ x, z }) => footprint(x, z, x, z));

/** Centres of the pieces that stand on the floor of a tunnel. The trench rocks and the rope lie in a sump on purpose. */
const onTheFloor = (): { x: number; z: number; what: string }[] => [
  ...MINE_DRESSING.timber.map((b) => ({ x: b.x, z: b.z, what: 'timber' })),
  ...MINE_DRESSING.rails.map((b) => ({ x: b.x, z: b.z, what: 'rail' })),
  ...MINE_DRESSING.carts.map((c) => ({ x: c.x, z: c.z, what: 'cart' })),
];

/** How far a brick reaches above its centre, its tilt counted: a tilted brick is taller across its length. */
function reachUp(b: Brick): number {
  if (b.rx !== undefined) return Math.abs(Math.sin(b.rx)) * b.sz / 2 + Math.cos(b.rx) * b.sy / 2;
  if (b.rz !== undefined) return Math.abs(Math.sin(b.rz)) * b.sx / 2 + Math.cos(b.rz) * b.sy / 2;
  return b.sy / 2;
}

test('the timber, rails and carts stand clear of the lift shaft, the doors, the sumps and the lava drains', () => {
  for (const { x, z, what } of onTheFloor()) {
    const at = `${what} at ${Math.round(x)}, ${Math.round(z)}`;
    assert.equal(SHAFT_RECTS.some((rect) => inside(x, z, rect, 12)), false, at);
    assert.equal(DOOR_RECTS.some((rect) => inside(x, z, rect)), false, at);
    assert.equal(SUMP_RECTS.some((rect) => inside(x, z, rect)), false, at);
    assert.equal(DRAINS.some((rect) => inside(x, z, rect, 24)), false, at);
  }
});

test('the timber stays under the tunnel roof and the rails stay flat', () => {
  for (const b of MINE_DRESSING.timber) {
    assert.ok(b.y + reachUp(b) <= TUNNEL_ROOF, `timber top at ${Math.round(b.x)}, ${Math.round(b.z)}`);
  }
  for (const b of MINE_DRESSING.rails) {
    assert.ok(b.y + b.sy / 2 - FLOOR_Y <= 4, `rail at ${Math.round(b.x)}, ${Math.round(b.z)} is taller than 4 units`);
  }
});

test('the mine has eight ore carts, four of them loaded', () => {
  assert.equal(MINE_DRESSING.carts.length, 8);
  assert.equal(MINE_DRESSING.carts.filter((cart) => cart.loaded).length, 4);
});

test('each guide rope in a trench sags from its two ends to one lowest point', () => {
  assert.equal(MINE_DRESSING.ropes.length, 4);
  for (const rope of MINE_DRESSING.ropes) {
    const lowest = Math.min(...rope.map((node) => node.y));
    assert.ok(lowest < rope[0].y && lowest < rope[rope.length - 1].y, 'the rope does not sag');
    assert.ok(lowest > FLOOR_Y - 112, 'the rope reaches the bottom of the trench');
  }
});

test('the stalactites hang over head height, the spikes stand in the hall, and the cracks stay thin', () => {
  const hall = game(HALL);
  for (const spike of MINE_DRESSING.spikes.filter((s) => s.hangs)) {
    assert.ok(spike.y - spike.height / 2 >= FLOOR_Y + 90, 'a stalactite hangs too low');
  }
  for (const { x, z } of MINE_DRESSING.spikes) {
    assert.ok(inside(x, z, hall), `cave prop at ${Math.round(x)}, ${Math.round(z)} is outside the hall`);
  }
  for (const crack of MINE_DRESSING.cracks) {
    assert.ok(crack.width <= 4, 'a crack is a line, not a pool');
    for (const [x, z] of crack.points) assert.ok(inside(x, z, hall, -30), 'a crack runs to the hall wall');
  }
});
