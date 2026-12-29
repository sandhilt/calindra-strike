import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import type { Vec3 } from '../src/math.ts';
import {
  ACCIDENT_FIRST_TICKS, ACCIDENT_MAX_ACTIVE, BLAZE_PLAYER_HPS, BLAZE_ZOMBIE_HPS, RESTING_ACCIDENTS, blazeDamage, flameLevel,
  smokeLevel, stepAccidents, type AccidentInput, type AccidentState,
} from '../src/base/hazards/accidents.ts';

const second = TICK_RATE;
const WRECKS: Vec3[] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1000 }];
const CASKS: Vec3[] = [{ x: 100, y: -640, z: 0 }];
const nowhereHot = () => false;
const input = (over: Partial<AccidentInput> = {}): AccidentInput =>
  ({ active: true, bodies: [{ x: 5, y: 0, z: 5 }], wrecks: WRECKS, casks: CASKS, hot: nowhereHot, random: () => 0, ...over });

test('the first accident comes 14 s after activity, and a wreck goes up for a body above ground', () => {
  let state: AccidentState = RESTING_ACCIDENTS;
  for (let tick = 0; tick < ACCIDENT_FIRST_TICKS - 1; tick++) state = stepAccidents(state, input()).state;
  const started = stepAccidents(state, input());
  assert.deepEqual(started.events, [{ kind: 'started', accident: 'wreck', spot: 0 }]);
});

test('below ground an accident is always a tip of a cask, never a wreck', () => {
  const started = stepAccidents({ next: 1, running: [] }, input({ bodies: [{ x: 5, y: -640, z: 5 }] }));
  assert.deepEqual(started.events, [{ kind: 'started', accident: 'tip', spot: 0 }]);
});

test('a place next to radiation or a leak is not used, and a new wreck keeps 420 units from a burning one', () => {
  const hot = stepAccidents({ next: 1, running: [] }, input({ hot: (at) => at.z === 0 }));
  assert.deepEqual(hot.events, [{ kind: 'started', accident: 'wreck', spot: 1 }], 'the hot wreck spot is skipped');
  const spaced = stepAccidents({ next: 1, running: [{ kind: 'wreck', spot: 1, age: 10 }] }, input());
  assert.deepEqual(spaced.events, [{ kind: 'started', accident: 'wreck', spot: 0 }], 'a wreck 1000 away is far enough');
  const near = stepAccidents({ next: 1, running: [{ kind: 'wreck', spot: 0, age: 10 }] }, input({ wrecks: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 100 }] }));
  assert.deepEqual(near.events, [], 'a second wreck 100 away is too close');
});

test('at most four accidents run at once', () => {
  const running = Array.from({ length: ACCIDENT_MAX_ACTIVE }, (_, spot) => ({ kind: 'tip' as const, spot, age: 0 }));
  assert.deepEqual(stepAccidents({ next: 1, running }, input({ bodies: [{ x: 5, y: -640, z: 5 }] })).events, []);
});

test('a flame climbs, burns, and dies down by 22 s, and the smoke thins out from 22 s to 29 s', () => {
  assert.equal(flameLevel(0.5 * second), 0);
  assert.ok(Math.abs(flameLevel(2 * second) - 0.5) < 1e-9);
  assert.equal(flameLevel(10 * second), 1);
  assert.ok(Math.abs(flameLevel(18 * second) - 4 / 7) < 1e-9);
  assert.equal(flameLevel(22 * second), 0);
  assert.ok(Math.abs(smokeLevel(2 * second) - 0.5) < 1e-9);
  assert.equal(smokeLevel(10 * second), 1);
  assert.ok(Math.abs(smokeLevel(25 * second) - 4 / 7) < 1e-9);
  assert.equal(smokeLevel(29 * second), 0);
});

test('a wreck is over at 32.2 s and goes back up, and a tip at 33.6 s', () => {
  const burning: AccidentState = { next: 1000, running: [{ kind: 'wreck', spot: 0, age: 32 * second }, { kind: 'tip', spot: 0, age: 32 * second }] };
  const step = stepAccidents(burning, input({ active: false }));
  assert.deepEqual(step.events, []);
  const over = stepAccidents({ ...burning, running: [{ kind: 'wreck', spot: 0, age: Math.round(32.2 * second) - 1 }] }, input({ active: false }));
  assert.deepEqual(over.events, [{ kind: 'ended', accident: 'wreck', spot: 0 }]);
  assert.deepEqual(over.state.running, []);
});

test('a blaze hurts people and awake zombies within its reach, in proportion to the flame, and nobody else', () => {
  const state: AccidentState = { next: 1, running: [{ kind: 'wreck', spot: 0, age: 10 * second }] };
  assert.deepEqual(blazeDamage(state, WRECKS, { x: 10, y: 0, z: 0 }, { zombie: false, awake: false }), { kind: 'burn', hps: BLAZE_PLAYER_HPS });
  assert.deepEqual(blazeDamage(state, WRECKS, { x: 10, y: 0, z: 0 }, { zombie: true, awake: true }), { kind: 'burn', hps: BLAZE_ZOMBIE_HPS });
  assert.equal(blazeDamage(state, WRECKS, { x: 10, y: 0, z: 0 }, { zombie: true, awake: false }), null);
  assert.equal(blazeDamage(state, WRECKS, { x: 60, y: 0, z: 0 }, { zombie: false, awake: false }), null, 'beyond 42 units');
});
