import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import { BASE_REWARDS as base } from '../src/maps/base/rewards.ts';
import {
  BOON_FIRST_TICKS, BOON_LIFE_TICKS, RESTING_BOONS, stepBoons, takeBoon,
} from '../src/base/boons.ts';
import { BUFF_TICKS, NO_BUFFS, grantBuff, rewardDamageShare, rewardPaceShare, rewardTakenShare, stepBuffs } from '../src/base/buffs.ts';
import { callDog, stepDog } from '../src/base/companion.ts';
import { stepGear, takeGear } from '../src/base/gear.ts';
import { dealPatients } from '../src/base/patients.ts';
import { reactorPressHits, stepReactor, type ReactorNeedle } from '../src/base/reactor.ts';
import { rewardChoice } from '../src/base/rewards-interactions.ts';
import { readRewards, rewardRows, type RewardRows } from '../src/base/rewards-wire.ts';

const origin = { x: 0, y: 0, z: 0 };
const player = { ...origin, id: 1, alive: true, onFoot: true, zombie: false, ill: false };
const clear = () => true;
const first = () => 0;
const last = () => 0.999;

test('gear cooldowns are per place and a later grant cannot shorten a buff', () => {
  const firstTake = takeGear([0, 0], 0, 2);
  assert.deepEqual(firstTake, [2, 0]);
  assert.equal(takeGear(firstTake, 0, 2), firstTake);
  assert.deepEqual(stepGear(stepGear(firstTake)), [0, 0]);

  const buffs = grantBuff(grantBuff(grantBuff(NO_BUFFS, 'vest'), 'ammo'), 'pace');
  assert.equal(rewardDamageShare(buffs), 2);
  assert.equal(rewardTakenShare(buffs), 0.5);
  assert.equal(rewardPaceShare(buffs), 1.3);
  assert.deepEqual(grantBuff(buffs, 'ammo', TICK_RATE), buffs);
  assert.equal(stepBuffs(buffs).vest, BUFF_TICKS.vest - 1);
  assert.equal(rewardDamageShare(stepBuffs({ ...NO_BUFFS, ammo: 1 })), 1);
});

test('finds exclude every survivor within 350 units in 3D and do not repeat', () => {
  const nooks = [origin, { x: 1000, y: 0, z: 0 }, { x: 2000, y: -400, z: 0 }];
  const due = { ...RESTING_BOONS, next: 1 };
  const survivors = [{ x: 350, y: 0, z: 0 }, { x: 1000, y: 300, z: 0 }, { x: 2000, y: 0, z: 0 }];
  const spawned = stepBoons(due, nooks, survivors, survivors, first);
  assert.deepEqual(spawned.find, { kind: 'ammo', nook: 2, age: 0 });
  const picked = takeBoon(spawned, last);
  assert.equal(picked.next, Math.ceil((60 + 0.999 * 50) * TICK_RATE));
  assert.equal(stepBoons({ ...picked, next: 1 }, nooks, survivors, survivors, first).find?.kind, 'serum');
  assert.equal(stepBoons(due, [origin], survivors, survivors, () => assert.fail('no draw when every nook is blocked')), due);
  assert.equal(stepBoons(RESTING_BOONS, nooks, [], [], first).next, BOON_FIRST_TICKS);
});

test('an old find remains until everybody leaves its 300-unit radius', () => {
  const old = { ...RESTING_BOONS, find: { kind: 'ammo' as const, nook: 0, age: BOON_LIFE_TICKS - 1 } };
  const nearby = stepBoons(old, [origin], [], [{ ...origin, y: 300 }], first);
  assert.equal(nearby.find?.age, BOON_LIFE_TICKS);
  assert.deepEqual(stepBoons(nearby, [origin], [], [{ ...origin, y: 301 }], first), {
    ...RESTING_BOONS, find: null, next: 40 * TICK_RATE,
  });
});

test('dog retains its last clear line, returns across floors, and only bites a clear target', () => {
  const dog = callDog(player, clear);
  const near = { ...origin, x: 60, id: 2 };
  const distantFloor = { ...near, y: 80, id: 3 };
  assert.deepEqual(stepDog(dog, player, [distantFloor, near], clear).bite, { target: 2, damage: 7, cause: 'dog' });
  assert.equal(stepDog(dog, player, [near], () => false).bite, null);

  const moved = { ...player, x: 200 };
  const following = stepDog(dog, moved, [], clear).dog;
  assert.ok(following);
  const behindCorner = { ...moved, x: 230, z: 200 };
  const keepingLine = stepDog(following, behindCorner, [], (_, to) => to.z === 0).dog;
  assert.ok(keepingLine && keepingLine.at.x > following.at.x);
  assert.equal(keepingLine.at.z, 0);
  const upstairs = { ...behindCorner, y: 200 };
  assert.deepEqual(stepDog(keepingLine, upstairs, [], clear).dog?.at, { x: 270, y: 200, z: 200 });
  assert.equal(stepDog({ ...dog, left: 1 }, player, [], clear).dog, null);
});

