import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUTO_HOLD_TICKS, BARRIER_HEALTH_SECONDS, BLACKOUT_TICKS, CARD_IDS, TICK_RATE, barriersFromRows, getMaps, liftCab, roomsOf,
  type BarrierDef, type BaseEvent, type MapDef, type Vec3,
} from '@calindra-strike/shared';
import { BaseDirector, type BasePlayer } from '../src/base-director.ts';

const map = getMaps().find((m) => m.id === 'base') as MapDef;
const barriers = map.barriers ?? [];
const rooms = roomsOf(barriers, map.interiors);
const lift = map.lifts[0];
const cx = (lift.minX + lift.maxX) / 2;
const cz = (lift.minZ + lift.maxZ) / 2;
const msAt = (tick: number): number => (tick * 1000) / TICK_RATE;
const noCards = (): number => 0.5;

const indexOf = (kind: string, name: string, x: number): number => {
  const i = barriers.findIndex((b) => b.kind === kind && b.name === name && Math.abs(b.x - x) < 1);
  assert.ok(i >= 0, `${kind} ${name} at ${x}`);
  return i;
};
const person = (id: number, at: Vec3, zombie = false): BasePlayer => ({ id, x: at.x, y: at.y, z: at.z, zombie });

/** A fresh round on the base, with its own clock: `advance` steps the systems a number of ticks. */
function harness() {
  const director = new BaseDirector({ map, free: () => true });
  director.reset(noCards);
  let tick = 0;
  const advance = (ticks: number, input: { bodies?: Vec3[]; people?: Vec3[]; clawing?: Vec3[] } = {}): BaseEvent[] => {
    const events: BaseEvent[] = [];
    for (let i = 0; i < ticks; i++) {
      tick++;
      events.push(...director.step({ tick, bodies: input.bodies ?? [], people: input.people ?? [], clawing: input.clawing ?? [] }));
    }
    return events;
  };
  return { director, advance, now: () => tick };
}

/** The lying card of a kind as the snapshot sends it: [index, x, y, z, seen]. */
const lying = (director: BaseDirector, card: string) => {
  const row = director.snapshot(msAt).c.find(([i]) => CARD_IDS[i] === card);
  assert.ok(row, `${card} lies on the floor`);
  return row;
};

/** Walks a person to a lying card and presses USE, so they carry it. */
function takeCard(director: BaseDirector, card: string, id: number): void {
  const [, x, y, z] = lying(director, card);
  assert.deepEqual(director.use(person(id, { x, y, z })), []);
  assert.ok(director.heldIndices(id).includes(CARD_IDS.indexOf(card as never)), `${id} carries ${card}`);
}

test('a round deals one card of each kind on the floor, and the barriers start at rest', () => {
  const { director } = harness();
  const snap = director.snapshot(msAt);
  assert.equal(snap.c.length, CARD_IDS.length, 'four cards lie on the floor');
  assert.deepEqual(snap.b, [], 'every barrier rests at its start');
  assert.deepEqual(snap.l, [], 'the cabs wait at the top');
  assert.equal(snap.p, 0, 'the power is on');
});

test('a person at a panel door opens it on a press, and standing in the doorway does not shut it', () => {
  const { director } = harness();
  const door = indexOf('panel', 'do bunker', -168);
  const def = barriers[door];
  assert.deepEqual(director.use(person(1, { x: def.x + 30, y: 0, z: def.z })), []);
  assert.equal(director.barrierStates[door].open, true);
  assert.deepEqual(director.use(person(1, { x: def.x + 5, y: 0, z: def.z })), [{ k: 'refused', id: 1, why: 'doorway' }]);
  assert.equal(director.barrierStates[door].open, true);
});

test('a card door refuses without its card and names where the card was seen; the card in hand opens it', () => {
  const { director } = harness();
  const door = indexOf('card', 'da enfermaria', 408.8);
  const def = barriers[door];
  const room = rooms[door];
  assert.ok(room, 'the infirmary is the room the door closes');
  const outsider = person(7, { x: def.x + (room.x < def.x ? 60 : -60), y: 0, z: def.z });

  const [denied] = director.use(outsider);
  assert.equal(denied?.k, 'denied');
  assert.deepEqual(denied, { k: 'denied', id: 7, card: 'red', seen: lying(director, 'red')[4], door });
  assert.equal(director.barrierStates[door].open, false);

  takeCard(director, 'red', 7);
  assert.deepEqual(director.use(outsider), []);
  assert.equal(director.barrierStates[door].open, true, 'the card in hand opens the door');
});

