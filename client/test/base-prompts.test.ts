import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getMaps, restingBarrier, TICK_MS, type BaseAccess, type BaseSnapshot, type BaseTable, type BaseUser, type BaseWorld,
  type LiftTrip, type MapDef, type UseChoice,
} from '@calindra-strike/shared';
import { cabLine, callLine, canCallCab, inCabOf, usePrompt, zombiePanelLine, type CabKeys } from '../src/game/base/prompts.ts';
import { baseViewOf, liftTripsOf, lowestFloorOf } from '../src/game/base/sync.ts';
import { accessGranted, blackoutCountdown, CARD_META, cardPicked, deniedText, liftRefusalText, missingCardText, stopName } from '../src/game/base/texts.ts';
import { ambientLightShare, BLACKOUT_LIGHT_SHARE, isEmergencyLight, lightShare } from '../src/game/base/blackout.ts';

function baseMap(): MapDef {
  const map = getMaps().find((m) => m.id === 'base');
  if (!map?.barriers || !map.access) throw new Error('the base map is not registered with its barriers');
  return map;
}

function tableOf(map: MapDef): BaseTable {
  return { barriers: map.barriers ?? [], access: map.access ?? emptyAccess(), rooms: [] };
}

function emptyAccess(): BaseAccess {
  return { cardSpots: [], liftCards: [], powerPanels: [] };
}

function worldOf(map: MapDef, powered = true): BaseWorld {
  return { barriers: (map.barriers ?? []).map(restingBarrier), cards: [], powered, tick: 0 };
}

const KEYS: CabKeys = { up: 'Q', down: 'E', call: 'F' };
const SPOT = (): string => 'no reator';

test('the card lines name the card and where it was last seen', () => {
  assert.equal(missingCardText('armazém', 'blue', 'no reator'), 'Porta armazém: precisa do cartão azul (visto no reator)');
  assert.equal(missingCardText('armazém', 'blue', null), 'Porta armazém: precisa do cartão azul');
  assert.equal(deniedText('a porta armazém', 'red', 'no reator'), 'Acesso negado: a porta armazém pede o cartão vermelho. Ele foi visto no reator.');
  assert.equal(accessGranted('master'), 'Acesso liberado: cartão de comando');
  assert.equal(cardPicked('master'), 'Cartão de comando. Abre: todas as portas e o elevador até o S4');
});

test('the lift refusals name the reason in the words of the rules', () => {
  assert.equal(liftRefusalText('power', 'up'), 'Elevador sem energia');
  assert.equal(liftRefusalText('zombie', 'call'), 'Zumbi não usa elevador: vá pelos dutos');
  assert.equal(liftRefusalText('busy', 'call'), 'O elevador está vindo');
  assert.equal(liftRefusalText('nowhere', 'up'), 'Já é o térreo');
  assert.equal(liftRefusalText('nowhere', 'down'), 'Último andar');
  assert.equal(liftRefusalText('nowhere', 'call'), 'O elevador já está aqui');
});

test('the blackout countdown rounds up to whole seconds', () => {
  assert.equal(blackoutCountdown(6400), 'Sem energia: 7 s');
  assert.equal(blackoutCountdown(45000), 'Sem energia: 45 s');
});

test('the lowest floor of the base is the bottom lift stop, and the ground floor is the top', () => {
  const map = baseMap();
  assert.equal(lowestFloorOf(map), -860);
  assert.equal(stopName(map, 0), 'térreo');
});

test('a use press names the door, the grille or the card it asks for', () => {
  const map = baseMap();
  const table = tableOf(map);
  const panel = map.barriers?.findIndex((b) => b.kind === 'panel') ?? -1;
  const grille = map.barriers?.findIndex((b) => b.kind === 'grille') ?? -1;
  const panelDef = map.barriers?.[panel];
  const grilleDef = map.barriers?.[grille];
  if (!panelDef || !grilleDef) throw new Error('the base has no panel door or grille');
  const latch = (index: number, use: UseChoice['answer']): UseChoice => ({ ref: { kind: 'barrier', index }, answer: use, distance: 10 } as UseChoice);
  const input = { key: 'F', spot: SPOT };

  const open = { kind: 'moved', state: { open: true, since: 0, sealed: false } };
  assert.equal(usePrompt(latch(panel, { kind: 'latch', index: panel, use: open } as UseChoice['answer']), table, input), `F abre a porta ${panelDef.name}`);
  assert.equal(usePrompt({ ref: { kind: 'restore' }, answer: { kind: 'restore' }, distance: 1 } as unknown as UseChoice, table, input), 'F religa a energia');
  assert.equal(
    usePrompt({ ref: { kind: 'barrier', index: grille }, answer: { kind: 'pry', index: grille }, distance: 1 } as unknown as UseChoice, table, input),
    'F força a grade',
  );
  const refusedDoorway = { kind: 'latch', index: grille, use: { kind: 'refused', why: 'doorway' } } as UseChoice['answer'];
  assert.equal(usePrompt(latch(grille, refusedDoorway), table, input), 'Saia da frente da grade para fechar');
});

test('a door that asks for a card that is not in hand names it and where it was seen', () => {
  const map = baseMap();
  const index = map.barriers?.findIndex((b) => b.kind === 'card') ?? -1;
  const def = map.barriers?.[index];
  if (!def?.card) throw new Error('the base has no card door');
  const choice = {
    ref: { kind: 'barrier', index },
    answer: { kind: 'latch', index, use: { kind: 'refused', why: 'card' } },
    distance: 10,
  } as unknown as UseChoice;
  assert.equal(
    usePrompt(choice, tableOf(map), { key: 'F', spot: () => 'no arsenal' }),
    `Porta ${def.name}: precisa do cartão ${CARD_META[def.card].name} (visto no arsenal)`,
  );
});