test('each ward deals 0 to 4 patients independently without using any bed twice', () => {
  assert.equal(dealPatients(base.beds, first), 0);
  assert.equal(dealPatients(base.beds, last), 255);
  const draws = [0, 0.4, 0.9, 0.2];
  assert.equal(dealPatients(base.beds, () => draws.shift() ?? assert.fail('extra patient draw')), (1 << 7) | (1 << 5));
});

test('needle grace covers both timing edges, including the falling part of the cycle', () => {
  const heat = 12;
  const phasePerSecond = 2.1 + 1.5 * heat / 100;
  const needle: ReactorNeedle = { station: 'tank', player: 1, green: 0.65, phase: 0, hits: 0 };
  const left = Math.asin(2 * needle.green - 1);
  const right = Math.asin(2 * (needle.green + 0.2) - 1);
  for (const phase of [left - 0.099 * phasePerSecond, right + 0.099 * phasePerSecond,
    Math.PI - right - 0.099 * phasePerSecond, Math.PI - left + 0.099 * phasePerSecond]) {
    assert.equal(reactorPressHits({ ...needle, phase }, heat), true);
  }
  for (const phase of [left - 0.101 * phasePerSecond, right + 0.101 * phasePerSecond,
    Math.PI - right - 0.101 * phasePerSecond, Math.PI - left + 0.101 * phasePerSecond]) {
    assert.equal(reactorPressHits({ ...needle, phase }, heat), false);
  }
});

test('hot reactor heat climbs at 35 percent of its usual rate during a game', () => {
  const hot = stepReactor({ kind: 'calm', heat: 0, cool: 0, next: 1 }, base, false, first).state;
  assert.ok(hot.kind === 'hot');
  const playing = { ...hot, game: { station: 'tank' as const, player: 1, hits: 0, green: 0.2, phase: 0, elapsed: 0, pressed: true } };
  const normal = stepReactor(playing, base, false, first).state;
  const slow = stepReactor(playing, base, true, first).state;
  assert.ok(Math.abs((slow.heat - hot.heat) / (normal.heat - hot.heat) - 0.35) < 1e-10);
  assert.ok(slow.kind === 'hot' && slow.game && slow.game.phase > 0);
});

test('reward selection observes outbreak, body state, single-floor reach and rival distance', () => {
  const calm = readRewards({}, base);
  const ammo = { ...player, ...base.caches[0].at };
  assert.equal(rewardChoice(base, calm, ammo), null);
  const world = { ...calm, active: true };
  assert.deepEqual(rewardChoice(base, world, ammo)?.ref, { kind: 'cache', index: 0 });
  assert.equal(rewardChoice(base, world, ammo, 0), null);
  assert.equal(rewardChoice(base, world, { ...ammo, y: -200 }), null);
  assert.equal(rewardChoice(base, world, { ...ammo, zombie: true }), null);
  assert.equal(rewardChoice(base, world, { ...ammo, onFoot: false }), null);
  assert.equal(rewardChoice(base, world, { ...ammo, alive: false }), null);
});

test('reward rows round trip gear, reactor phase and ownership, patients and personal effects', () => {
  const rows: RewardRows = {
    a: 1, l: [[0, 3]], c: [[2, 50]], f: [2, 3, 90], p: 161, b: [[1, 2, 3, 4, 5]],
    d: [[1, 2, 3, 4, 5]], h: [91.234, 1], i: [[0, 7], [2, 7.123, 8, 9]], g: [1, 7, 2, 0.43, 1234.56789],
  };
  const read = readRewards(rows, base);
  assert.equal(read.boon?.kind, 'spring');
  assert.deepEqual(read.reactor, {
    kind: 'hot', heat: 91.234,
    items: { boron: { kind: 'carried', by: 7 }, reagent: null, sample: { kind: 'floor', at: { x: 7.123, y: 8, z: 9 } } },
    game: { station: 'core', player: 7, hits: 2, green: 0.43, phase: 1234.56789 },
  });
  assert.deepEqual(rewardRows(read), rows);
  assert.deepEqual(rewardRows(readRewards({}, base)), {});
  assert.deepEqual(rewardRows(readRewards({ r: [0, 10] }, base)), { r: [0, 10] });
});
