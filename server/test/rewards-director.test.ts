import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BOON_FIRST_TICKS, BUFF_TICKS, CACHE_RESTOCK_TICKS, LOCKER_RESTOCK_TICKS, REACTOR_BLACKOUT_TICKS,
  REACTOR_COOL_TICKS, REACTOR_FIRST_TICKS, REACTOR_IMMUNE_TICKS, REACTOR_REST_SECONDS, TICK_RATE,
  SPECIMEN_NAMES, WEAPON, readRewards, type Vec3,
} from '@calindra-strike/shared';
import { BASE_REWARDS as places } from '../../shared/src/maps/base/rewards.ts';
import { RewardsDirector, type RewardBody, type RewardPlayer } from '../src/rewards-director.ts';

const origin = { x: 0, y: 0, z: 0 };
const player = (id: number, at: Vec3 = origin): RewardPlayer => ({
  ...at, id, alive: true, awake: true, zombie: false, onFoot: true, ill: false, pistolOnly: true,
});
const clear = () => true;
const input = (bodies: readonly RewardBody[], active = true) => ({ bodies, active, clear });

function advance(director: RewardsDirector, bodies: readonly RewardBody[], ticks: number, active = true) {
  const frame = input(bodies, active);
  for (let i = 1; i < ticks; i++) director.step(frame);
  return director.step(frame);
}

function round(random = () => 0.5): RewardsDirector {
  const director = new RewardsDirector({ places });
  director.reset(random);
  return director;
}

test('the calm equips every player at the barracks, with shared cooldowns and no other rewards', () => {
  const director = round();
  const first = player(1, places.caches[2].at);
  const second = player(2, places.caches[2].at);
  const bare = player(1, places.lockers[0].at);
  const locker = player(1, { ...places.lockers[4].at, x: places.lockers[4].at.x - 45 });
  assert.deepEqual(director.use(bare).orders, []);
  assert.deepEqual(director.use(locker).orders, [{ kind: 'arm', target: 1, weapon: places.lockers[4].weapon }]);
  assert.deepEqual(director.use({ ...locker, id: 2 }).orders, []);
  assert.deepEqual(director.use(first).orders, [{ kind: 'vest', target: 1 }, { kind: 'arm', target: 1, weapon: WEAPON.RIFLE }]);
  assert.equal(director.takenShare(1), 0.5);
  assert.equal(director.takenShare(2), 1);
  assert.deepEqual(director.use(second).orders, []);
  advance(director, [first, second], CACHE_RESTOCK_TICKS.kit - 1, false);
  assert.deepEqual(director.use(second).orders, []);
  advance(director, [first, second], 1, false);
  assert.deepEqual(director.use({ ...second, pistolOnly: false }).orders, [{ kind: 'vest', target: 2 }]);
  advance(director, [first, second], LOCKER_RESTOCK_TICKS - CACHE_RESTOCK_TICKS.kit, false);
  assert.deepEqual(director.use({ ...locker, id: 2 }).orders, [{ kind: 'arm', target: 2, weapon: places.lockers[4].weapon }]);
  advance(director, [first, second], REACTOR_FIRST_TICKS, false);
  assert.equal(director.snapshot().h, undefined);
  assert.equal(director.snapshot().p, undefined);
  assert.equal(director.snapshot().f, undefined);
});

test('ammo and serum affect their owner only and illness, death and departure remove benefits', () => {
  const director = round();
  const first = player(1, places.caches[0].at);
  const second = player(2, places.caches[1].at);
  director.step(input([first, second]));
  assert.deepEqual(director.use(first).events, [{ kind: 'cache', target: 1, cache: 0, reward: 'ammo' }]);
  assert.deepEqual(director.use({ ...first, id: 2 }).events, []);
  assert.deepEqual(director.use(second).orders, [{ kind: 'cure', target: 2 }]);
  assert.equal(director.damageShare(1), 2);
  assert.equal(director.damageShare(2), 1);
  assert.equal(director.immune(1), false);
  assert.equal(director.immune(2), true);
  director.step(input([{ ...first, ill: true }, { ...second, alive: false }]));
  assert.equal(director.damageShare(1), 1);
  assert.equal(director.immune(2), false);
  advance(director, [first, second], CACHE_RESTOCK_TICKS.ammo);
  director.use(first);
  advance(director, [first, second], BUFF_TICKS.ammo - 1);
  assert.equal(director.damageShare(1), 2);
  director.step(input([first, second]));
  assert.equal(director.damageShare(1), 1);
  director.use(second);
  director.forget(2);
  assert.equal(director.immune(2), false);
});

