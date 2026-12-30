import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  barrierRows, dealCards, getMaps, insideRoom, interactionsOf, restingBarrier, roomsOf, useChoice,
  type BaseTable, type BaseUser, type BaseWorld, type CardId, type MapDef,
} from '../src/index.ts';

const map = getMaps().find((m) => m.id === 'base') as MapDef;
const barriers = map.barriers ?? [];
const access = map.access ?? { cardSpots: [], liftCards: [], powerPanels: [] };
const table: BaseTable = { barriers, access, rooms: roomsOf(barriers, map.interiors) };

const index = (kind: string, name: string, x: number): number => {
  const i = barriers.findIndex((b) => b.kind === kind && b.name === name && Math.abs(b.x - x) < 1);
  assert.ok(i >= 0, `${kind} ${name} at ${x}`);
  return i;
};

function world(open: Partial<BaseWorld> = {}): BaseWorld {
  return { barriers: barriers.map(restingBarrier), cards: dealCards(access, () => 0.5, () => true), powered: true, tick: 0, ...open };
}
const person = (x: number, y: number, z: number, held: CardId[] = []): BaseUser => ({ x, y, z, zombie: false, held: new Set(held) });
const zombie = (x: number, y: number, z: number): BaseUser => ({ x, y, z, zombie: true, held: new Set() });

test('the table has the places a person can work: panel and card doors, gates, grilles, the power panels and lying cards', () => {
  const places = interactionsOf(table, world());
  const kinds = places.map((p) => p.ref.kind);
  assert.ok(kinds.includes('barrier') && kinds.includes('panel') && kinds.includes('card'));
  for (const place of places) {
    if (place.ref.kind !== 'barrier') continue;
    const kind = barriers[place.ref.index].kind;
    assert.ok(kind === 'panel' || kind === 'card' || kind === 'grille' || kind === 'gate', `${kind} doors are not worked by USE`);
  }
});

test('a person at a panel door shuts it or opens it on a press, while the power is on', () => {
  const panel = index('panel', 'do bunker', -168);
  const def = barriers[panel];
  const choice = useChoice(table, world(), person(def.x + 30, 0, def.z));
  assert.ok(choice, 'the door is in reach');
  assert.deepEqual(choice?.ref, { kind: 'barrier', index: panel });
  assert.equal(choice?.answer.kind, 'latch');
  assert.equal(choice?.answer.kind === 'latch' && choice.answer.use.kind, 'moved');
});

test('a door with no power refuses, and the power panel answers only during a blackout', () => {
  const panel = index('panel', 'do bunker', -168);
  const def = barriers[panel];
  const dark = useChoice(table, world({ powered: false }), person(def.x + 30, 0, def.z));
  assert.deepEqual(dark?.answer, { kind: 'latch', index: panel, use: { kind: 'refused', why: 'power' } });

  const [east] = access.powerPanels;
  assert.equal(useChoice(table, world(), person(east.x, 0, east.z)), null, 'the panel does nothing with the power on');
  const out = useChoice(table, world({ powered: false }), person(east.x, 0, east.z));
  assert.equal(out?.answer.kind, 'restore');
});

test('a card door opens for its card, or the master card, and refuses from outside without one', () => {
  const door = index('card', 'da enfermaria', 408.8);
  const def = barriers[door];
  const room = table.rooms[door];
  assert.ok(room, 'the infirmary is a room the door closes');
  const outside = { x: def.x + (room.x < def.x ? 60 : -60), y: 0, z: def.z };
  assert.equal(insideRoom(def, room, outside), false);

  const refused = useChoice(table, world(), person(outside.x, 0, outside.z));
  assert.deepEqual(refused?.answer, { kind: 'latch', index: door, use: { kind: 'refused', why: 'card' } });
  const red = useChoice(table, world(), person(outside.x, 0, outside.z, ['red']));
  assert.equal(red?.answer.kind === 'latch' && red.answer.use.kind, 'moved');
  const master = useChoice(table, world(), person(outside.x, 0, outside.z, ['master']));
  assert.equal(master?.answer.kind === 'latch' && master.answer.use.kind, 'moved');
  const inside = { x: def.x + (room.x < def.x ? -60 : 60), y: 0, z: def.z };
  const within = useChoice(table, world(), person(inside.x, 0, inside.z));
  assert.equal(within?.answer.kind === 'latch' && within.answer.use.kind, 'moved', 'leaving a room never needs a card');
});

test('a zombie pries a grille but gets nothing from a panel or a card door', () => {
  const grille = index('grille', 'do Ring 2', 121);
  const def = barriers[grille];
  const pry = useChoice(table, world(), zombie(def.x + 5, def.y, def.z));
  assert.deepEqual(pry?.answer, { kind: 'pry', index: grille });
  const panel = index('panel', 'do bunker', -168);
  const door = barriers[panel];
  assert.equal(useChoice(table, world(), zombie(door.x + 30, 0, door.z)), null);
  const card = index('card', 'da enfermaria', 408.8);
  assert.equal(useChoice(table, world(), zombie(barriers[card].x + 30, 0, barriers[card].z)), null);
});

test('a lying card is taken on a press, and nothing is taken by a zombie', () => {
  const cards = dealCards(access, () => 0.5, () => true);
  const red = cards.find((c) => c.card === 'red');
  assert.ok(red?.at);
  const at = { x: red.at.x + 10, y: red.at.y, z: red.at.z };
  const state = { ...world(), cards };
  assert.deepEqual(useChoice(table, state, person(at.x, at.y, at.z))?.answer, { kind: 'take', card: 'red' });
  assert.equal(useChoice(table, state, zombie(at.x, at.y, at.z)), null);
});

test('a rival USE action nearer than the place wins the press', () => {
  const grille = index('grille', 'do Ring 2', 121);
  const def = barriers[grille];
  const user = zombie(def.x + 20, def.y, def.z);
  assert.ok(useChoice(table, world(), user));
  assert.equal(useChoice(table, world(), user, 5), null);
});

test('the rows of barriers at rest are none, so a fresh base sends nothing for them', () => {
  assert.deepEqual(barrierRows(barriers, barriers.map(restingBarrier), 0), []);
});
