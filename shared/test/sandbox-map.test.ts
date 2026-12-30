import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARD_IDS, dealCards } from '../src/base/access.ts';
import { insideRoom, roomsOf } from '../src/base/interactions.ts';
import { sandboxOccupants, SANDBOX_TUBES } from '../src/base/sandbox.ts';
import { SPECIMEN_NAMES } from '../src/base/specimens.ts';
import { buildBase } from '../src/maps/base/index.ts';
import { BASE_SANDBOX } from '../src/maps/base/sandbox.ts';

const map = buildBase();
const barriers = map.barriers ?? [];
const access = map.access ?? { cardSpots: [], liftCards: [], powerPanels: [] };
const door = barriers.findIndex((def) => def.card === 'sandbox');
const { room, tubes, broken, console: desk } = BASE_SANDBOX;

/** Whether an undrawn or drawn solid of the map covers the point. */
const solidAt = (x: number, y: number, z: number): boolean => map.boxes.some((b) =>
  b.solid && x > b.min.x && x < b.max.x && y > b.min.y && y < b.max.y && z > b.min.z && z < b.max.z);

test('the wire indices of the older cards and barriers stay, then the Sandbox ones, then the two gates', () => {
  assert.deepEqual(CARD_IDS, ['blue', 'red', 'yellow', 'master', 'sandbox']);
  assert.equal(door, 40);
  assert.deepEqual(barriers.slice(41).map(({ kind, name }) => `${kind} ${name}`), ['gate leste', 'gate oeste']);
});

test('the room is closed all round, with one door in the west wall of Ring 1', () => {
  const def = barriers[door];
  const middle = room.y + 60;
  assert.ok(!solidAt(def.x, middle, def.z), 'the doorway is open in the wall');
  assert.ok(solidAt(def.x, middle, def.width / 2 + 10) && solidAt(def.x, middle, -def.width / 2 - 10), 'jambs');
  assert.ok(solidAt(def.x, room.y + def.height + 10, 0), 'lintel');
  assert.ok(solidAt(-def.x, middle, 0), 'the east wall stays whole');
  const inside = (room.minX + room.maxX) / 2;
  for (const [x, y, z] of [
    [inside, room.y - 1, 0], [inside, room.y + room.height + 1, 0], [room.minX - 1, middle, 0],
    [inside, middle, room.minZ - 1], [inside, middle, room.maxZ + 1],
  ]) assert.ok(solidAt(x, y, z), `shell at ${x} ${y} ${z}`);
});

test('every container and the console block the way, one tube for each creature that sleeps here', () => {
  assert.equal(tubes.length, sandboxOccupants(0).length);
  assert.equal(tubes.length, SPECIMEN_NAMES.length - 1);
  for (const { x, z } of [...tubes, ...broken, desk]) assert.ok(solidAt(x, room.y + 20, z), `solid at ${x} ${z}`);
  // The living stand first, the dead lie last: the rules count on it.
  assert.deepEqual(tubes.map(({ lying }) => lying), tubes.map((_, i) => i >= SANDBOX_TUBES));
  // Up to the top of the drawn glass, so nobody stands inside it or shoots through it.
  for (const tube of tubes) assert.ok(solidAt(tube.x, room.y + (tube.lying ? 41 : 57), tube.z), `glass at ${tube.x} ${tube.z}`);
  // The walk from the door to the console stays clear.
  for (let x = desk.x + 40; x < room.maxX; x += 20) {
    for (const z of [-30, 0, 30]) assert.ok(!solidAt(x, room.y + 20, z), `aisle at ${x} ${z}`);
  }
});

test('the door knows which side is the room', () => {
  const inner = roomsOf(barriers, map.interiors)[door];
  assert.ok(inner);
  assert.ok(insideRoom(barriers[door], inner, { x: desk.x, y: room.y, z: 0 }));
  assert.ok(!insideRoom(barriers[door], inner, { x: -900, y: room.y, z: 0 }));
  assert.ok(map.features.some((f) => f.kind === 'landmark' && f.name === 'Sandbox'));
});

test('the Sandbox card is dealt each round to one of several spots behind no card door', () => {
  const spots = access.cardSpots.filter((spot) => spot.card === 'sandbox');
  assert.ok(new Set(spots.map((spot) => spot.name)).size >= 3);
  for (let i = 0; i < spots.length; i++) {
    const dealt = dealCards(access, () => (i + 0.5) / spots.length, () => true).find((item) => item.card === 'sandbox');
    assert.equal(access.cardSpots[dealt?.seen ?? -1], spots[i]);
  }
});
