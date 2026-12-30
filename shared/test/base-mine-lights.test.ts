import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MINE_LIGHTS_FIRST_TICKS, MINE_LIGHTS_GAP_MIN_TICKS, MINE_LIGHTS_GAP_SPREAD_TICKS, MINE_LIGHTS_REACH_UNITS, RESTING_MINE_LIGHTS, TICK_RATE,
  lampFailureTimes, mineLampCycle, mineLampFailureLevel, mineLampKind, stepMineLights, type MineLightsFailure,
} from '@calindra-strike/shared';
import { BASE_HAZARDS } from '../src/maps/base/hazards.ts';

const HALF = (): number => 0.5;
const IN_MINE = { x: 1300, y: -860, z: 90 };
const LAMP = { x: 1300, y: -743, z: 0 };
const FAILURE: MineLightsFailure = { age: 0, x: 1300, z: 90, seed: 12345 };

test('the first check comes 40 s into the round and counts only while somebody is in the mine', () => {
  let state = RESTING_MINE_LIGHTS;
  for (let i = 0; i < MINE_LIGHTS_FIRST_TICKS + 5 * TICK_RATE; i++) {
    state = stepMineLights(state, { inMine: null, random: HALF }).state;
  }
  assert.equal(state.next, MINE_LIGHTS_FIRST_TICKS, 'nobody in the mine: the timer holds');
  assert.equal(state.failure, null);

  let failed = 0;
  let at = state;
  for (let i = 0; i < MINE_LIGHTS_FIRST_TICKS; i++) {
    const step = stepMineLights(at, { inMine: IN_MINE, random: HALF });
    at = step.state;
    if (step.failed) failed++;
  }
  assert.equal(failed, 1);
  assert.deepEqual([at.failure?.x, at.failure?.z], [IN_MINE.x, IN_MINE.z], 'the failure starts where the person stands');
});

test('the gap to the next check is 35 to 75 s, and a failure is over after 14 s', () => {
  const step = stepMineLights({ next: 1, failure: null }, { inMine: IN_MINE, random: HALF });
  assert.equal(step.failed, true);
  assert.equal(step.state.next, MINE_LIGHTS_GAP_MIN_TICKS + Math.round(0.5 * MINE_LIGHTS_GAP_SPREAD_TICKS));
  assert.ok(step.state.next >= MINE_LIGHTS_GAP_MIN_TICKS);
  assert.ok(step.state.next <= MINE_LIGHTS_GAP_MIN_TICKS + MINE_LIGHTS_GAP_SPREAD_TICKS);

  let state = step.state;
  for (let i = 0; i < 14 * TICK_RATE; i++) state = stepMineLights(state, { inMine: null, random: HALF }).state;
  assert.equal(state.failure, null);
});

test('a lamp far from the failure is never reached', () => {
  const far = { x: FAILURE.x + MINE_LIGHTS_REACH_UNITS + 10, y: 0, z: FAILURE.z };
  assert.equal(mineLampFailureLevel(FAILURE, 5 * TICK_RATE, far, 0), null);
});

test('a lamp near the failure waits, goes dark, then flickers back and holds its own cycle', () => {
  const times = lampFailureTimes(FAILURE, LAMP, 2);
  assert.ok(times.dark >= 6 && times.dark <= 9, `dark ${times.dark} s`);
  assert.ok(times.back >= 0.5 && times.back <= 1.6, `back ${times.back} s`);
  const at = (s: number) => mineLampFailureLevel(FAILURE, Math.round(s * TICK_RATE), LAMP, 2);
  assert.equal(at(0), null, 'still on while it waits');
  assert.equal(at(times.wait + times.dark / 2), 0, 'dark');
  const back = at(times.wait + times.dark + times.back / 2);
  assert.ok(back === 0.95 || back === 0.08, 'flickers back');
  assert.equal(at(times.wait + times.dark + times.back + 0.1), null, 'and then its own cycle');
});

test('a farther lamp waits longer, from the same seed', () => {
  const near = lampFailureTimes(FAILURE, { x: 1300, y: 0, z: 0 }, 0);
  const far = lampFailureTimes(FAILURE, { x: 1300, y: 0, z: -600 }, 0);
  assert.ok(far.wait > near.wait);
  assert.equal(far.dark, near.dark, 'the seed fixes the dark time of a lamp');
});

test('a lamp keeps its own cycle: the same level at the same time on every client, within 0 to 1', () => {
  for (let index = 0; index < 9; index++) {
    for (let s = 0; s < 120; s += 0.37) {
      const v = mineLampCycle(index, s);
      assert.ok(v >= 0 && v <= 1, `lamp ${index} at ${s} s is ${v}`);
      assert.equal(v, mineLampCycle(index, s));
    }
  }
  assert.deepEqual([0, 1, 2, 3].map(mineLampKind), [0, 1, 0, 2]);
});

test('the mine has lamps on its tunnels and the failure starts only in them', () => {
  assert.ok(BASE_HAZARDS.mineTunnels.length > 0);
  const inside = BASE_HAZARDS.mineTunnels.some((b) => IN_MINE.x > b.minX && IN_MINE.x < b.maxX && IN_MINE.z > b.minZ && IN_MINE.z < b.maxZ);
  assert.equal(inside, true);
});
