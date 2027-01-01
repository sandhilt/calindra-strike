import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CollisionWorld, getMaps, TICK_RATE, WEATHERS, type BaseHazards, type HazardEvent, type MapDef, type Vec3 } from '@calindra-strike/shared';
import { BASE_HAZARDS } from '../../shared/src/maps/base/hazards.ts';
import { HazardDirector, type HazardBody, type HazardHarm, type HazardInput, type HazardOrder } from '../src/hazard-director.ts';

const constant = (value: number): (() => number) => () => value;
const NO_ROOF = (): boolean => false;
const NO_WALL = (): boolean => true;

const person = (id: number, x: number, y: number, z: number): HazardBody => ({
  id, x, y, z, zombie: false, awake: true, onFoot: true, crouched: false, sheltered: false, healthy: true,
});
const zombie = (id: number, x: number, y: number, z: number): HazardBody => ({ ...person(id, x, y, z), zombie: true, healthy: false });

const NO_SOLID = (): boolean => false;

const input = (bodies: readonly HazardBody[], active = true): HazardInput => ({
  active, powered: true, storm: false, bodies, roofed: NO_ROOF, solidAbove: NO_SOLID, clear: NO_WALL,
});

/** Steps the director `ticks` times with the same bodies, and gathers what came out. */
function run(director: HazardDirector, bodies: readonly HazardBody[], ticks: number, active = true) {
  const events: HazardEvent[] = [];
  const harm: HazardHarm[] = [];
  const orders: HazardOrder[] = [];
  for (let i = 0; i < ticks; i++) {
    const step = director.step(input(bodies, active));
    events.push(...step.events);
    harm.push(...step.harm);
    orders.push(...step.orders);
  }
  return { events, harm, orders };
}

const RESTING_ROOM = 0;
const reator = BASE_HAZARDS.rooms[RESTING_ROOM];
const reatorCentre = { x: (reator.minX + reator.maxX) / 2, z: (reator.minZ + reator.maxZ) / 2 };

test('a 12-second crossing in full hail costs at most 16 HP, and crouching halves each hit', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0));
  const stand = person(1, -900, 0, -700);
  const crouch = { ...stand, id: 2, crouched: true };
  const undead = zombie(3, stand.x, stand.y, stand.z);
  const covered = person(4, -905, 0, -700);
  const weather: HazardInput = {
    ...input([stand, crouch, undead, covered]),
    weatherHail: WEATHERS.hail.hail ?? 0,
    roofed: (at) => at.x === covered.x,
  };
  const lost = new Map<number, number>();
  for (let tick = 0; tick < 12 * TICK_RATE; tick++) {
    for (const hit of director.step(weather).harm) {
      if (hit.cause === 'hail') lost.set(hit.target, (lost.get(hit.target) ?? 0) + hit.damage);
    }
  }
  assert.equal(lost.get(stand.id), 16);
  assert.equal(lost.get(crouch.id), 8);
  assert.equal(lost.get(undead.id), 180);
  assert.equal(lost.has(covered.id), false);
});

test('a quick step under the roof does not trigger an extra hail hit on the way back out', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0));
  const weather = { ...input([person(1, -900, 0, -700)]), weatherHail: WEATHERS.hail.hail ?? 0 };
  assert.equal(director.step(weather).harm[0]?.damage, 2);
  for (let tick = 1; tick < 1.5 * TICK_RATE - 1; tick++) {
    assert.deepEqual(director.step({ ...weather, roofed: () => true }).harm, []);
  }
  assert.deepEqual(director.step(weather).harm, []);
  assert.equal(director.step(weather).harm[0]?.damage, 2);
});

test('12 seconds of radioactive rain leaves a visible dose and 0 HP lost, with recovery under a roof', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0));
  const runner = person(1, -900, 0, -700);
  const weather = { ...input([runner]), weatherRadiation: WEATHERS.radioactiveRain.radiation ?? 0 };
  for (let tick = 0; tick < 12 * TICK_RATE; tick++) {
    const { harm, orders } = director.step(weather);
    assert.deepEqual(harm, []);
    assert.ok(orders.every((order) => order.kind !== 'contaminate'));
  }
  const readDose = () => director.snapshot().b?.find(([id]) => id === runner.id)?.[1] ?? 0;
  assert.ok(Math.abs(readDose() - 21.6) < 0.01);
  const covered = { ...weather, roofed: () => true };
  for (let tick = 0; tick < 8 * TICK_RATE; tick++) assert.deepEqual(director.step(covered).harm, []);
  assert.equal(readDose(), 0);
});

