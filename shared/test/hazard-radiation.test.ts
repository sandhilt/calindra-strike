import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import type { BarrierBox } from '../src/base/barriers.ts';
import { restingSeal, type RoomSeal } from '../src/base/hazards/fire-seal.ts';
import {
  CASK_PEAK, CONTAMINATION_DOSE, DOSE_HPS, DRIP_PEAK, SPILL_PEAK, SPILL_TIMING, caskLevel, contaminated, dripLevel,
  radiationAt, seepLevel, spillLevel, startSpill, stepDose, type RadSource,
} from '../src/base/hazards/radiation.ts';

const ROOM: BarrierBox = { minX: -100, maxX: 100, minY: -200, maxY: -24, minZ: -100, maxZ: 100 };
const ROOMS = [ROOM];
const INSIDE = { x: 0, y: -150, z: 0 };
const second = TICK_RATE;

const sealed = (age: number): RoomSeal => ({ phase: 'sealed', next: 1, room: 0, age });

test('a spill starts on its own timer and builds to full radiation in the room, not outside it', () => {
  const started = startSpill(restingSeal(SPILL_TIMING), 0, { powered: true, blocked: false });
  assert.deepEqual(started.events, [{ kind: 'warned', room: 0 }]);
  assert.equal(spillLevel(started.state, ROOMS, INSIDE), 0, 'the ramp starts at zero');
  assert.ok(Math.abs(spillLevel(sealed(9 * second), ROOMS, INSIDE) - SPILL_PEAK) < 1e-9, 'full after 9 s');
  assert.equal(spillLevel(sealed(9 * second), ROOMS, { x: 500, y: -150, z: 0 }), 0, 'outside the room');
});

test('the spill fades from 23 s and is gone at its end', () => {
  assert.ok(Math.abs(spillLevel(sealed(26 * second), ROOMS, INSIDE) - SPILL_PEAK / 2) < 1e-9);
  assert.equal(spillLevel(sealed(SPILL_TIMING.endTicks), ROOMS, INSIDE), 0);
});

test('a spill is refused while the room runs, while the fire runs, or without power', () => {
  const resting = restingSeal(SPILL_TIMING);
  assert.deepEqual(startSpill(resting, 0, { powered: false, blocked: false }).events, [{ kind: 'refused', why: 'power' }]);
  assert.deepEqual(startSpill(resting, 0, { powered: true, blocked: true }).events, [{ kind: 'refused', why: 'blocked' }]);
  assert.deepEqual(startSpill(sealed(100), 0, { powered: true, blocked: false }).events, [{ kind: 'refused', why: 'running' }]);
});

test('sources are strongest at their centre, fall off to nothing at their radius, and do not add up', () => {
  const source: RadSource = { x: 0, y: 0, z: 0, radius: 100, level: 0.9 };
  assert.equal(radiationAt([source], { x: 0, y: 0, z: 0 }), 0.9);
  assert.ok(Math.abs(radiationAt([source], { x: 50, y: 0, z: 0 }) - 0.9 * 0.5 ** 1.3) < 1e-9);
  assert.equal(radiationAt([source], { x: 100, y: 0, z: 0 }), 0);
  assert.equal(radiationAt([source], { x: 0, y: 200, z: 0 }), 0, 'a storey away');
  assert.equal(radiationAt([source, { ...source, level: 0.5 }], { x: 0, y: 0, z: 0 }), 0.9, 'the strongest one counts');
});

test('a wall seep weeps for about 30 s of each period and is quiet between', () => {
  assert.ok(seepLevel(0, 15 * second) > 0.99);
  assert.equal(seepLevel(0, 60 * second), 0);
  assert.equal(seepLevel(0, 15 * second), seepLevel(0, 15 * second + 80 * second), 'repeats every 80 s');
});

test('a tipped cask spills into a puddle that dries from 26 s, and a drip puddle dries in 24 s', () => {
  assert.equal(caskLevel(0), 0);
  assert.ok(caskLevel(3 * second) > 0.3 && caskLevel(3 * second) < CASK_PEAK);
  assert.equal(caskLevel(32 * second), 0);
  assert.equal(dripLevel(0), DRIP_PEAK);
  assert.equal(dripLevel(12 * second), DRIP_PEAK, 'flat for 12 s');
  assert.ok(Math.abs(dripLevel(18 * second) - DRIP_PEAK / 2) < 1e-9);
  assert.equal(dripLevel(24 * second), 0);
});

test('the dose climbs 15.3 percent a second in full radiation and falls 3 a second outside it', () => {
  let state = { dose: 0 };
  for (let tick = 0; tick < second; tick++) state = stepDose(state, SPILL_PEAK, true).state;
  assert.ok(Math.abs(state.dose - 15.3) < 1e-9);
  for (let tick = 0; tick < second; tick++) state = stepDose({ dose: state.dose }, 0, true).state;
  assert.ok(Math.abs(state.dose - 12.3) < 1e-9);
  let falling = { dose: 2 };
  for (let tick = 0; tick < second; tick++) falling = stepDose(falling, 0, false).state;
  assert.equal(falling.dose, 0, 'it never goes below zero');
});

test('a full dose hurts at 16 HP a second, and nothing hurts below it', () => {
  assert.deepEqual(stepDose({ dose: 100 }, SPILL_PEAK, true).harm, { kind: 'radiation', hps: DOSE_HPS });
  assert.equal(stepDose({ dose: 60 }, SPILL_PEAK, true).harm, null);
});

test('only a healthy person on foot falls ill, and only above 35 percent, rarely at first and often at full dose', () => {
  assert.equal(contaminated(30, true, () => 0), false, 'below the line');
  assert.equal(contaminated(100, false, () => 0), false, 'not on foot or already ill');
  assert.equal(contaminated(100, true, () => 0.0001), true, 'about 5% a second at full dose');
  assert.equal(contaminated(100, true, () => 0.001), false);
  assert.equal(contaminated(CONTAMINATION_DOSE + 1, true, () => 0.0001), false, 'a little over the line is rare');
});
