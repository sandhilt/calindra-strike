import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import {
  RESTING_SHOCK, SHOCK_BACK_TICKS, SHOCK_END_TICKS, SHOCK_FIRST_TICKS, SHOCK_HIT_GAP_TICKS, SHOCK_RADIUS_DRY_UNITS,
  SHOCK_RADIUS_WET_UNITS, SHOCK_WARN_TICKS, SHOCK_ZOMBIE_HPS, SHOCK_ZOMBIE_STUN_TICKS, cutShock, reachesPerson, reachesZombie,
  shockPerson, shockPulsing, shockRadius, shockZombie, stepShock, type ShockEvent, type ShockSpot, type ShockState,
} from '../src/base/hazards/shock.ts';

const SPOT: ShockSpot = { x: 0, y: 0, z: 0, wetSurface: null };
const second = TICK_RATE;
const loose = (age: number, cut = false): ShockState => ({ phase: 'loose', next: 1, spot: 2, age, cut });
const input = (active: boolean, powered = true) => ({ active, powered, spot: 2, random: () => 0 });

test('a cable comes loose on its own timer, after activity, at the spot the caller picked', () => {
  let state = RESTING_SHOCK;
  for (let tick = 0; tick < SHOCK_FIRST_TICKS + 100; tick++) state = stepShock(state, input(false)).state;
  assert.deepEqual(state, RESTING_SHOCK, 'nothing counts while inactive');
  let loosed: ShockEvent | null = null;
  for (let tick = 1; loosed === null; tick++) {
    const step = stepShock(state, input(true));
    state = step.state;
    if (step.events.length > 0) loosed = step.events[0];
  }
  assert.deepEqual(loosed, { kind: 'loosed', spot: 2 });
  assert.equal(state.phase, 'loose');
});

test('the cable pulses from 3 s to 30 s in 1.7 s on and 1.1 s off, with power only', () => {
  assert.equal(shockPulsing(loose(SHOCK_WARN_TICKS - 1), true), false, 'the warning does not pulse');
  assert.equal(shockPulsing(loose(SHOCK_WARN_TICKS + 1), true), true, 'the first pulse is the tick after the warning');
  assert.equal(shockPulsing(loose(SHOCK_WARN_TICKS + 102), true), false, 'off after 1.7 s');
  assert.equal(shockPulsing(loose(SHOCK_WARN_TICKS + 168), true), true, 'the next pulse');
  assert.equal(shockPulsing(loose(SHOCK_END_TICKS), true), false, 'over at 30 s');
  assert.equal(shockPulsing(loose(SHOCK_WARN_TICKS), false), false, 'a blackout stops the pulses');
});

test('the breaker cuts the cable at once and the cable is gone at 33 s', () => {
  const cut = cutShock(loose(10 * second));
  assert.deepEqual(cut.events, [{ kind: 'cut' }]);
  assert.equal(shockPulsing(cut.state, true), false);
  assert.deepEqual(cutShock(RESTING_SHOCK).events, [{ kind: 'refused', why: 'idle' }]);
  assert.deepEqual(cutShock(cut.state).events, [{ kind: 'refused', why: 'cut' }]);

  let state = loose(SHOCK_END_TICKS - 1);
  let ended = false;
  for (let tick = 0; tick < SHOCK_BACK_TICKS; tick++) {
    const step = stepShock(state, input(false));
    state = step.state;
    ended ||= step.events.some((event) => event.kind === 'ended');
  }
  assert.ok(ended);
  assert.equal(state.phase, 'idle');
});

test('the reach grows through the warning, and is wider in standing water', () => {
  assert.ok(Math.abs(shockRadius(loose(0), false) - SHOCK_RADIUS_DRY_UNITS * 0.2) < 1e-9);
  assert.equal(shockRadius(loose(SHOCK_WARN_TICKS), false), SHOCK_RADIUS_DRY_UNITS);
  assert.equal(shockRadius(loose(SHOCK_WARN_TICKS), true), SHOCK_RADIUS_WET_UNITS);
  assert.equal(shockRadius(RESTING_SHOCK, false), 0);
});

test('a person in reach is hit for 10 HP, then again 0.45 s later, and only while the cable pulses', () => {
  const radius = shockRadius(loose(SHOCK_WARN_TICKS), false);
  const inReach = { x: 50, y: 0, z: 0 };
  assert.equal(reachesPerson(SPOT, radius, inReach), true);
  assert.equal(reachesPerson(SPOT, radius, { x: 50, y: 30, z: 0 }), false, 'above its level');
  assert.equal(reachesPerson(SPOT, radius, { x: 100, y: 0, z: 0 }), false, 'beyond the reach');

  const first = shockPerson({ ready: 0 }, true, true, 100);
  assert.partialDeepStrictEqual(first.hit, { kind: 'hit', damage: 10 });
  assert.equal(first.victim.ready, 100 + SHOCK_HIT_GAP_TICKS);
  assert.equal(shockPerson(first.victim, true, true, 100 + SHOCK_HIT_GAP_TICKS - 1).hit, null);
  assert.notEqual(shockPerson(first.victim, true, true, 100 + SHOCK_HIT_GAP_TICKS).hit, null);
  assert.equal(shockPerson({ ready: 0 }, true, false, 100).hit, null, 'no hit between pulses');
});

test('a zombie in reach of a pulse takes 240 HP a second and is stunned, anywhere in the reach', () => {
  const radius = shockRadius(loose(SHOCK_WARN_TICKS), false);
  assert.equal(reachesZombie(SPOT, radius, { x: 50, y: 30, z: 0 }), true, 'within 40 of its floor');
  assert.equal(reachesZombie(SPOT, radius, { x: 50, y: 50, z: 0 }), false);
  assert.deepEqual(shockZombie(true, true), { kind: 'zap', hps: SHOCK_ZOMBIE_HPS, stunTicks: SHOCK_ZOMBIE_STUN_TICKS });
  assert.equal(shockZombie(true, false), null);
});