test('staying under full radioactive rain can cause illness and costs about 100 HP by 62 seconds', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0));
  const weather = { ...input([person(1, -900, 0, -700)]), weatherRadiation: WEATHERS.radioactiveRain.radiation ?? 0 };
  let becameIll = false;
  let lost = 0;
  for (let tick = 0; tick < 62 * TICK_RATE; tick++) {
    const { harm, orders } = director.step(weather);
    becameIll ||= orders.some((order) => order.kind === 'contaminate');
    for (const hit of harm) if (hit.cause === 'radiation') lost += hit.damage;
    if (tick < 55 * TICK_RATE) assert.equal(lost, 0);
  }
  assert.ok(becameIll);
  assert.ok(lost >= 100 && lost <= 105, `62 seconds cost ${lost} HP`);
});

test('before the first zombie rises nothing happens and nothing hurts', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const bodies = [person(1, reatorCentre.x, 0, reatorCentre.z), zombie(2, reatorCentre.x, 0, reatorCentre.z + 100)];
  const out = run(director, bodies, 5000, false);
  assert.deepStrictEqual(out.events, []);
  assert.deepStrictEqual(out.harm, []);
  assert.deepStrictEqual(out.orders, []);
  assert.deepStrictEqual(director.snapshot(), {});
});

test('the first automatic short circuit is warned at 75 s of play', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const bodies = [person(1, -1900, 0, 1500)];
  let warnedAt = -1;
  for (let tick = 1; tick <= 6000 && warnedAt < 0; tick++) {
    const step = director.step(input(bodies));
    if (step.events.some((e) => e.kind === 'seal' && e.phase === 'warned')) warnedAt = tick;
  }
  assert.equal(warnedAt, 75 * TICK_RATE);
});

test('a short circuit seals its room, burns the zombie and the person inside it, and opens again', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const bodies = [person(1, reatorCentre.x, 0, reatorCentre.z), zombie(2, reatorCentre.x, 0, reatorCentre.z + 100)];
  run(director, bodies, 1);
  const warned = director.shootBreaker(0);
  assert.deepStrictEqual(warned, [{ kind: 'seal', by: 'short', room: RESTING_ROOM, phase: 'warned' }]);
  const out = run(director, bodies, 30 * TICK_RATE);
  assert.ok(out.orders.some((o) => o.kind === 'seal-room' && o.room === RESTING_ROOM));
  assert.ok(out.orders.some((o) => o.kind === 'open-room' && o.room === RESTING_ROOM));
  const burnedZombie = out.harm.filter((h) => h.target === 2 && h.cause === 'fire').reduce((sum, h) => sum + h.damage, 0);
  const burnedPerson = out.harm.filter((h) => h.target === 1 && h.cause === 'fire').reduce((sum, h) => sum + h.damage, 0);
  assert.ok(burnedZombie > burnedPerson && burnedPerson > 0, `zombie ${burnedZombie} person ${burnedPerson}`);
});

test('the valve will not open within a second of another big start', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const valve = BASE_HAZARDS.valve.at;
  const bodies = [person(1, valve.x, valve.y, valve.z)];
  run(director, bodies, 1);
  director.shootBreaker(0);
  assert.deepStrictEqual(director.use({ id: 1, ...valve, zombie: false }), [{ kind: 'refused', why: 'busy' }]);
  run(director, bodies, TICK_RATE);
  assert.deepStrictEqual(director.use({ id: 1, ...valve, zombie: false }), [{ kind: 'flood', filling: true }]);
});

