import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, mulberry32 } from '../src/index.ts';
import { startCivilians } from '../src/base/civilians.ts';
import { initialAircraftState } from '../src/base/aircraft.ts';
import { initialCodeRedState } from '../src/base/code-red.ts';
import { escapeChoice, type EscapeState, type EscapeUser } from '../src/base/escape-interactions.ts';
import { startSupplies } from '../src/base/helicopter-supplies.ts';
import { initialHelicopterState, type HelicopterState } from '../src/base/helicopter.ts';
import { dropSatellite, initialSatelliteState } from '../src/base/satellite.ts';
import { initialTurretsState } from '../src/base/turrets.ts';
import type { BaseEscape } from '../src/maps/base/escape.ts';

function baseEscape(): BaseEscape {
  const escape = getMaps().find((m) => m.id === 'base')?.rescue;
  if (!escape) throw new Error('the base map has its escape places');
  return escape;
}
const escape = baseEscape();

const floorParts = {
  pa: { kind: 'floor', at: escape.partSpots.pa[0] },
  bateria: { kind: 'floor', at: escape.partSpots.bateria[0] },
  mangueira: { kind: 'floor', at: escape.partSpots.mangueira[0] },
  vela: { kind: 'floor', at: escape.partSpots.vela[0] },
} as const;

/** A round in which everything is at its start, with the parts on their first spots and the helicopter gone. */
function stateOf(over: Partial<EscapeState> = {}): EscapeState {
  const random = mulberry32(7);
  return {
    tick: 1000,
    active: true,
    powered: true,
    rebooted: true,
    turrets: initialTurretsState(escape.turrets),
    codeRed: initialCodeRedState(),
    satellite: initialSatelliteState(random),
    supplies: { ...startSupplies(escape.partSpots, random), parts: floorParts },
    helicopter: initialHelicopterState(),
    civilians: startCivilians(escape.civilians),
    aircraft: initialAircraftState(),
    ...over,
  };
}

const person = (at: { x: number; y: number; z: number }, over: Partial<EscapeUser> = {}): EscapeUser => ({
  id: '1', x: at.x, y: at.y, z: at.z, zombie: false, alive: true, able: true, ...over,
});

const ok: HelicopterState = { phase: 'ok', sinceTick: 0, breakAtTick: 10 ** 9, takeOffAtTick: null };
const allAboard = (state: EscapeState): EscapeState['civilians'] => ({
  civilians: state.civilians.civilians.map((c) => ({ ...c, status: 'aboard' as const })),
  trails: {},
});

test('a console answers its toggle when the power is on, and nothing when it is out', () => {
  const at = { ...escape.consoles[0], x: escape.consoles[0].x + 10 };
  assert.equal(escapeChoice(escape, stateOf(), person(at))?.answer, 'toggle-console');
  assert.equal(escapeChoice(escape, stateOf({ powered: false }), person(at)), null);
});

test('zombies, the dead and people who cannot use things get no answer', () => {
  const at = escape.satellite;
  const down = stateOf({ satellite: dropSatellite(initialSatelliteState(() => 0.5), 'storm').state });
  assert.equal(escapeChoice(escape, down, person(at))?.answer, 'align-satellite');
  assert.equal(escapeChoice(escape, down, person(at, { zombie: true })), null);
  assert.equal(escapeChoice(escape, down, person(at, { alive: false })), null);
  assert.equal(escapeChoice(escape, down, person(at, { able: false })), null);
});

test('a rival press nearer than every place wins; a farther one does not', () => {
  const down = stateOf({ satellite: dropSatellite(initialSatelliteState(() => 0.5), 'storm').state });
  assert.equal(escapeChoice(escape, down, person(escape.satellite), 0), null);
  assert.equal(escapeChoice(escape, down, person(escape.satellite), 10 ** 6)?.answer, 'align-satellite');
});

test('the satellite answers only when it is down', () => {
  assert.equal(escapeChoice(escape, stateOf(), person(escape.satellite)), null);
});

test('a jammed turret answers its restart once the lockout is over, not while it cools', () => {
  const turretsOf = (jam: 'ready' | 'cooling') => {
    const base = initialTurretsState(escape.turrets);
    return { ...base, turrets: base.turrets.with(0, { ...base.turrets[0], jam, jamTicks: 0 }) };
  };
  const at = { ...escape.turrets[0], y: 0 };
  assert.equal(escapeChoice(escape, stateOf({ turrets: turretsOf('ready') }), person(at))?.answer, 'restart-turret');
  assert.equal(escapeChoice(escape, stateOf({ turrets: turretsOf('cooling') }), person(at)), null);
});

