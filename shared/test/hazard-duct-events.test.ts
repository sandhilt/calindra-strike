import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import {
  DUCT_COLD_PER_SECOND, DUCT_DOSE_PER_SECOND, DUCT_END_TICKS, DUCT_FIRST_TICKS, DUCT_HPS, DUCT_WARN_TICKS, DUCT_ZOMBIE_HPS,
  RESTING_DUCT, ductEffect, ductPulsing, startDuct, stepDuct, ventIn, type DuctKind, type DuctSpot, type DuctState,
} from '../src/base/hazards/duct-events.ts';

const FLAT: DuctSpot = { x: 0, y: 0, z: 0, along: 'x', rise: 0 };
const SLOPED: DuctSpot = { x: 0, y: 0, z: 0, along: 'x', rise: 0.42 };
const SPOTS = [FLAT];
const at = (x: number, y: number, z: number) => ({ x, y, z });
const running = (age: number, kind: DuctKind = 'fire'): DuctState => ({ phase: 'running', next: 1, spot: 0, kind, age });
const second = TICK_RATE;

test('a duct event covers 62 along, 34 across and 44 up from its floor, and climbs with its slope', () => {
  assert.equal(ventIn(FLAT, at(61, 0, 33)), true);
  assert.equal(ventIn(FLAT, at(63, 0, 0)), false, 'along');
  assert.equal(ventIn(FLAT, at(0, 0, 35)), false, 'across');
  assert.equal(ventIn(FLAT, at(0, 45, 0)), false, 'up');
  assert.equal(ventIn(SLOPED, at(50, 21, 0)), true, 'climbs 21 at 50 along');
  assert.equal(ventIn(SLOPED, at(50, 70, 0)), false, 'too high above the slope');
});

test('a person starts a duct event by hand, and a second press while one runs is refused', () => {
  const started = startDuct(RESTING_DUCT, 0, 'steam');
  assert.deepEqual(started.events, [{ kind: 'started', spot: 0, ductKind: 'steam' }]);
  assert.deepEqual(startDuct(started.state, 0, 'fire').events, [{ kind: 'refused', why: 'running' }]);
});

test('the warning does not hurt, the pulse does, and the event ends at 21 s', () => {
  assert.equal(ductPulsing(running(DUCT_WARN_TICKS - 1)), false);
  assert.equal(ductPulsing(running(DUCT_WARN_TICKS)), true, 'the first pulse');
  assert.equal(ductPulsing(running(DUCT_WARN_TICKS + 90)), false, 'off for 1.9 s');
  assert.equal(ductPulsing(running(DUCT_WARN_TICKS + 204)), true, 'the next pulse, 3.4 s on');
  assert.equal(ductPulsing(running(20 * second)), false, 'the pulses stop at 20 s');
  let state = running(0);
  let ended = false;
  for (let tick = 0; tick < DUCT_END_TICKS; tick++) {
    const step = stepDuct(state, { active: false, spot: 0, random: () => 0 });
    state = step.state;
    ended ||= step.events.some((event) => event.kind === 'ended');
  }
  assert.ok(ended);
  assert.equal(state.phase, 'idle');
});

test('an automatic event comes after 7 s of crouching in a duct, at the spot the caller picked', () => {
  let state: DuctState = RESTING_DUCT;
  for (let tick = 0; tick < DUCT_FIRST_TICKS + 500; tick++) state = stepDuct(state, { active: false, spot: 3, random: () => 0 }).state;
  assert.deepEqual(state, RESTING_DUCT, 'nothing counts while the player is not in a duct');
  let started = null;
  for (let tick = 1; started === null; tick++) {
    const step = stepDuct(state, { active: true, spot: 3, random: () => 0 });
    state = step.state;
    started = step.events[0] ?? null;
  }
  assert.deepEqual(started, { kind: 'started', spot: 3, ductKind: 'fire' });
});

test('a person in the pulse takes the kind\'s damage, cold and dose only from their own kinds', () => {
  const spot = running(DUCT_WARN_TICKS);
  assert.deepEqual(ductEffect(spot, SPOTS, at(10, 0, 0), { zombie: false, powered: true }),
    { kind: 'fire', hps: DUCT_HPS.fire, coldPerSecond: 0, dosePerSecond: 0, stun: false });
  assert.equal(ductEffect(spot, SPOTS, at(10, 0, 0), { zombie: false, powered: true })?.hps, 26);
  assert.equal(ductEffect(running(DUCT_WARN_TICKS, 'cold'), SPOTS, at(10, 0, 0), { zombie: false, powered: true })?.coldPerSecond, DUCT_COLD_PER_SECOND);
  assert.equal(ductEffect(running(DUCT_WARN_TICKS, 'rad'), SPOTS, at(10, 0, 0), { zombie: false, powered: true })?.dosePerSecond, DUCT_DOSE_PER_SECOND);
  assert.equal(ductEffect(spot, SPOTS, at(200, 0, 0), { zombie: false, powered: true }), null, 'outside the duct');
  assert.equal(ductEffect(running(DUCT_WARN_TICKS + 90), SPOTS, at(10, 0, 0), { zombie: false, powered: true }), null, 'between pulses');
});

test('a shock needs power for people and stuns a zombie only when powered, and zombies take the same damage from any kind', () => {
  const shock = running(DUCT_WARN_TICKS, 'shock');
  assert.equal(ductEffect(shock, SPOTS, at(10, 0, 0), { zombie: false, powered: false }), null);
  assert.equal(ductEffect(shock, SPOTS, at(10, 0, 0), { zombie: false, powered: true })?.hps, DUCT_HPS.shock);
  assert.deepEqual(ductEffect(shock, SPOTS, at(10, 0, 0), { zombie: true, powered: true }),
    { kind: 'shock', hps: DUCT_ZOMBIE_HPS, coldPerSecond: 0, dosePerSecond: 0, stun: true });
  assert.equal(ductEffect(running(DUCT_WARN_TICKS, 'fire'), SPOTS, at(10, 0, 0), { zombie: true, powered: false })?.stun, false);
});