test('a blackout locks the powered doors, and a power panel ends it early', () => {
  const { director } = harness();
  assert.deepEqual(director.startBlackout(), [{ k: 'power', on: 0 }]);
  const door = indexOf('panel', 'do bunker', -168);
  const def = barriers[door];
  assert.deepEqual(director.use(person(1, { x: def.x + 30, y: 0, z: def.z })), [{ k: 'refused', id: 1, why: 'power' }]);
  assert.ok(director.snapshot(msAt).p > 0, 'the snapshot counts the blackout down');

  const [east] = director.access.powerPanels;
  assert.deepEqual(director.use(person(2, east)), [{ k: 'power', on: 1 }]);
  assert.equal(director.snapshot(msAt).p, 0);
});

test('a blackout that nobody ends is ended by the clock after 45 seconds', () => {
  const { director, advance } = harness();
  director.startBlackout();
  assert.deepEqual(advance(BLACKOUT_TICKS), [{ k: 'power', on: 1 }]);
  assert.equal(director.snapshot(msAt).p, 0);
});

test('an automatic door opens for a body near it, shuts once nobody is sensed, and fails open without power', () => {
  const { director, advance } = harness();
  const door = indexOf('auto', 'do alojamento', -1153.6);
  const def = barriers[door];
  advance(1, { bodies: [{ x: def.x, y: def.y, z: def.z + 40 }] });
  assert.equal(director.barrierStates[door].open, true);
  advance(AUTO_HOLD_TICKS + 2);
  assert.equal(director.barrierStates[door].open, false);
  director.startBlackout();
  advance(1);
  assert.equal(director.barrierStates[door].open, true, 'a blackout fails it open');
});

test('zombies claw a shut door for 25 seconds, then it gives way and reports it once', () => {
  const { director, advance } = harness();
  const door = indexOf('panel', 'do bunker', -168);
  const def = barriers[door];
  const claw = { x: def.x + 10, y: 0, z: def.z };
  const events = advance(BARRIER_HEALTH_SECONDS * TICK_RATE + 5, { clawing: [claw] });
  assert.deepEqual(events, [{ k: 'door', index: door }]);
  assert.equal(director.barrierStates[door].open, true);
});

test('a zombie prying a grille with USE takes two units of health each press, so thirteen presses open it', () => {
  const { director } = harness();
  const grille = indexOf('grille', 'do Ring 2', 121);
  const def = barriers[grille];
  const zombie = person(9, { x: def.x + 5, y: def.y, z: def.z }, true);
  for (let i = 0; i < 12; i++) assert.deepEqual(director.use(zombie), []);
  assert.equal(director.barrierStates[grille].open, false);
  assert.deepEqual(director.use(zombie), [{ k: 'door', index: grille }]);
  assert.equal(director.barrierStates[grille].open, true);
});

test('a zombie gets nothing from a panel door, and is refused by the lift', () => {
  const { director } = harness();
  const door = indexOf('panel', 'do bunker', -168);
  const def = barriers[door];
  assert.deepEqual(director.use(person(9, { x: def.x + 30, y: 0, z: def.z }, true)), []);
  assert.equal(director.barrierStates[door].open, false);
  assert.deepEqual(director.order(person(9, { x: cx, y: 0, z: cz }, true), 'call'), [{ k: 'refused', id: 9, why: 'zombie' }]);
});

