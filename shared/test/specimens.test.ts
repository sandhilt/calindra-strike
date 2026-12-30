import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_REWARDS as places } from '../src/maps/base/rewards.ts';
import { SPECIMEN_NAMES, drawSpecimen, specimenIndex } from '../src/base/specimens.ts';
import { readRewards } from '../src/base/rewards-wire.ts';

/** Park-Miller: a fixed sequence, so the draws do not change from run to run. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = state * 16807 % 2147483647;
    return state / 2147483647;
  };
}

test('the tank has the 17 specimens, each named once, and the first one is the default', () => {
  assert.equal(SPECIMEN_NAMES.length, 17);
  assert.equal(new Set(SPECIMEN_NAMES).size, 17);
  assert.equal(SPECIMEN_NAMES[0], 'Octa-core');
  assert.equal(SPECIMEN_NAMES.at(-1), 'Heisenbug');
  assert.ok(SPECIMEN_NAMES.includes('Garbage Collector'));
});

test('a missing or unknown wire index shows the first specimen', () => {
  assert.equal(specimenIndex(undefined), 0);
  assert.equal(specimenIndex(-1), 0);
  assert.equal(specimenIndex(SPECIMEN_NAMES.length), 0);
  assert.equal(specimenIndex(1.5), 0);
  assert.equal(specimenIndex(Number.NaN), 0);
  assert.equal(specimenIndex(5), 5);
  assert.equal(readRewards({}, places).specimen, 0);
  assert.equal(readRewards({ s: 16 }, places).specimen, 16);
});

test('a round never draws the creature of the round before, and every creature comes up', () => {
  const random = seeded(7);
  let previous = -1;
  const seen = new Set<number>();
  for (let round = 0; round < 2000; round++) {
    const next = drawSpecimen(random, previous);
    assert.ok(next >= 0 && next < SPECIMEN_NAMES.length);
    if (previous >= 0) assert.notEqual(next, previous);
    seen.add(next);
    previous = next;
  }
  assert.equal(seen.size, SPECIMEN_NAMES.length);
});

test('the draw reaches both ends of the range with the extreme random values', () => {
  assert.equal(drawSpecimen(() => 0, -1), 0);
  assert.equal(drawSpecimen(() => 0.999999, -1), 16);
  assert.equal(drawSpecimen(() => 0, 0), 1);
  assert.equal(drawSpecimen(() => 0.999999, 16), 15);
});
