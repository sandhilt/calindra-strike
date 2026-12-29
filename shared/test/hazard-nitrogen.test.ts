import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import type { BarrierBox } from '../src/base/barriers.ts';
import {
  NITROGEN_BRITTLE_FACTOR, NITROGEN_COLD_HPS, NITROGEN_FIRST_TICKS, NITROGEN_FREEZE_TICKS, NITROGEN_LEAK_TICKS,
  RESTING_NITROGEN, cloudLevel, coldSpeed, inCloud, startLeak, stepCold, stepFreeze, stepNitrogen, type ColdState, type NitrogenState,
} from '../src/base/hazards/nitrogen.ts';

const second = TICK_RATE;
const ROOMS: BarrierBox[] = [
  { minX: 400, maxX: 800, minY: -420, maxY: -300, minZ: 300, maxZ: 500 },
  { minX: -800, maxX: -400, minY: -420, maxY: -300, minZ: -500, maxZ: -300 },
];
const leaking = (age: number, room = 0): NitrogenState => ({ next: 1, leak: { age, room } });

test('the cloud ramps in from 1.5 s to 4.5 s, is full until 15 s, ramps out to 18 s, and is gone', () => {
  assert.equal(cloudLevel(1 * second), 0);
  assert.ok(Math.abs(cloudLevel(3 * second) - 0.5) < 1e-9);
  assert.equal(cloudLevel(10 * second), 1);
  assert.ok(Math.abs(cloudLevel(16.5 * second) - 0.5) < 1e-9);
  assert.equal(cloudLevel(NITROGEN_LEAK_TICKS), 0);
});

test('the cloud is inside its room only, and weak at its first moments', () => {
  assert.equal(inCloud(leaking(6 * second), ROOMS, { x: 600, y: -360, z: 400 }), true);
  assert.equal(inCloud(leaking(6 * second), ROOMS, { x: -600, y: -360, z: -400 }), false, 'the other room');
  assert.equal(inCloud(leaking(1.6 * second), ROOMS, { x: 600, y: -360, z: 400 }), false, 'too weak yet');
  assert.equal(inCloud(RESTING_NITROGEN, ROOMS, { x: 600, y: -360, z: 400 }), false);
});

test('a leak starts on its timer after 80 s of activity, in the room where somebody stands, and ends at 18 s', () => {
  let state: NitrogenState = RESTING_NITROGEN;
  for (let tick = 0; tick < NITROGEN_FIRST_TICKS - 1; tick++) state = stepNitrogen(state, { active: true, rooms: ROOMS, bodies: [], random: () => 0 }).state;
  const started = stepNitrogen(state, { active: true, rooms: ROOMS, bodies: [{ x: -600, y: -360, z: -400 }], random: () => 0 });
  assert.deepEqual(started.events, [{ kind: 'leaked', room: 1 }]);
  let ended = false;
  let current = started.state;
  for (let tick = 0; tick < NITROGEN_LEAK_TICKS + 1 && !ended; tick++) {
    const step = stepNitrogen(current, { active: false, rooms: ROOMS, bodies: [], random: () => 0 });
    current = step.state;
    ended = step.events.some((event) => event.kind === 'ended');
  }
  assert.ok(ended);
  assert.equal(current.leak, null);
});

test('a shot at a tank starts a leak by hand, and a second one while a leak runs is refused', () => {
  const started = startLeak(RESTING_NITROGEN, 0);
  assert.deepEqual(started.events, [{ kind: 'leaked', room: 0 }]);
  assert.deepEqual(startLeak(started.state, 1).events, [{ kind: 'refused' }]);
});

test('cold builds in the cloud and goes away outside it, and at full cold it hurts and slows the walker', () => {
  let cold: ColdState = { cold: 0 };
  for (let tick = 0; tick < second; tick++) cold = stepCold(cold, true).state;
  assert.ok(Math.abs(cold.cold - 16) < 1e-9);
  for (let tick = 0; tick < second; tick++) cold = stepCold(cold, false).state;
  assert.ok(Math.abs(cold.cold - 7) < 1e-9);
  const frozen = stepCold({ cold: 100 }, true);
  assert.equal(frozen.hps, NITROGEN_COLD_HPS);
  assert.ok(Math.abs(coldSpeed(100) - 0.45) < 1e-9);
  assert.equal(coldSpeed(0), 1);
});

test('a zombie in the cloud is frozen for 7 s after its last frame in it, and a frozen one takes four times the damage', () => {
  let freeze = { ice: 0 };
  freeze = stepFreeze(freeze, true);
  assert.equal(freeze.ice, NITROGEN_FREEZE_TICKS);
  for (let tick = 0; tick < NITROGEN_FREEZE_TICKS - 1; tick++) freeze = stepFreeze(freeze, false);
  assert.equal(freeze.ice, 1);
  assert.equal(stepFreeze(freeze, false).ice, 0);
  assert.equal(NITROGEN_BRITTLE_FACTOR, 4);
});
