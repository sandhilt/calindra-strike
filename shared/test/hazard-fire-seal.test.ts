import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import type { Vec3 } from '../src/math.ts';
import {
  FIRE_HPS_CROUCHED, FIRE_HPS_STANDING, FIRE_HPS_ZOMBIE, SHORT_TIMING, fireDamage, fireHeat, restingSeal, sealedRoom,
  startShort, stepShort, type RoomSeal, type RoomSealInput,
} from '../src/base/hazards/fire-seal.ts';
import type { BarrierBox } from '../src/base/barriers.ts';

const ROOM: BarrierBox = { minX: -100, maxX: 100, minY: -200, maxY: -24, minZ: -100, maxZ: 100 };
const FAR_ROOM: BarrierBox = { minX: 500, maxX: 600, minY: -200, maxY: -24, minZ: 500, maxZ: 600 };
const ROOMS = [ROOM, FAR_ROOM];
const INSIDE: Vec3 = { x: 0, y: -150, z: 0 };

const input = (over: Partial<RoomSealInput> = {}): RoomSealInput => ({
  active: true, powered: true, blocked: false, flooding: false, rooms: ROOMS, random: () => 0, ...over,
});

const sealed = (age: number, room = 0): RoomSeal => ({ phase: 'sealed', next: 1, room, age });

test('a short waits for the first zombie, warns, seals, and opens again by itself', () => {
  let state = restingSeal(SHORT_TIMING);
  for (let tick = 0; tick < 10_000; tick++) state = stepShort(state, input({ active: false })).state;
  assert.deepEqual(state, { phase: 'idle', next: SHORT_TIMING.firstTicks }, 'nothing counts while inactive');

  let warnedAt = -1;
  for (let tick = 1; warnedAt < 0; tick++) {
    const step = stepShort(state, input());
    state = step.state;
    if (step.events.length > 0) warnedAt = tick;
  }
  assert.equal(warnedAt, SHORT_TIMING.firstTicks, 'the timer runs out on its own tick');
  assert.deepEqual(state, { phase: 'warning', next: SHORT_TIMING.gapMinTicks, room: 0, age: 0 });

  const log: Array<[number, string]> = [];
  for (let age = 1; age <= SHORT_TIMING.endTicks; age++) {
    const step = stepShort(state, input({ active: false }));
    state = step.state;
    for (const event of step.events) log.push([age, event.kind]);
  }
  assert.deepEqual(log, [[SHORT_TIMING.warnTicks, 'sealed'], [SHORT_TIMING.endTicks, 'opened']]);
  assert.equal(sealedRoom(state), null);
});

test('the doors stay shut only while the room is sealed', () => {
  assert.equal(sealedRoom(sealed(400, 1)), 1);
  assert.equal(sealedRoom({ phase: 'warning', next: 1, room: 1, age: 100 }), null, 'the warning leaves them open');
  assert.equal(sealedRoom(restingSeal(SHORT_TIMING)), null);
});

test('a manual short is refused while one runs, without power, or while another hazard does', () => {
  const resting = restingSeal(SHORT_TIMING);
  assert.deepEqual(startShort(resting, 1, { powered: false, blocked: false }).events, [{ kind: 'refused', why: 'power' }]);
  assert.deepEqual(startShort(resting, 1, { powered: true, blocked: true }).events, [{ kind: 'refused', why: 'blocked' }]);
  assert.deepEqual(startShort(sealed(100), 1, { powered: true, blocked: false }).events, [{ kind: 'refused', why: 'running' }]);
  const started = startShort(resting, 1, { powered: true, blocked: false });
  assert.deepEqual(started.events, [{ kind: 'warned', room: 1 }]);
});

test('no automatic short starts while flooding, without power, or while another hazard runs, and the timer still resets', () => {
  const due: RoomSeal = { phase: 'idle', next: 1 };
  for (const blocked of [{ flooding: true }, { powered: false }, { blocked: true }]) {
    const step = stepShort(due, input(blocked));
    assert.deepEqual(step.events, []);
    assert.equal(step.state.phase, 'idle');
    assert.equal(step.state.next, SHORT_TIMING.gapMinTicks);
  }
});

test('the fire builds up, holds, and dies down over its life', () => {
  const second = TICK_RATE;
  assert.equal(fireHeat(0), 0);
  assert.equal(fireHeat(2 * second), 0);
  assert.equal(fireHeat(5 * second), 0.5);
  assert.equal(fireHeat(8 * second), 1);
  assert.equal(fireHeat(17 * second), 1);
  assert.ok(Math.abs(fireHeat(22 * second) - 4 / 9) < 1e-9);
  assert.equal(fireHeat(26 * second), 0);
});

test('the heat integral from 6 s to 26 s is about 15 seconds at full strength', () => {
  let integral = 0;
  for (let age = 6 * TICK_RATE; age < 26 * TICK_RATE; age++) integral += fireHeat(age) / TICK_RATE;
  assert.ok(integral > 15.1 && integral < 15.25, `integral ${integral}`);
});

test('a standing person burns hardest, a crouched one far less, and a zombie most, only inside the sealed room', () => {
  const peak = sealed(8 * TICK_RATE);
  assert.deepEqual(fireDamage(peak, ROOMS, INSIDE, false, false), { kind: 'fire', hps: FIRE_HPS_STANDING });
  assert.deepEqual(fireDamage(peak, ROOMS, INSIDE, true, false), { kind: 'fire', hps: FIRE_HPS_CROUCHED });
  assert.deepEqual(fireDamage(peak, ROOMS, INSIDE, false, true), { kind: 'fire', hps: FIRE_HPS_ZOMBIE });
  assert.equal(fireDamage(peak, ROOMS, { x: 550, y: -150, z: 550 }, false, false), null, 'the other room');
  assert.equal(fireDamage({ phase: 'warning', next: 1, room: 0, age: 8 * TICK_RATE }, ROOMS, INSIDE, false, false), null,
    'no fire before the doors shut');
});

test('a standing person in the fire dies in about 210 HP, a crouched one lives', () => {
  let standing = 0;
  let crouched = 0;
  for (let age = 6 * TICK_RATE; age < 28 * TICK_RATE; age++) {
    standing += (fireDamage(sealed(age), ROOMS, INSIDE, false, false)?.hps ?? 0) / TICK_RATE;
    crouched += (fireDamage(sealed(age), ROOMS, INSIDE, true, false)?.hps ?? 0) / TICK_RATE;
  }
  assert.ok(standing > 200 && standing < 225, `standing ${standing}`);
  assert.ok(crouched > 70 && crouched < 80, `crouched ${crouched}`);
});
