import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRIP_FALLING_MAX, DRIP_PUDDLES_MAX, TICK_RATE, type HazardEvent, type HazardRows } from '@calindra-strike/shared';
import { BASE_HAZARDS } from '../../shared/src/maps/base/hazards.ts';
import { HazardDirector, type HazardBody, type HazardInput } from '../src/hazard-director.ts';

const constant = (value: number): (() => number) => () => value;
const NO_ROOF = (): boolean => false;
const NO_WALL = (): boolean => true;
const NO_SOLID = (): boolean => false;

const person = (id: number, x: number, y: number, z: number): HazardBody => ({
  id, x, y, z, zombie: false, awake: true, onFoot: true, crouched: false, sheltered: false, healthy: true,
});

const input = (bodies: readonly HazardBody[]): HazardInput => ({
  active: true, powered: true, storm: false, bodies, roofed: NO_ROOF, solidAbove: NO_SOLID, clear: NO_WALL,
});

const UNDERGROUND = -420;

test('a drip hits a person under a drop, and the hit adds dose', () => {
  // With a constant random source, a drop lands 195 units west of its person, so the second person stands where the first
  // one's drop lands and the second one's own drop falls 390 units west.
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const first = person(1, 0, UNDERGROUND, 0);
  const second = person(2, -195, UNDERGROUND, 0);
  const events: HazardEvent[] = [];
  for (let tick = 0; tick < 6 * TICK_RATE && events.every((e) => e.kind !== 'drip' || e.phase !== 'hit'); tick++) {
    const step = director.step(input([first, second]));
    events.push(...step.events);
  }
  const hit = events.find((e) => e.kind === 'drip' && e.phase === 'hit');
  assert.ok(hit, 'a drop hit somebody');
  assert.deepEqual(hit, { kind: 'drip', phase: 'hit', target: 2 });
  const rows: HazardRows = director.snapshot();
  const dose = rows.b?.find(([id]) => id === 2)?.[1] ?? 0;
  assert.ok(dose >= 7 - 3 / TICK_RATE, `dose ${dose} after a drip: 7, less the tick of recovery`);
});

test('nobody above the drip depth gets drips, and the rows carry the drops on the floor', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const above = person(1, 0, 0, 0);
  for (let tick = 0; tick < 8 * TICK_RATE; tick++) director.step(input([above]));
  assert.equal(director.snapshot().r, undefined);
});

test('many people underground still get a few drops at a time, and a bounded number of puddles', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.3));
  const people = Array.from({ length: 12 }, (_, i) => person(i + 1, (i - 6) * 40, UNDERGROUND, 0));
  let most = 0;
  for (let tick = 0; tick < 12 * TICK_RATE; tick++) {
    director.step(input(people));
    const rows = director.snapshot();
    most = Math.max(most, rows.r?.length ?? 0);
  }
  assert.ok(most <= DRIP_FALLING_MAX + DRIP_PUDDLES_MAX, `at most ${most} drops at once`);
  assert.ok(most > 0);
});

test('a person in the mine on foot sets off the lamps, and the failure is on the wire', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const miner = person(3, 1300, -860, 90);
  const events: HazardEvent[] = [];
  for (let tick = 0; tick < 41 * TICK_RATE; tick++) events.push(...director.step(input([miner])).events);
  const failed = events.find((e) => e.kind === 'lamps');
  assert.ok(failed, 'the lamps failed');
  assert.deepEqual([failed.kind === 'lamps' && failed.x, failed.kind === 'lamps' && failed.z], [1300, 90]);
  const k = director.snapshot().k;
  assert.ok(k, 'the failure is on the wire');
  assert.deepEqual([k[1], k[2]], [1300, 90]);
});

test('a person on the surface never sets the lamps off', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const events: HazardEvent[] = [];
  for (let tick = 0; tick < 60 * TICK_RATE; tick++) events.push(...director.step(input([person(4, 0, 0, 0)])).events);
  assert.equal(events.some((e) => e.kind === 'lamps'), false);
  assert.equal(director.snapshot().k, undefined);
});

test('at rest the snapshot carries no drips and no lamp failure', () => {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(constant(0.5));
  const rows = director.snapshot();
  assert.deepEqual(rows, {});
});