test('a dog find belongs to the first survivor to use it and produces uncredited harm', () => {
  const director = round(() => 0.99);
  const keeper = player(1);
  const other = player(2);
  advance(director, [keeper, other], BOON_FIRST_TICKS);
  const find = readRewards(director.snapshot(), places).boon;
  assert.ok(find);
  assert.equal(find.kind, 'dog');
  const foundAt = places.nooks[find.nook];
  const owner = player(1, foundAt);
  director.use(owner);
  assert.deepEqual(director.use(player(2, foundAt)).events, []);
  assert.deepEqual(readRewards(director.snapshot(), places).dogs.map(({ owner }) => owner), [1]);
  const at = { ...foundAt, x: foundAt.x + 42 };
  const sleeper = { ...player(2, at), zombie: true, awake: false };
  const zombie = { ...player(3, at), zombie: true };
  assert.deepEqual(director.step(input([owner, sleeper, zombie])).harm, [{ target: 3, damage: 7, cause: 'dog' }]);
  assert.deepEqual(director.step({ ...input([owner, zombie]), clear: () => false }).harm, []);
  assert.deepEqual(director.step(input([{ ...owner, ill: true }, zombie])).events, [{ kind: 'dog-left', target: 1 }]);
});

test('reactor waits for the first zombie plus 120 seconds, leaks on loss, and waits 130 seconds before restarting', () => {
  const director = round(() => 0);
  const bodies = [player(1)];
  advance(director, bodies, REACTOR_FIRST_TICKS, false);
  assert.deepEqual(director.use(player(1, places.boron)).events, []);
  advance(director, bodies, REACTOR_FIRST_TICKS - 1);
  assert.equal(director.snapshot().h, undefined);
  assert.deepEqual(advance(director, bodies, 1).events, [{ kind: 'reactor', phase: 'hot' }]);
  const maxTicks = 105 * TICK_RATE;
  let loss;
  for (let i = 0; i < maxTicks && !loss; i++) {
    const step = director.step(input(bodies));
    if (step.orders.length) loss = step;
  }
  assert.ok(loss);
  assert.deepEqual(loss.orders, [{ kind: 'blackout', ticks: REACTOR_BLACKOUT_TICKS }, { kind: 'leak-room', room: places.reactorRoom }]);
  assert.deepEqual(loss.events, [{ kind: 'reactor', phase: 'overheated' }]);
  assert.deepEqual(director.snapshot().r, [35, 0]);
  advance(director, bodies, REACTOR_REST_SECONDS * TICK_RATE - 1);
  assert.equal(director.snapshot().h, undefined);
  assert.deepEqual(advance(director, bodies, 1).events, [{ kind: 'reactor', phase: 'hot' }]);
});

test('the reagent falls at the current feet as a carrier goes down and boron stays recoverable after departure', () => {
  const director = round();
  const carrier = player(1, places.reagent);
  const helper = player(2, places.boron);
  advance(director, [carrier, helper], REACTOR_FIRST_TICKS);
  director.use(carrier);
  director.use(helper);
  const fall = { x: -1000, y: -200, z: 80 };
  director.step(input([{ ...carrier, ...fall, onFoot: false, ill: true }, helper]));
  let reactor = readRewards(director.snapshot(), places).reactor;
  assert.ok(reactor.kind === 'hot');
  assert.deepEqual(reactor.items.reagent, { kind: 'floor', at: fall });
  assert.deepEqual(director.use(player(3, fall)).events, [{ kind: 'reactor-item', target: 3, item: 'reagent' }]);
  director.forget(2);
  reactor = readRewards(director.snapshot(), places).reactor;
  assert.ok(reactor.kind === 'hot');
  assert.deepEqual(reactor.items.reagent, { kind: 'carried', by: 3 });
  assert.deepEqual(reactor.items.boron, { kind: 'floor', at: places.boron });
});

