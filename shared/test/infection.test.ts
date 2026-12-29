import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BTN, clawInfection, CollisionWorld, coughOffsetsTicks, createPlayerState, getMaps, HEALTHY, INFECTION_COUGH_SPEED_MULT, INFECTION_COUGH_TICKS,
  INFECTION_FALLEN_TICKS, infectionPercent, isUntouchable, applyCmd, maxSpeedFor, NO_JAMS, packState, spawnState, STANCE, stepInfection, unpackState,
  WEAPON, type Infection,
} from '../src/index.ts';

const ZOMBIE = 7;
const claws = (count: number, tick = 0): Infection => {
  let infection = HEALTHY;
  for (let i = 0; i < count; i++) infection = clawInfection(infection, ZOMBIE, tick, true);
  return infection;
};

test('each claw adds 18 percent and the sixth starts the cough', () => {
  assert.deepEqual(claws(1), { kind: 'meter', percent: 18 });
  assert.deepEqual(claws(5), { kind: 'meter', percent: 90 });
  assert.deepEqual(claws(6, 100), { kind: 'cough', by: ZOMBIE, endsAtTick: 100 + INFECTION_COUGH_TICKS });
  assert.equal(infectionPercent(claws(6)), 100);
});

test('more claws do not restart a cough', () => {
  const cough = claws(6, 100);
  assert.equal(clawInfection(cough, 9, 200, true), cough);
});

test('the cough ends in a fall and the fallen rises, each on its tick', () => {
  const cough = claws(6);
  assert.deepEqual(stepInfection(cough, INFECTION_COUGH_TICKS - 1), { infection: cough });
  const fall = stepInfection(cough, INFECTION_COUGH_TICKS);
  assert.deepEqual(fall, { infection: { kind: 'fallen', by: ZOMBIE, risesAtTick: INFECTION_COUGH_TICKS + INFECTION_FALLEN_TICKS }, event: 'fall' });
  assert.equal(stepInfection(fall.infection, INFECTION_COUGH_TICKS + INFECTION_FALLEN_TICKS - 1).event, undefined);
  assert.deepEqual(stepInfection(fall.infection, INFECTION_COUGH_TICKS + INFECTION_FALLEN_TICKS), { infection: HEALTHY, event: 'rise' });
});

test('switched off, a claw infects nobody', () => {
  assert.equal(clawInfection(HEALTHY, ZOMBIE, 0, false), HEALTHY);
});

test('the coughs come faster and faster until the fall', () => {
  const offsets = coughOffsetsTicks();
  const gaps = offsets.slice(1).map((at, i) => at - offsets[i]);
  assert.equal(offsets[0], 0);
  assert.ok(offsets.length >= 6 && offsets.at(-1)! < INFECTION_COUGH_TICKS);
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] <= gaps[i - 1], `gap ${i} grew`);
});

test('a coughing player walks slower on their feet only', () => {
  const s = createPlayerState();
  const speed = maxSpeedFor(s);
  s.coughing = true;
  assert.equal(maxSpeedFor(s), speed * INFECTION_COUGH_SPEED_MULT);
  s.stance = STANCE.CROUCH;
  assert.equal(maxSpeedFor(s), speed);
});

test('the fallen lie still whatever they press, cannot be hurt, and the packed state carries both stages', () => {
  const map = getMaps().find((m) => m.id === 'servidores')!;
  const world = new CollisionWorld(map);
  const s = createPlayerState();
  spawnState(s, -864, 0, -672, 1, WEAPON.RIFLE);
  s.dropping = false;
  s.onGround = true;
  s.fallen = true;
  const { x, z, yaw } = s;
  for (let seq = 1; seq <= 60; seq++) {
    const shot = applyCmd(world, s, { seq, buttons: BTN.FWD | BTN.ATTACK | BTN.JUMP, yaw: 0, pitch: 0, weapon: 2, interp: 0 }, 1, NO_JAMS);
    assert.equal(shot, null);
  }
  assert.deepEqual([s.x, s.z, s.yaw, s.weapon, s.stance], [x, z, yaw, WEAPON.RIFLE, STANCE.PRONE]);
  assert.equal(isUntouchable(s, false), true);
  const copy = createPlayerState();
  unpackState(packState({ ...s, coughing: true }), copy);
  assert.deepEqual([copy.coughing, copy.fallen], [true, true]);
});
