import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyCmd, assignZombieSides, becomeZombie, BTN, CollisionWorld, createPlayerState, getMaps, interruptReboot, inTerminalReach, isZombieState, maxSpeedFor, modeFitsMap,
  NO_JAMS, packState, spawnState, startZombieObjective, stepZombieObjective, switchWeapon, TICK_MS, unpackState, WEAPON, weaponDef, ZOMBIE_HEALTH,
  ZOMBIE_REBOOT_HOLD_TICKS, ZOMBIE_SPEED_MULT, ZOMBIE_SURVIVE_MS, ZOMBIE_SWING_MULT, zombieCount, zombieOutcome, type SurvivorActor, type ZombieObjective,
} from '../src/index.ts';

const terminal = { x: 0, y: 0, z: 0 };
const operator: SurvivorActor = { id: 1, using: true, onGround: true, x: 60, y: 0, z: 0 };
const open: ZombieObjective = { phase: 'reboot', hold: null };

test('only a map with a terminal plays processo zumbi', () => {
  assert.deepEqual(getMaps().filter((m) => modeFitsMap('zumbi', m)).map((m) => m.id), ['servidores', 'base']);
});

test('the terminal unlocks 45 seconds into the round, and holding it earlier does nothing', () => {
  const unlock = Math.round(ZOMBIE_SURVIVE_MS / TICK_MS);
  const start = startZombieObjective(0);
  assert.deepEqual(stepZombieObjective(start, { terminal }, [operator], unlock - 1), { objective: start, won: false });
  assert.deepEqual(stepZombieObjective(start, { terminal }, [operator], unlock), { objective: open, won: false });
});

test('three unbroken seconds at the terminal win the round on a map with no escape', () => {
  const { objective } = stepZombieObjective(open, { terminal }, [operator], 100);
  assert.deepEqual(objective, { phase: 'reboot', hold: { by: 1, doneAtTick: 100 + ZOMBIE_REBOOT_HOLD_TICKS } });
  assert.equal(stepZombieObjective(objective, { terminal }, [operator], 100 + ZOMBIE_REBOOT_HOLD_TICKS - 1).won, false);
  assert.equal(stepZombieObjective(objective, { terminal }, [operator], 100 + ZOMBIE_REBOOT_HOLD_TICKS).won, true);
});

test('release, walking off, a jump, death and damage all start the hold again', () => {
  const held = stepZombieObjective(open, { terminal }, [operator], 100).objective;
  for (const [why, survivors] of Object.entries({
    release: [{ ...operator, using: false }],
    leaving: [{ ...operator, x: 300 }],
    jump: [{ ...operator, onGround: false }],
    death: [],
  })) assert.deepEqual(stepZombieObjective(held, { terminal }, survivors, 150).objective, open, why);
  assert.deepEqual(interruptReboot(held, 2), held, 'somebody else was hurt');
  assert.deepEqual(interruptReboot(held, 1), open);
});

test('one operator at a time: a second pair of hands waits for the first to let go', () => {
  const helper = { ...operator, id: 2 };
  const held = stepZombieObjective(open, { terminal }, [operator, helper], 100).objective;
  assert.deepEqual(stepZombieObjective(held, { terminal }, [helper, operator], 110).objective, held);
  assert.deepEqual(stepZombieObjective(held, { terminal }, [helper], 120).objective, { phase: 'reboot', hold: { by: 2, doneAtTick: 120 + ZOMBIE_REBOOT_HOLD_TICKS } });
});

test('a map with an escape point asks one survivor to board after the reboot', () => {
  const places = { terminal, escape: { x: 500, y: 200, z: 0 } };
  const held: ZombieObjective = { phase: 'reboot', hold: { by: 1, doneAtTick: 200 } };
  const step = stepZombieObjective(held, places, [operator], 200);
  assert.deepEqual(step, { objective: { phase: 'escape' }, won: false });
  assert.equal(stepZombieObjective(step.objective, places, [{ ...operator, x: 500 }], 201).won, false, 'under the roof');
  assert.equal(stepZombieObjective(step.objective, places, [{ ...operator, x: 500, y: 200 }], 201).won, true);
});

test('every corner of the solid desk is in reach, the top of it is not', () => {
  assert.equal(inTerminalReach(terminal, { x: 40 + 16, y: 0, z: 24 + 16 }), true);
  assert.equal(inTerminalReach(terminal, { x: 0, y: 46, z: 0 }), false);
});

test('no zombie voids the round, then the last survivor, then the reboot, then the clock', () => {
  const round = { survivors: 2, zombiesConnected: 3, won: false, timedOut: false };
  assert.equal(zombieOutcome(round), undefined);
  assert.equal(zombieOutcome({ ...round, zombiesConnected: 0, won: true }), null);
  assert.equal(zombieOutcome({ ...round, survivors: 0, won: true, timedOut: true }), 1);
  assert.equal(zombieOutcome({ ...round, won: true, timedOut: true }), 0);
  assert.equal(zombieOutcome({ ...round, timedOut: true }), 1);
});

test('six in ten are zombies, one at least from two players on', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 10, 24].map(zombieCount), [0, 1, 1, 2, 3, 6, 14]);
});

test('bots become zombies before people, and nobody changes side without need', () => {
  const player = (id: number, bot: boolean, team = -1) => ({ id, bot, team });
  const zombies = (sides: Map<number, number>) => [...sides].filter(([, team]) => team === 1).map(([id]) => id);
  assert.deepEqual(zombies(assignZombieSides([player(1, false), player(2, false), player(3, true), player(4, true), player(5, true)])), [3, 4, 5]);
  assert.deepEqual(zombies(assignZombieSides([player(1, false), player(2, false), player(3, false), player(4, false), player(5, true)])), [1, 2, 5]);
  assert.deepEqual(zombies(assignZombieSides([player(1, false, 0), player(2, false, 1), player(3, false, 0)])), [2]);
});

test('a zombie holds the hammer in every slot, walks slower and claws slower, and the packed state keeps it so', () => {
  const s = createPlayerState();
  becomeZombie(s);
  for (const slot of [1, 2, 3, 4]) {
    switchWeapon(s, slot);
    assert.equal(s.weapon, WEAPON.HAMMER);
  }
  assert.deepEqual([s.health, s.armor], [ZOMBIE_HEALTH, 0]);
  const copy = createPlayerState();
  unpackState(packState(s), copy);
  assert.equal(isZombieState(copy), true);
  assert.equal(isZombieState(createPlayerState()), false);
  assert.equal(copy.health, ZOMBIE_HEALTH);
  assert.equal(maxSpeedFor(copy), weaponDef(WEAPON.HAMMER).speed * ZOMBIE_SPEED_MULT);
  const map = getMaps().find((m) => m.id === 'servidores')!;
  spawnState(s, -864, 0, -672, 0, WEAPON.RIFLE);
  s.dropping = false;
  becomeZombie(s);
  applyCmd(new CollisionWorld(map), s, { seq: 1, buttons: BTN.ATTACK, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS);
  assert.equal(s.nextFire - s.tick, Math.round(weaponDef(WEAPON.HAMMER).fireTicks * ZOMBIE_SWING_MULT));
});
