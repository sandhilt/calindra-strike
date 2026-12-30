import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import {
  CAN_FUEL, FUEL_FULL, FUEL_JOB_TICKS, FUEL_START, PART_KINDS, PICKUP_UNITS, beginFill, beginPour, drawNeededPart, takeCan,
  fuelReady, spendPart, startSupplies, stepSupplies, takePart,
  type Attempt, type Departure, type PartSpots, type PresentPerson, type SupplyEvent, type SupplyState,
} from '../src/base/helicopter-supplies.ts';
import type { Vec3 } from '../src/math.ts';

const spots: PartSpots = {
  pa: [{ x: 100, y: 0, z: 0 }, { x: 200, y: 0, z: 0 }],
  bateria: [{ x: 0, y: 0, z: 100 }],
  mangueira: [{ x: 0, y: 0, z: -100 }],
  vela: [{ x: -100, y: 0, z: 0 }],
};
const TANK: Vec3 = { x: 500, y: 0, z: 500 };
const PAD: Vec3 = { x: 0, y: 0, z: 0 };
const FIRST: () => number = () => 0;
const LAST: () => number = () => 0.999;

const person = (id: string, at: Vec3, extra: Partial<PresentPerson> = {}): PresentPerson =>
  ({ id, at, survivor: true, able: true, ...extra });

/** The state after an attempt that must have worked. */
function done(attempt: Attempt<string>): SupplyState {
  if (attempt.kind === 'refused') assert.fail(`refused: ${attempt.why}`);
  return attempt.state;
}

function run(
  state: SupplyState,
  ticks: number,
  people: readonly PresentPerson[],
  options: { padReady?: boolean; departed?: readonly Departure[] } = {},
): { state: SupplyState; events: SupplyEvent[] } {
  const events: SupplyEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    const step = stepSupplies(state, { people, departed: i === 0 ? (options.departed ?? []) : [], padReady: options.padReady ?? true });
    state = step.state;
    events.push(...step.events);
  }
  return { state, events };
}

test('a round starts with one of each part on a spot of its kind, and fuel at its starting level', () => {
  const state = startSupplies(spots, FIRST);
  for (const kind of PART_KINDS) assert.deepEqual(state.parts[kind], { kind: 'floor', at: spots[kind][0] });
  assert.equal(state.percent, FUEL_START);
  assert.deepEqual(state.cans, []);
});

test('the part the helicopter needs is a weighted draw, the rotor blade most often', () => {
  assert.equal(drawNeededPart(() => 0), 'pa');
  assert.equal(drawNeededPart(() => 0.39), 'pa');
  assert.equal(drawNeededPart(() => 0.41), 'bateria');
  assert.equal(drawNeededPart(() => 0.61), 'mangueira');
  assert.equal(drawNeededPart(() => 0.99), 'vela');
});

test('a survivor in reach takes a part; zombies, distance and a part already carried refuse', () => {
  const state = startSupplies(spots, FIRST);
  const at = { x: 100 - PICKUP_UNITS + 1, y: 0, z: 0 };
  assert.deepEqual(takePart(state, 'pa', person('zombie', at, { survivor: false })), { kind: 'refused', why: 'not-survivor' });
  assert.deepEqual(takePart(state, 'pa', person('far', PAD)), { kind: 'refused', why: 'far' });
  const taken = done(takePart(state, 'pa', person('a', at)));
  assert.deepEqual(taken.parts.pa, { kind: 'carried', by: 'a' });
  assert.deepEqual(takePart(taken, 'pa', person('b', at)), { kind: 'refused', why: 'held' });
});

test('the helicopter spends a part only from the one carrying it, and dealt again to a spot of its kind', () => {
  const carried = done(takePart(startSupplies(spots, FIRST), 'pa', person('a', { x: 100, y: 0, z: 0 })));
  assert.deepEqual(spendPart(carried, 'pa', 'b', spots, FIRST), { kind: 'refused', why: 'not-carried' });
  const spent = done(spendPart(carried, 'pa', 'a', spots, LAST));
  assert.deepEqual(spent.parts.pa, { kind: 'floor', at: spots.pa[1] });
});

test('a survivor at a tank fills a can in four seconds, and cannot fill a second while carrying one', () => {
  const filler = person('a', TANK);
  const started = done(beginFill(startSupplies(spots, FIRST), TANK, filler));
  const almost = run(started, FUEL_JOB_TICKS - 1, [filler]);
  assert.equal(almost.state.cans.length, 0);
  const filled = run(almost.state, 1, [filler]);
  assert.deepEqual(filled.events, [{ kind: 'filled', by: 'a' }]);
  assert.deepEqual(filled.state.cans.map((can) => can.holder), [{ kind: 'carried', by: 'a' }]);
  assert.deepEqual(beginFill(filled.state, TANK, filler), { kind: 'refused', why: 'carrying' });
});

