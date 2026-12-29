import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BTN, clawInfection, CollisionWorld, coughOffsetsTicks, createPlayerState, firstIllness, getMaps, HEALTHY, INFECTION_COUGH_SPEED_MULT, INFECTION_COUGH_TICKS,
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

test('the first ill coughs with nobody to credit, falls with no biter, and rises after the fall', () => {
  const cough = firstIllness(100);
  assert.deepEqual(cough, { kind: 'cough', by: null, endsAtTick: 100 + INFECTION_COUGH_TICKS });
  assert.equal(clawInfection(cough, ZOMBIE, 200, true), cough, 'a claw does not restart the first cough');
  const fall = stepInfection(cough, cough.endsAtTick);
  assert.deepEqual(fall, { infection: { kind: 'fallen', by: null, risesAtTick: cough.endsAtTick + INFECTION_FALLEN_TICKS }, event: 'fall' });
  assert.deepEqual(stepInfection(fall.infection, cough.endsAtTick + INFECTION_FALLEN_TICKS), { infection: HEALTHY, event: 'rise' });
});

test('a rooted player cannot walk, jump, sprint or crouch, but turns and shoots', () => {
  const map = getMaps().find((m) => m.id === 'servidores')!;
  const world = new CollisionWorld(map);
  const s = createPlayerState();
  spawnState(s, -864, 0, -672, 0, WEAPON.RIFLE);
  s.dropping = false;
  s.onGround = true;
  s.rooted = true;
  const [x, y, z] = [s.x, s.y, s.z];
  for (let seq = 1; seq <= 60; seq++) {
    const shot = applyCmd(world, s, { seq, buttons: BTN.FWD | BTN.JUMP | BTN.SPRINT | BTN.DUCK, yaw: seq * 0.05, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS);
    assert.equal(shot, null);
  }
  assert.deepEqual([s.x, s.y, s.z, s.onGround, s.stance], [x, y, z, true, STANCE.STAND]);
  assert.ok(s.yaw > 0.5, 'the view turns');
  let shots = 0;
  for (let seq = 61; seq <= 200 && shots === 0; seq++) {
    if (applyCmd(world, s, { seq, buttons: BTN.ATTACK, yaw: s.yaw, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS)) shots++;
  }
  assert.equal(shots, 1, 'the rooted player fires');
  assert.deepEqual([s.x, s.z], [x, z]);
});