test('a zombie at a power panel is told it cannot work it, and a person is not', () => {
  const map = baseMap();
  const panel = map.access?.powerPanels[0];
  if (!panel) throw new Error('the base has no power panel');
  const at: BaseUser = { x: panel.x, y: panel.y, z: panel.z, zombie: true, held: new Set() };
  assert.equal(zombiePanelLine(tableOf(map), worldOf(map), at), 'Zumbis não sabem usar painéis');
  assert.equal(zombiePanelLine(tableOf(map), worldOf(map), { ...at, zombie: false }), null);
  assert.equal(zombiePanelLine(tableOf(map), worldOf(map), { ...at, x: panel.x + 900 }), null);
});

test('the call line says what the button does, or why the cab will not come now', () => {
  assert.equal(callLine({ powered: false, cabBusy: false, atFloor: false, keys: KEYS }), 'Elevador sem energia');
  assert.equal(callLine({ powered: true, cabBusy: false, atFloor: true, keys: KEYS }), 'Entre no elevador');
  assert.equal(callLine({ powered: true, cabBusy: true, atFloor: false, keys: KEYS }), 'O elevador está vindo');
  assert.equal(callLine({ powered: true, cabBusy: false, atFloor: false, keys: KEYS }), 'F chama o elevador');
  assert.equal(canCallCab({ powered: true, cabBusy: false, atFloor: false }), true);
  for (const idle of [{ powered: false, cabBusy: false, atFloor: false }, { powered: true, cabBusy: true, atFloor: false }, { powered: true, cabBusy: false, atFloor: true }]) {
    assert.equal(canCallCab(idle), false, 'the key keeps its other job when a call would do nothing');
  }
});

test('the cab line names the floor, both buttons and the card a lower stop still needs', () => {
  const map = baseMap();
  const lift = map.lifts.find((l) => l.called);
  if (!lift) throw new Error('the base has no called lift');
  const index = map.lifts.indexOf(lift);
  const floors = (y: number): string => stopName(map, y);
  const top = lift.stops[lift.stops.length - 1];
  const at: LiftTrip = { from: top, to: top, departs: 0 };
  const input = {
    lifts: map.lifts, floors, lift: index, trip: at, tick: 0, x: 0, y: top, z: 0, held: new Set<'blue'>(),
    cardRules: map.access?.liftCards ?? [], keys: KEYS, powered: true, refusal: null,
  };
  const topLine = cabLine(input);
  assert.ok(topLine.startsWith(`${floors(top)} · E desce ao `), topLine);

  const bottom = lift.stops[0];
  const belowMaster = cabLine({ ...input, trip: { from: bottom, to: bottom, departs: 0 }, y: bottom });
  assert.ok(belowMaster.includes('Q sobe ao '), belowMaster);
  assert.ok(!belowMaster.includes('E desce'), belowMaster);

  const refused = cabLine({ ...input, refusal: 'Elevador sem energia' });
  assert.ok(refused.endsWith(' · Elevador sem energia'), refused);
});

test('standing in a called cab means feet on the floor it carries', () => {
  const map = baseMap();
  const lift = map.lifts.find((l) => l.called);
  if (!lift) throw new Error('the base has no called lift');
  const top = lift.stops[lift.stops.length - 1];
  const parked: LiftTrip = { from: top, to: top, departs: 0 };
  const cx = (lift.minX + lift.maxX) / 2;
  const cz = (lift.minZ + lift.maxZ) / 2;
  assert.equal(inCabOf(lift, parked, 0, cx, top, cz), true);
  assert.equal(inCabOf(lift, parked, 0, cx + 500, top, cz), false);
});

test('a snapshot becomes the view: barriers, cabs, cards and the blackout', () => {
  const map = baseMap();
  const ba: BaseSnapshot = {
    b: [], l: [[1, -640, -420, 1000]], c: [[1, 10, 0, 20, 2]], p: 4000,
  };
  const view = baseViewOf(map, ba, [0]);
  assert.equal(view.barriers.length, map.barriers?.length ?? -1);
  assert.equal(view.blackoutMs, 4000);
  assert.deepEqual(view.lying.map((c) => [c.card, c.seen]), [['red', 2]]);
  assert.deepEqual(view.held, ['blue']);
  assert.equal(view.trips[1].departs, Math.round(1000 / TICK_MS));
  assert.equal(view.trips[1].to, -420);
});

test('lift trips default to parked at the top stop, and a snapshot moves only the named cab', () => {
  const map = baseMap();
  const trips = liftTripsOf(map.lifts, [[0, 0, -200, 500]]);
  const top = map.lifts.map((l) => l.stops[l.stops.length - 1]);
  assert.deepEqual(trips.slice(1).map((t) => [t.from, t.to, t.departs]), map.lifts.slice(1).map((_, i) => [top[i + 1], top[i + 1], 0]));
  assert.equal(trips[0].to, -200);
});

test('the light share drops to a twentieth in a blackout, and only the emergency red stays lit', () => {
  assert.equal(lightShare(0), 1);
  assert.equal(lightShare(5000), BLACKOUT_LIGHT_SHARE);
  assert.equal(isEmergencyLight('#ED252B'), true);
  assert.equal(isEmergencyLight('#ffffff'), false);
});

test('a blackout dims the ambient light too, and the power brings all of it back', () => {
  assert.ok(ambientLightShare(4000) > 0 && ambientLightShare(4000) < 0.5);
  assert.equal(ambientLightShare(0), 1);
});
