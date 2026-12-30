import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyCmd, becomeZombie, BTN, CollisionWorld, createPlayerState, drawFirstIll, drawZombieHorde, getMaps, hordeRules, interruptReboot, inTerminalReach, isHealthyPrey, isZombieState, maxSpeedFor, modeFitsMap,
  NO_JAMS, packState, riseZombieObjective, spawnState, startZombieObjective, stepZombieObjective, switchWeapon, TICK_MS, unpackState, WEAPON, weaponDef, ZOMBIE_CALM_TICKS,
  ZOMBIE_ESCAPE_ROUND_MS, ZOMBIE_HEALTH, ZOMBIE_REBOOT_HOLD_TICKS, ZOMBIE_REBOOT_MS, ZOMBIE_SPEED_MULT, ZOMBIE_SURVIVE_MS, ZOMBIE_SWING_MULT, zombieCount, zombieOutcome,
  zombieRoundEnd, type SurvivorActor, type ZombieObjective,
} from '../src/index.ts';

const terminal = { x: 0, y: 0, z: 0 };
const operator: SurvivorActor = { id: 1, using: true, onGround: true, x: 60, y: 0, z: 0 };
const open: ZombieObjective = { phase: 'reboot', hold: null };

test('only a map with a terminal plays processo zumbi', () => {
  assert.deepEqual(getMaps().filter((m) => modeFitsMap('zumbi', m)).map((m) => m.id), ['servidores', 'base']);
});

test('the round opens calm for 18 seconds, with no unlock and no outcome until the first zombie rises', () => {
  assert.equal(ZOMBIE_CALM_TICKS, Math.round(18_000 / TICK_MS));
  const calm = startZombieObjective(100);
  assert.deepEqual(calm, { phase: 'calm', illAtTick: 100 + ZOMBIE_CALM_TICKS, ill: null });
  assert.deepEqual(stepZombieObjective(calm, { terminal }, [operator], 100 + 10 * ZOMBIE_CALM_TICKS), { objective: calm, won: false });
});

test('the terminal unlocks 45 seconds after the rise, and holding it earlier does nothing', () => {
  const unlock = Math.round(ZOMBIE_SURVIVE_MS / TICK_MS);
  const start = riseZombieObjective(0);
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

test('no zombie yet means no outcome in calm, whatever the head count says', () => {
  const calm = { phase: 'calm' as const, survivors: 3, zombiesConnected: 0, won: false, timedOut: true };
  assert.equal(zombieOutcome(calm), undefined);
  assert.equal(zombieOutcome({ ...calm, survivors: 0, won: true }), undefined, 'no survivor left is no zombie win before a zombie exists');
});

test('after the rise: no zombie voids the round, then the last survivor, then the reboot, then the clock', () => {
  const round = { phase: 'survive' as const, survivors: 2, zombiesConnected: 3, won: false, timedOut: false };
  assert.equal(zombieOutcome(round), undefined);
  assert.equal(zombieOutcome({ ...round, zombiesConnected: 0, won: true }), null);
  assert.equal(zombieOutcome({ ...round, survivors: 0, won: true, timedOut: true }), 1);
  assert.equal(zombieOutcome({ ...round, won: true, timedOut: true }), 0);
  assert.equal(zombieOutcome({ ...round, timedOut: true }), 1);
});

test('the round runs out 75 seconds after the rise, or 8 minutes after it on a map with an escape', () => {
  const rise = 1_000_000;
  assert.equal(zombieRoundEnd(rise, undefined), rise + ZOMBIE_SURVIVE_MS + ZOMBIE_REBOOT_MS);
  assert.equal(ZOMBIE_SURVIVE_MS + ZOMBIE_REBOOT_MS, 75_000);
  assert.equal(zombieRoundEnd(rise, { x: 500, y: 200, z: 0 }), rise + ZOMBIE_ESCAPE_ROUND_MS);
  assert.equal(ZOMBIE_ESCAPE_ROUND_MS, 8 * 60_000);
});

const TERMINAL = hordeRules({});
const ESCAPE = hordeRules({ escape: { x: 0, y: 0, z: 0 } });

test('a map with an escape gets a lighter horde: fewer zombies, half the health, a longer way back', () => {
  assert.deepEqual([1, 2, 4, 5, 12].map((n) => zombieCount(n, ESCAPE)), [0, 1, 1, 2, 4]);
  assert.ok(ESCAPE.health < TERMINAL.health && ESCAPE.respawnTicks > TERMINAL.respawnTicks);
  const s = createPlayerState();
  becomeZombie(s, ESCAPE);
  assert.equal(s.health, ESCAPE.health);
});

test('six in ten are zombies, one at least from two players on', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 10, 24].map((n) => zombieCount(n, TERMINAL)), [0, 1, 1, 2, 3, 6, 14]);
});

test('the first ill is drawn with the injected random from those standing', () => {
  const standing = ['a', 'b', 'c', 'd'];
  assert.equal(drawFirstIll(standing, () => 0), 'a');
  assert.equal(drawFirstIll(standing, () => 0.999), 'd');
  assert.equal(drawFirstIll([], () => 0.5), undefined);
});

test('the horde is the other zombies of the head count, drawn from bots only, and empty without bots', () => {
  const player = (id: number, bot: boolean) => ({ id, bot });
  const random = () => 0.5;
  assert.deepEqual(drawZombieHorde([player(1, false), player(2, false), player(3, false), player(4, false), player(5, true)], TERMINAL, random), [5], 'three zombies: the first ill and two more, one bot exists');
  assert.deepEqual(drawZombieHorde([player(1, false), player(2, false)], TERMINAL, random), [], 'one zombie alone');
  assert.deepEqual(drawZombieHorde([player(1, true), player(2, true)], TERMINAL, random), [], 'the first ill starts alone even with bots');
  const crowd = [player(1, false), player(2, false), ...Array.from({ length: 8 }, (_, i) => player(10 + i, true))];
  const horde = drawZombieHorde(crowd, TERMINAL, random);
  assert.equal(horde.length, zombieCount(crowd.length, TERMINAL) - 1);
  assert.equal(new Set(horde).size, horde.length, 'no bot twice');
  assert.ok(horde.every((id) => id >= 10), 'people are never in the horde');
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
  s.rooted = true;
  becomeZombie(s);
  assert.equal(s.rooted, false, 'the rise frees the first ill');
  applyCmd(new CollisionWorld(map), s, { seq: 1, buttons: BTN.ATTACK, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS);
  assert.equal(s.nextFire - s.tick, Math.round(weaponDef(WEAPON.HAMMER).fireTicks * ZOMBIE_SWING_MULT));
});

test('a zombie is after the healthy survivors: not the coughing, the fallen, the dead or its own side', () => {
  const healthy = { team: 0, alive: true, coughing: false, fallen: false };
  assert.equal(isHealthyPrey(healthy), true);
  for (const change of [{ team: 1 }, { alive: false }, { coughing: true }, { fallen: true }]) assert.equal(isHealthyPrey({ ...healthy, ...change }), false);
});