test('a person who stays under the rising flood drowns, and the drowning is a lethal blow', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const valve = BASE_HAZARDS.valve.at;
  const bodies = [person(1, valve.x, valve.y, valve.z)];
  run(director, bodies, 1);
  director.use({ id: 1, ...valve, zombie: false });
  const out = run(director, bodies, 3000);
  assert.ok(out.events.some((e) => e.kind === 'drown' && e.target === 1));
  assert.ok(out.harm.some((h) => h.target === 1 && h.cause === 'air' && h.damage === Number.POSITIVE_INFINITY));
  assert.ok('b' in director.snapshot(), 'a person still in the water keeps their air count');
  director.forget(1);
  assert.ok(!('b' in director.snapshot()), 'a dead or departed person leaves no state behind');
});

test('a mine that a person stands on blows them up', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const mine = BASE_HAZARDS.mines[0];
  const bodies = [person(1, mine.x, mine.y, mine.z)];
  const out = run(director, bodies, 40);
  assert.ok(out.events.some((e) => e.kind === 'mine' && e.phase === 'blast' && e.mine === 0));
  assert.deepStrictEqual(out.harm.find((h) => h.cause === 'explosion'), { target: 1, damage: 130, cause: 'explosion' });
});

test('a shot at a tank leaks into its room: the cloud freezes a zombie there and chills a person', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const tank = BASE_HAZARDS.nitrogenTanks[0];
  const bodies = [person(1, 800, -350, 0), zombie(2, 700, -350, 50)];
  run(director, bodies, 1);
  assert.deepStrictEqual(director.shootTank(0), [{ kind: 'nitrogen', phase: 'leaked', room: tank.room }]);
  const out = run(director, bodies, 15 * TICK_RATE);
  assert.ok(out.orders.some((o) => o.kind === 'freeze' && o.target === 2 && o.ticks > 0));
  assert.ok(out.harm.some((h) => h.target === 1 && h.cause === 'cold'));
  assert.ok(director.speedShare(1) < 1);
  assert.ok('b' in director.snapshot() && 'n' in director.snapshot());
});

test('a blackout starts by itself after 200 s on foot, and the timer waits while the power is out', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const bodies = [person(1, -1900, 0, 1500)];
  let blackoutAt = -1;
  for (let tick = 1; tick <= 12000 && blackoutAt < 0; tick++) {
    const step = director.step(input(bodies));
    if (step.orders.some((o) => o.kind === 'blackout')) blackoutAt = tick;
  }
  assert.equal(blackoutAt, 200 * TICK_RATE);
  for (let i = 0; i < 3 * TICK_RATE; i++) {
    const step = director.step({ ...input(bodies), powered: false });
    assert.ok(!step.orders.some((o) => o.kind === 'blackout'));
  }
});

test('reset puts every hazard back at rest', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  director.shootTank(0);
  run(director, [person(1, 800, -350, 0)], 2);
  director.reset(constant(0.5));
  assert.deepStrictEqual(director.snapshot(), {});
});

test('a mine of the Base Militar hurts nobody in the yard through the outer wall, but the same distance on the open sand does', () => {
  const base = getMaps().find((m) => m.id === 'base') as MapDef;
  const world = new CollisionWorld(base);
  const places = base.hazards as BaseHazards;
  const mine = places.mines.findIndex((at) => at.x === 1121.71 && at.z === 2027.88);
  assert.notEqual(mine, -1);
  const traced = (from: Vec3, to: Vec3): boolean => {
    const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z];
    const distance = Math.hypot(dx, dy, dz);
    return distance < 1 || world.trace(from.x, from.y, from.z, dx / distance, dy / distance, dz / distance, distance) === null;
  };
  const blastOn = (body: HazardBody, clear: HazardInput['clear']): number => {
    const director = new HazardDirector({ places });
    director.reset(constant(0.5));
    const round = { active: true, powered: true, storm: false, roofed: NO_ROOF, solidAbove: NO_SOLID, clear };
    director.step({ ...round, bodies: [] });
    director.shootMine(mine);
    const { harm } = director.step({ ...round, bodies: [body] });
    return harm.filter((h) => h.cause === 'explosion').reduce((sum, h) => sum + h.damage, 0);
  };
  const yard = person(1, 1121.71, 0, 1860);
  assert.ok(blastOn(yard, () => true) > 0, 'without the walls the yard takes the blast');
  assert.equal(blastOn(yard, traced), 0, 'the outer wall stops it');
  assert.ok(blastOn(person(2, 1121.71, 0, 2195.76), traced) > 0, 'the open sand at the same distance takes it');
});