test('a fill stops when its player walks out of reach of the tank, and the can is not made', () => {
  const filler = person('a', TANK);
  const started = done(beginFill(startSupplies(spots, FIRST), TANK, filler));
  const walked = run(started, 10, [person('a', { x: TANK.x + 300, y: 0, z: TANK.z })]);
  assert.deepEqual(walked.events, [{ kind: 'cancelled', by: 'a', job: 'fill', why: 'moved' }]);
  assert.equal(walked.state.cans.length, 0);
  assert.equal(walked.state.jobs.length, 0);
});

test('a pour needs a can and a ready helicopter, then adds fuel and uses the can up', () => {
  const pourer = person('a', PAD);
  const withCan = done(beginFill(startSupplies(spots, FIRST), TANK, person('a', TANK)));
  const carrying = run(withCan, FUEL_JOB_TICKS, [person('a', TANK)]).state;
  assert.deepEqual(beginPour(carrying, PAD, pourer, false), { kind: 'refused', why: 'not-ready' });
  const pouring = done(beginPour(carrying, PAD, pourer, true));
  const poured = run(pouring, FUEL_JOB_TICKS, [pourer]);
  assert.deepEqual(poured.events, [{ kind: 'poured', by: 'a', percent: FUEL_START + CAN_FUEL }]);
  assert.equal(poured.state.percent, FUEL_START + CAN_FUEL);
  assert.equal(poured.state.cans.length, 0);
  assert.ok(fuelReady(poured.state));
});

test('a pour cannot take fuel over the full bar', () => {
  const pourer = person('a', PAD);
  const base = { ...startSupplies(spots, FIRST), percent: FUEL_FULL - 5 };
  const carrying = { ...base, cans: [{ id: 0, holder: { kind: 'carried' as const, by: 'a' } }], nextCanId: 1 };
  const poured = run(done(beginPour(carrying, PAD, pourer, true)), FUEL_JOB_TICKS, [pourer]);
  assert.equal(poured.state.percent, FUEL_FULL);
});

test('a pour waits off when the helicopter stops being ready, and keeps the can', () => {
  const pourer = person('a', PAD);
  const carrying = { ...startSupplies(spots, FIRST), cans: [{ id: 0, holder: { kind: 'carried' as const, by: 'a' } }], nextCanId: 1 };
  const pouring = done(beginPour(carrying, PAD, pourer, true));
  const stopped = run(pouring, 3, [pourer], { padReady: false });
  assert.deepEqual(stopped.events, [{ kind: 'cancelled', by: 'a', job: 'pour', why: 'not-ready' }]);
  assert.equal(stopped.state.cans.length, 1);
  assert.equal(stopped.state.percent, FUEL_START);
});

test('fuel never drains, however long the helicopter waits', () => {
  const idle = run(startSupplies(spots, FIRST), 60 * TICK_RATE * 10, []);
  assert.equal(idle.state.percent, FUEL_START);
  assert.deepEqual(idle.events, []);
});

test('a player who dies or leaves drops the parts and cans they carry where they were', () => {
  const dead: Vec3 = { x: 50, y: 0, z: 50 };
  const withPart = done(takePart(startSupplies(spots, FIRST), 'pa', person('a', { x: 100, y: 0, z: 0 })));
  const withCan = { ...withPart, cans: [{ id: 0, holder: { kind: 'carried' as const, by: 'a' } }], nextCanId: 1 };
  const gone = run(withCan, 1, [], { departed: [{ id: 'a', at: dead }] });
  assert.deepEqual(gone.state.parts.pa, { kind: 'floor', at: dead });
  assert.deepEqual(gone.state.cans.map((can) => can.holder), [{ kind: 'floor', at: dead }]);
  assert.deepEqual(gone.events.map((e) => e.kind).sort(), ['can-dropped', 'part-dropped']);
});

test('a player who leaves in the middle of a fill ends the job at once', () => {
  const started = done(beginFill(startSupplies(spots, FIRST), TANK, person('a', TANK)));
  const left = run(started, 5, [], { departed: [{ id: 'a', at: TANK }] });
  assert.deepEqual(left.events, [{ kind: 'cancelled', by: 'a', job: 'fill', why: 'stopped' }]);
  assert.deepEqual(left.state.jobs, []);
  assert.equal(left.state.cans.length, 0);
});