test('a called lift goes where it is sent: riding down into S3 needs the yellow card, and a call from outside needs none', () => {
  const { director, advance, now } = harness();
  const cab = () => liftCab(lift, now(), director.liftTrips[0]);
  const inCab = () => ({ x: cx, y: cab().y, z: cz });
  // Arrived: past the departure delay and standing at its stop.
  const settle = () => {
    const arrived = () => now() >= director.liftTrips[0].departs && cab().moving === 0 && cab().y === director.liftTrips[0].to;
    for (let i = 0; i < 400 && !arrived(); i++) advance(1);
    assert.ok(arrived(), 'the cab came to its stop');
  };

  assert.deepEqual(director.order(person(1, inCab()), 'down'), [], 'one stop down from the top needs no card');
  settle();
  assert.deepEqual(director.order(person(1, inCab()), 'down'), [], 'S2 is free too');
  settle();
  assert.equal(director.liftTrips[0].to, -420);

  const yellowSeen = lying(director, 'yellow')[4];
  assert.deepEqual(director.order(person(1, inCab()), 'down'), [{ k: 'denied', id: 1, card: 'yellow', seen: yellowSeen, lift: 0 }]);
  assert.equal(director.liftTrips[0].to, -420, 'the cab stays where it is');

  takeCard(director, 'yellow', 1);
  assert.deepEqual(director.order(person(1, inCab()), 'down'), []);
  settle();
  assert.equal(director.liftTrips[0].to, -640, 'with the card the cab goes down into S3');
  settle();

  const outside = { x: lift.minX - 60, y: -860, z: cz };
  assert.deepEqual(director.order(person(2, outside), 'call'), [], 'a call from outside needs no card for S4');
  assert.equal(director.liftTrips[0].to, -860);
  assert.deepEqual(director.order(person(3, { x: cx + 800, y: 0, z: cz }), 'call'), [{ k: 'refused', id: 3, why: 'range' }]);
  assert.deepEqual(director.order(person(4, { x: outside.x, y: 0, z: cz }), 'call'), [{ k: 'refused', id: 4, why: 'busy' }], 'the cab is on its way');
});

test('no power, no lift orders; a cab already at its stop refuses a call to it', () => {
  const { director, now } = harness();
  director.startBlackout();
  assert.deepEqual(director.order(person(1, { x: cx, y: 0, z: cz }), 'down'), [{ k: 'refused', id: 1, why: 'power' }]);
  director.use(person(2, director.access.powerPanels[0]));
  const at = liftCab(lift, now(), director.liftTrips[0]);
  assert.deepEqual(director.order(person(1, { x: cx, y: at.y, z: cz }), 'call'), [{ k: 'refused', id: 1, why: 'nowhere' }]);
});

test('a player who dies or leaves drops their cards where they stood', () => {
  const { director } = harness();
  takeCard(director, 'red', 5);
  director.dropCards(5, { x: 10, y: 0, z: 20 });
  assert.deepEqual(director.heldIndices(5), []);
  const [, x, y, z] = lying(director, 'red');
  assert.deepEqual([x, y, z], [10, 0, 20]);
});

test('a bot asks the same table what USE would do, and a rival nearer than the place wins', () => {
  const { director } = harness();
  const door = indexOf('panel', 'do bunker', -168);
  const def = barriers[door];
  const bot = person(3, { x: def.x + 30, y: 0, z: def.z });
  assert.equal(director.interactionFor(bot)?.ref.kind, 'barrier');
  assert.deepEqual(director.use(bot, 1), [], 'the rival is nearer: nothing happens');
  assert.equal(director.barrierStates[door].open, false);
});

test('the snapshot survives JSON and says which doors are open', () => {
  const { director } = harness();
  const door = indexOf('panel', 'do bunker', -168);
  const def = barriers[door];
  director.use(person(1, { x: def.x + 30, y: 0, z: def.z }));
  const wire = JSON.parse(JSON.stringify(director.snapshot(msAt)));
  assert.deepEqual(wire, director.snapshot(msAt));
  assert.equal(barriersFromRows(barriers, wire.b)[door].open, true);
});

test('a new round puts everything whole again: doors shut, cards dealt again, the cabs at the top', () => {
  const { director } = harness();
  const door = indexOf('panel', 'do bunker', -168);
  const def = barriers[door];
  director.use(person(1, { x: def.x + 30, y: 0, z: def.z }));
  director.startBlackout();
  director.reset(noCards);
  assert.equal(director.barrierStates[door].open, false);
  assert.equal(director.snapshot(msAt).p, 0);
});