test('two carriers can supply the reactor while a single operator makes three server-timed presses at each station', () => {
  const director = round();
  const lab = player(1, places.reagent);
  const store = player(2, places.boron);
  advance(director, [lab, store], REACTOR_FIRST_TICKS);
  assert.deepEqual(director.use(lab).events, [{ kind: 'reactor-item', target: 1, item: 'reagent' }]);
  assert.deepEqual(director.use(store).events, [{ kind: 'reactor-item', target: 2, item: 'boron' }]);
  const atTank = { ...places.tank, x: places.tank.x + 110 };
  const labOp = player(1, atTank);
  const visitor = player(3, atTank);
  assert.deepEqual(director.use(labOp).events, [{ kind: 'reactor-game', target: 1, station: 'tank', phase: 'started' }]);
  assert.deepEqual(director.use(labOp).events, []);
  assert.deepEqual(director.use(visitor).events, []);
  for (const phase of ['hit', 'hit', 'sample']) {
    director.step(input([labOp, store, visitor]));
    assert.ok((director.snapshot().g?.[4] ?? 0) > 0);
    assert.deepEqual(director.use(labOp).events, [{ kind: 'reactor-game', target: 1, station: 'tank', phase }]);
    assert.deepEqual(director.use(labOp).events, []);
  }

  const atCore = { ...places.core, x: places.core.x + 110 };
  const sample = player(1, atCore);
  const boron = player(2, atCore);
  const operator = player(3, atCore);
  director.step(input([sample, store, operator]));
  assert.deepEqual(director.use(operator).events, []);
  director.step(input([sample, boron, operator]));
  assert.deepEqual(director.use(operator).events, [{ kind: 'reactor-game', target: 3, station: 'core', phase: 'started' }]);
  director.step(input([sample, { ...boron, z: 500 }, operator]));
  assert.equal(director.snapshot().g, undefined, 'a carrier leaving interrupts the game');
  director.step(input([sample, boron, operator]));
  director.use(operator);
  for (const phase of ['hit', 'hit', 'stable']) {
    director.step(input([sample, boron, operator]));
    assert.deepEqual(director.use(operator).events, [{ kind: 'reactor-game', target: 3, station: 'core', phase }]);
  }
  assert.equal(director.turretsCool(), true);
  assert.equal(director.immune(3), true);
  assert.equal(director.immune(1), false);
  advance(director, [sample, boron, operator], REACTOR_IMMUNE_TICKS);
  assert.equal(director.immune(3), false);
  advance(director, [sample, boron, operator], REACTOR_COOL_TICKS - REACTOR_IMMUNE_TICKS);
  assert.equal(director.turretsCool(), false);
});

test('a miss adds seven heat, and moving away or changing floor clears the needle job', () => {
  const director = round(() => 0);
  const carrier = player(1, places.reagent);
  advance(director, [carrier], REACTOR_FIRST_TICKS);
  director.use(carrier);
  const atTank = player(1, { ...places.tank, x: places.tank.x + 110 });
  director.use(atTank);
  director.step(input([atTank]));
  const before = director.snapshot().h?.[0] ?? 0;
  assert.deepEqual(director.use(atTank).events, [{ kind: 'reactor-game', target: 1, station: 'tank', phase: 'miss' }]);
  assert.equal(director.snapshot().h?.[0], before + 7);
  director.step(input([{ ...atTank, y: -200 }]));
  assert.equal(director.snapshot().g, undefined);
});

test('patients are dealt once for each round and never offer USE', () => {
  let random = 0.99;
  const director = round(() => random);
  const bedside = player(1, { ...places.beds[0].at, y: 0 });
  director.step(input([bedside]));
  assert.equal(director.snapshot().p, 255);
  assert.equal(director.interactionFor(bedside), null);
  random = 0;
  director.step(input([bedside]));
  assert.equal(director.snapshot().p, 255);
  director.reset(() => random);
  director.step(input([bedside]));
  assert.equal(director.snapshot().p, undefined);
});

test('each round draws a creature other than the round before, and the snapshot carries it to late arrivals', () => {
  const director = new RewardsDirector({ places });
  let seed = 7;
  const random = () => {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  };
  let previous = -1;
  const seen = new Set<number>();
  for (let round = 0; round < 300; round++) {
    director.reset(random);
    const specimen = readRewards(director.snapshot(), places).specimen;
    if (previous >= 0) assert.notEqual(specimen, previous);
    assert.equal(readRewards(director.snapshot(), places).specimen, specimen);
    seen.add(specimen);
    previous = specimen;
  }
  assert.equal(seen.size, SPECIMEN_NAMES.length);
});