test('a part on the floor offers a swap when the survivor carries one', () => {
  const at = escape.partSpots.pa[0];
  assert.equal(escapeChoice(escape, stateOf(), person(at))?.answer, 'take-part');
  const carrying = stateOf({
    supplies: { ...stateOf().supplies, parts: { ...floorParts, bateria: { kind: 'carried', by: '1' } } },
  });
  assert.deepEqual(escapeChoice(escape, carrying, person(at))?.swap, {
    part: 'bateria', prompt: 'troca a peça que está carregando',
  });
});

test('a can on the floor is taken, and nobody takes a second', () => {
  const spot = { ...escape.fuelTanks[0], x: escape.fuelTanks[0].x + 30 };
  const can = { id: 0, holder: { kind: 'floor', at: spot } } as const;
  const state = stateOf({ supplies: { ...stateOf().supplies, cans: [can], nextCanId: 1 } });
  assert.equal(escapeChoice(escape, state, person(spot))?.answer, 'take-can');
  const carrying = stateOf({
    supplies: { ...stateOf().supplies, cans: [{ id: 0, holder: { kind: 'carried', by: '1' } }], nextCanId: 1 },
  });
  assert.equal(escapeChoice(escape, carrying, person(spot)), null);
});

test('a tank answers the fill for someone not yet carrying a can', () => {
  assert.equal(escapeChoice(escape, stateOf(), person(escape.fuelTanks[0]))?.answer, 'fill-can');
});

test('the pad answers the repair first, for the carrier of the needed part', () => {
  const broken: HelicopterState = { phase: 'broken', sinceTick: 0, part: 'pa', repair: null };
  const carrying = stateOf({
    helicopter: broken,
    supplies: { ...stateOf().supplies, parts: { ...floorParts, pa: { kind: 'carried', by: '1' } } },
  });
  assert.equal(escapeChoice(escape, carrying, person(escape.helicopterPad))?.answer, 'repair');
  assert.equal(escapeChoice(escape, stateOf({ helicopter: broken }), person(escape.helicopterPad)), null);
});

test('the pad answers a pour for a carrier of a can while the helicopter is ready', () => {
  const carrying = stateOf({
    helicopter: ok,
    supplies: { ...stateOf().supplies, cans: [{ id: 0, holder: { kind: 'carried', by: '1' } }], nextCanId: 1, percent: 70 },
  });
  assert.equal(escapeChoice(escape, carrying, person(escape.helicopterPad))?.answer, 'pour');
});

test('the last call needs the system rebooted, the fuel full and every civilian aboard', () => {
  const ready = stateOf({
    helicopter: ok,
    civilians: allAboard(stateOf()),
    supplies: { ...stateOf().supplies, percent: 100 },
  });
  assert.equal(escapeChoice(escape, ready, person(escape.helicopterPad))?.answer, 'last-call');
  assert.equal(escapeChoice(escape, { ...ready, rebooted: false }, person(escape.helicopterPad)), null);
  assert.equal(escapeChoice(escape, { ...ready, supplies: { ...ready.supplies, percent: 99 } }, person(escape.helicopterPad)), null);
  assert.equal(escapeChoice(escape, stateOf({ helicopter: ok, supplies: { ...stateOf().supplies, percent: 100 } }), person(escape.helicopterPad)), null);
});

test('a waiting civilian answers the call, a following one does not', () => {
  const civilian = escape.civilians[0];
  const at = { x: civilian.x + 20, y: civilian.y, z: civilian.z };
  assert.equal(escapeChoice(escape, stateOf(), person(at))?.answer, 'call-civilian');
  const following = stateOf({
    civilians: {
      ...startCivilians(escape.civilians),
      civilians: startCivilians(escape.civilians).civilians.map((c) => (c.id === 0 ? { ...c, status: 'follow' as const, guide: '2' } : c)),
    },
  });
  assert.equal(escapeChoice(escape, following, person(at)), null);
});

test('Code Red answers at its post only once the first zombie has risen, and not while it cools', () => {
  const post = escape.codeRedPosts[1];
  assert.equal(escapeChoice(escape, stateOf({ active: false }), person(post)), null);
  assert.equal(escapeChoice(escape, stateOf(), person(post))?.answer, 'activate-code-red');
  const cooling = stateOf({ codeRed: { ...initialCodeRedState(), cooldownTicks: 60 } });
  assert.equal(escapeChoice(escape, cooling, person(post)), null);
});

test('the nearest of two places answers, whichever is listed first', () => {
  const near = stateOf();
  const choice = escapeChoice(escape, near, person({ x: escape.partSpots.pa[0].x - 5, y: 0, z: escape.partSpots.pa[0].z }));
  assert.equal(choice?.ref.kind, 'part');
  assert.equal(choice?.answer, 'take-part');
});

test('the helicopter state is the one the pad reads: a gone helicopter has no repair, pour or last call', () => {
  const answer = escapeChoice(escape, stateOf({ supplies: { ...stateOf().supplies, percent: 100 } }), person(escape.helicopterPad));
  assert.equal(answer, null);
});
