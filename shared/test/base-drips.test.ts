import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DRIP_CLEAR_UNITS, DRIP_DOSE_CAP, DRIP_PUDDLES_MAX, DRIP_PUDDLE_RADIUS_UNITS, DRIP_PUDDLE_SECONDS, TICK_RATE, dripCeiling, dripLevel,
  dripRow, dripFromRow, dropHeight, dripSources, inDripArea, landingAge, pickDripSpot, stepDrips, fallingCount, type Drip, type DripPerson,
  hazardRows, readHazards,
} from '@calindra-strike/shared';
import { BASE_HAZARDS } from '../src/maps/base/hazards.ts';

const FLOOR = -420;
const FROM = FLOOR + 152;
const drop = (x: number, z: number, age = 0): Drip => ({ x, z, floor: FLOOR, fromY: FROM, age });
const far = (id: number): DripPerson => ({ id, x: 100000, y: FLOOR, z: 100000 });
const NOTHING = (): boolean => false;

/** Steps one drop until it is gone or `ticks` pass, and reports what happened. */
function run(start: Drip, people: readonly DripPerson[], ticks: number) {
  let drips: readonly Drip[] = [start];
  const hits: number[] = [];
  const landed: Drip[] = [];
  for (let i = 0; i < ticks; i++) {
    const step = stepDrips(drips, people);
    drips = step.drips;
    hits.push(...step.hits);
    landed.push(...step.landed);
  }
  return { drips, hits, landed };
}

test('a drop falls under gravity from its release and lands on its floor', () => {
  assert.equal(dropHeight({ fromY: FROM, age: 0 }), FROM);
  assert.ok(dropHeight({ fromY: FROM, age: 10 }) < dropHeight({ fromY: FROM, age: 9 }));
  const landing = landingAge(FROM, FLOOR);
  assert.ok(landing > 30 && landing < 60, `landing at ${landing} ticks`);
  assert.ok(dropHeight({ fromY: FROM, age: landing }) <= FLOOR + 2);
  assert.ok(dropHeight({ fromY: FROM, age: landing - 1 }) > FLOOR + 2);
});

test('a drop that lands leaves a puddle that fades after 24 s, and reads as a radiation source', () => {
  const landing = landingAge(FROM, FLOOR);
  const { drips, landed } = run(drop(0, 0), [far(1)], landing);
  assert.equal(landed.length, 1);
  assert.equal(drips.length, 1);
  const [source] = dripSources(drips);
  assert.equal(source.radius, DRIP_PUDDLE_RADIUS_UNITS);
  assert.equal(source.y, FLOOR);
  assert.equal(source.level, dripLevel(0));

  const gone = run(drips[0], [far(1)], DRIP_PUDDLE_SECONDS * TICK_RATE);
  assert.equal(gone.drips.length, 0);
  assert.deepEqual(dripSources(gone.drips), []);
});

test('a drop that passes a person on the way down hits them, and does not land', () => {
  const person: DripPerson = { id: 7, x: 0, y: FLOOR, z: 0 };
  const { hits, landed, drips } = run(drop(0, 0), [person], landingAge(FROM, FLOOR));
  assert.deepEqual(hits, [7]);
  assert.equal(landed.length, 0);
  assert.equal(drips.length, 0);
});

test('a drop far from a person misses them', () => {
  const { hits } = run(drop(0, 0), [{ id: 7, x: 40, y: FLOOR, z: 0 }], landingAge(FROM, FLOOR));
  assert.deepEqual(hits, []);
});

test('the puddles are kept to the cap, the oldest going first', () => {
  let drips: readonly Drip[] = Array.from({ length: DRIP_PUDDLES_MAX + 1 }, (_, i) => drop(i * 300, 0, 200 - i));
  drips = stepDrips(drips, [far(1)]).drips;
  assert.equal(drips.length, DRIP_PUDDLES_MAX);
  assert.equal(drips.some((d) => d.x === 0), false, 'the first (oldest) puddle is the one dropped');
});

test('only a few drops fall at once', () => {
  const falling = Array.from({ length: 3 }, (_, i) => drop(i, 0, 1));
  assert.equal(fallingCount(falling), 3);
  assert.equal(fallingCount([drop(0, 0, landingAge(FROM, FLOOR) + 5)]), 0);
});

test('a dose cap and a radius are the preview numbers', () => {
  assert.equal(DRIP_DOSE_CAP, 99);
  assert.equal(DRIP_CLEAR_UNITS, 148);
  assert.equal(dripCeiling(-860, 2000, 0), 124, 'the mine edge is lower');
  assert.equal(dripCeiling(-420, 2000, 0), 152);
});

test('a spot is refused above a solid, and falls outside the level areas', () => {
  const areas = BASE_HAZARDS.drips;
  const floor = -420;
  const seen: number[] = [];
  const spot = pickDripSpot(() => 0.5, { x: 0, y: -400, z: 0 }, areas, (at, units) => {
    seen.push(units);
    assert.equal(at.y, floor + 2);
    return false;
  });
  assert.ok(spot !== null, 'an open level area gives a spot');
  assert.equal(spot.floor, floor);
  assert.ok(inDripArea(areas, floor, spot.x, spot.z));
  assert.deepEqual(seen, [DRIP_CLEAR_UNITS]);
  assert.equal(pickDripSpot(() => 0.5, { x: 0, y: -400, z: 0 }, areas, () => true), null);
  assert.equal(pickDripSpot(() => 0.5, { x: 0, y: -400, z: 0 }, areas, NOTHING) !== null, true);
});

test('a mine pit is not a place a drop lands', () => {
  const pit = BASE_HAZARDS.drips.find((a) => a.floor === -860)!.holes[0];
  const x = (pit.minX + pit.maxX) / 2;
  const z = (pit.minZ + pit.maxZ) / 2;
  assert.equal(inDripArea(BASE_HAZARDS.drips, -860, x, z), false);
  assert.equal(inDripArea(BASE_HAZARDS.drips, -860, 0, 0), true, 'the middle of the level is a place');
});

test('the wire row of a drop reads back as the same drop', () => {
  const d = drop(123.456, -78.9, 17);
  const row = dripRow(d);
  assert.deepEqual(dripFromRow(row), { ...d, x: 123.46, z: -78.9 });
});

test('drips and a lamp failure go over the wire and read back to the same state', () => {
  const rows = {
    r: [[10, -20, -420, -268, 33] as const],
    k: [45, 1300, 90, 777] as const,
  };
  const state = readHazards(rows, BASE_HAZARDS);
  assert.deepEqual(state.drips, [{ x: 10, z: -20, floor: -420, fromY: -268, age: 33 }]);
  assert.deepEqual(state.lamps.failure, { age: 45, x: 1300, z: 90, seed: 777 });
  const again = hazardRows(state);
  assert.deepEqual(again.r, rows.r);
  assert.deepEqual(again.k, rows.k);
});
