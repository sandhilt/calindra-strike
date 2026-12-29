import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import {
  LAVA_END_TICKS, LAVA_FIRST_TICKS, LAVA_HOLD_TICKS, LAVA_PERSON_HPS, LAVA_REACH_UNITS, LAVA_ZOMBIE_HPS, RESTING_LAVA,
  lavaDamage, lavaReach, stepLava, type LavaBed, type LavaState, type LavaStep,
} from '../src/base/hazards/lava.ts';

const BED: LavaBed = { floorY: -200, drains: [{ x: 0, z: 0 }] };
const IN_LAVA = { x: 10, y: -200, z: 0 };
const ON_FOOT = { zombie: false, onFoot: true, sheltered: false };
const at = (seconds: number): number => lavaReach(seconds * TICK_RATE);

/** Erupts with the timer, which runs out after its first 200 s of activity. */
function erupted(): LavaState {
  let state = RESTING_LAVA;
  for (let tick = 1; tick < LAVA_FIRST_TICKS; tick++) state = stepLava(state, { active: true, flood: 0, random: () => 0 }).state;
  const step = stepLava(state, { active: true, flood: 0, random: () => 0 });
  assert.deepEqual(step.events, [{ kind: 'erupted' }]);
  return step.state;
}

test('the eruption starts after 200 s of activity and warns for 5.5 s before any lava reaches up', () => {
  const state = erupted();
  assert.equal(state.clock, 4.5 * TICK_RATE);
  assert.equal(lavaReach(state.clock), 0);
  assert.equal(at(10), 0);
});

test('the lava rises, holds at its full reach, falls, and is over at 32 s', () => {
  assert.ok(Math.abs(at(13) - LAVA_REACH_UNITS * 0.5 ** 1.5) < 1e-9);
  assert.equal(at(16), LAVA_REACH_UNITS);
  assert.equal(at(26), LAVA_REACH_UNITS);
  assert.equal(at(29), LAVA_REACH_UNITS / 2);
  assert.equal(at(32), 0);
});

test('a flood above the cooling level in the rise hardens the lava, which then falls at once and does no harm', () => {
  let state = erupted();
  let cooling: LavaStep | null = null;
  for (let tick = 0; cooling === null; tick++) {
    assert.ok(tick < LAVA_END_TICKS * TICK_RATE, 'the water must cool before the lava is over');
    const step = stepLava(state, { active: false, flood: 0.5, random: () => 0 });
    state = step.state;
    if (step.events.length > 0) cooling = step;
  }
  assert.deepEqual(cooling.events, [{ kind: 'cooled' }]);
  assert.equal(state.cooled, true);
  assert.equal(state.clock, LAVA_HOLD_TICKS, 'it jumps to the hold');
  assert.equal(lavaDamage(state, BED, IN_LAVA, ON_FOOT), null);
});

test('the eruption ends after 32 s and the timer starts again, cool or not', () => {
  let state = erupted();
  let ended = false;
  for (let tick = 0; tick < LAVA_END_TICKS + 1 && !ended; tick++) {
    const step = stepLava(state, { active: false, flood: 0, random: () => 0 });
    state = step.state;
    ended = step.events.some((event) => event.kind === 'ended');
  }
  assert.ok(ended);
  assert.equal(state.clock, null);
  assert.equal(state.cooled, false);
});

test('lava hurts a person on foot in the disc of a drain and zombies in it, not beside it', () => {
  const state = { ...erupted(), clock: 20 * TICK_RATE, cooled: false };
  assert.deepEqual(lavaDamage(state, BED, IN_LAVA, ON_FOOT), { kind: 'lava', hps: LAVA_PERSON_HPS });
  assert.deepEqual(lavaDamage(state, BED, IN_LAVA, { zombie: true, onFoot: false, sheltered: false }), { kind: 'lava', hps: LAVA_ZOMBIE_HPS });
  assert.equal(lavaDamage(state, BED, IN_LAVA, { zombie: false, onFoot: true, sheltered: true }), null, 'on a platform or in a lift');
  assert.equal(lavaDamage(state, BED, IN_LAVA, { zombie: false, onFoot: false, sheltered: false }), null, 'swimming or crouched in a duct');
  assert.equal(lavaDamage(state, BED, { x: 10, y: -150, z: 0 }, ON_FOOT), null, 'above the band');
  assert.equal(lavaDamage(state, BED, { x: 400, y: -200, z: 0 }, ON_FOOT), null, 'outside the reach of the drain');
});

test('an eruption timer that fires while lava runs does nothing', () => {
  const running = { ...erupted(), clock: 20 * TICK_RATE, next: 1 };
  const step = stepLava(running, { active: true, flood: 0, random: () => 0 });
  assert.deepEqual(step.events, []);
  assert.equal(step.state.clock, 20 * TICK_RATE + 1, 'the clock still runs on, and the timer is spent');
});