test('a survivor picks up a can dropped on the floor, one at a time', () => {
  const dropped: SupplyState = { ...startSupplies(spots, FIRST), cans: [{ id: 0, holder: { kind: 'floor', at: PAD } }], nextCanId: 1 };
  assert.deepEqual(takeCan(dropped, person('a', { x: 500, y: 0, z: 500 })), { kind: 'refused', why: 'far' });
  const taken = done(takeCan(dropped, person('a', { x: 30, y: 0, z: 0 })));
  assert.deepEqual(taken.cans.map((can) => can.holder), [{ kind: 'carried', by: 'a' }]);
  assert.deepEqual(takeCan(taken, person('a', PAD)), { kind: 'refused', why: 'carrying' });
  assert.deepEqual(takeCan(dropped, person('z', PAD, { survivor: false })), { kind: 'refused', why: 'not-survivor' });
});

test('picking up a dropped can during a fill leaves the survivor with one can', () => {
  const filler = person('a', TANK);
  const dropped: SupplyState = { ...startSupplies(spots, FIRST), cans: [{ id: 0, holder: { kind: 'floor', at: TANK } }], nextCanId: 1 };
  const filling = done(beginFill(dropped, TANK, filler));
  const almost = run(filling, FUEL_JOB_TICKS - 1, [filler]).state;
  const took = done(takeCan(almost, filler));
  const finished = run(took, 1, [filler]);
  assert.deepEqual(finished.state.cans, took.cans);
  assert.deepEqual(finished.state.jobs, []);
  assert.partialDeepStrictEqual(finished.events, [{ kind: 'cancelled', by: filler.id, job: 'fill' }]);
});

test('simultaneous pours cancel the second pour and keep its can once the tank is full', () => {
  const first = person('a', PAD);
  const second = person('b', PAD);
  const carrying: SupplyState = {
    ...startSupplies(spots, FIRST),
    cans: [first, second].map((p, id) => ({ id, holder: { kind: 'carried', by: p.id } })),
    nextCanId: 2,
  };
  const pouring = done(beginPour(done(beginPour(carrying, PAD, first, true)), PAD, second, true));
  const finished = run(pouring, FUEL_JOB_TICKS, [first, second]);
  assert.equal(finished.state.percent, FUEL_FULL);
  assert.deepEqual(finished.state.cans, [carrying.cans[1]]);
  assert.deepEqual(finished.state.jobs, []);
  assert.partialDeepStrictEqual(finished.events, [
    { kind: 'poured', by: first.id, percent: FUEL_FULL },
    { kind: 'cancelled', by: second.id, job: 'pour' },
  ]);
});

test('an unable survivor cannot pick up parts or cans, fill a can, or start pouring', () => {
  const down = person('a', PAD, { able: false });
  const dropped: SupplyState = {
    ...startSupplies(spots, FIRST),
    cans: [{ id: 0, holder: { kind: 'floor', at: PAD } }],
    nextCanId: 1,
  };
  const carrying = done(takeCan(dropped, person(down.id, PAD)));
  const attempts = [
    takePart(dropped, 'pa', { ...down, at: spots.pa[0] }),
    takeCan(dropped, down),
    beginFill(dropped, TANK, { ...down, at: TANK }),
    beginPour(carrying, PAD, down, true),
  ];
  assert.deepEqual(attempts.map((attempt) => attempt.kind), ['refused', 'refused', 'refused', 'refused']);
});

test('fuel jobs reserve space so a round cannot accumulate more than 16 cans', () => {
  let state = startSupplies(spots, FIRST);
  const fillers = Array.from({ length: 16 }, (_, i) => person(String(i), TANK));
  for (const filler of fillers) state = done(beginFill(state, TANK, filler));
  const extra = person('extra', TANK);
  assert.deepEqual(beginFill(state, TANK, extra), { kind: 'refused', why: 'stock-full' });
  state = run(state, FUEL_JOB_TICKS, fillers).state;
  const departed = fillers.map(({ id, at }) => ({ id, at }));
  state = run(state, 1, [], { departed }).state;
  assert.equal(state.cans.length, 16);
  assert.deepEqual(beginFill(state, TANK, extra), { kind: 'refused', why: 'stock-full' });
  state = done(takeCan(state, extra));
  const atPad = person(extra.id, PAD);
  state = done(beginPour(state, PAD, atPad, true));
  state = run(state, FUEL_JOB_TICKS, [atPad]).state;
  assert.equal(beginFill(state, TANK, extra).kind, 'done');
});
