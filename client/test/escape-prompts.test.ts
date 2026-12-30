import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  escapeChoice, escapeRows, escapeStateOf, getMaps, initialAircraftState, initialCodeRedState, initialHelicopterState, initialSatelliteState,
  initialTurretsState, mulberry32, readEscape, startCivilians, startSupplies, TICK_RATE, type BaseEscape, type EscapeState, type EscapeView,
} from '@calindra-strike/shared';
import { escapeAnswerLine, missingLine, pickUseLine } from '../src/game/base/escape-prompts.ts';
import { CrowdGate, crowdShare, CROWD_GAP_MS, escapeNotice } from '../src/game/base/escape-texts.ts';

function baseEscape(): BaseEscape {
  const escape = getMaps().find((m) => m.id === 'base')?.rescue;
  if (!escape) throw new Error('the base map has its escape places');
  return escape;
}
const escape = baseEscape();

function freshState(): EscapeState {
  const random = mulberry32(3);
  return {
    tick: 0,
    active: true,
    powered: true,
    rebooted: false,
    turrets: initialTurretsState(escape.turrets),
    codeRed: initialCodeRedState(),
    satellite: initialSatelliteState(random),
    supplies: startSupplies(escape.partSpots, random),
    helicopter: initialHelicopterState(),
    civilians: startCivilians(escape.civilians),
    aircraft: initialAircraftState(),
  };
}

const viewOf = (state: EscapeState): EscapeView => readEscape(escapeRows(state, escape), escape);
const noTick = { survivor: true, tick: 0 } as const;

test('the missing line names the first thing the round still needs, in the order of the brief', () => {
  const base = freshState();
  assert.equal(missingLine(viewOf(base), noTick), 'Falta: sudo reboot no terminal');

  const rebooted = viewOf({ ...base, rebooted: true });
  assert.equal(missingLine(rebooted, noTick), 'Falta: chamar o helicóptero com o KERNEL PANIC');

  const satelliteDown = viewOf({ ...base, rebooted: true, satellite: { ...base.satellite, status: 'down', reason: 'storm' } });
  assert.equal(missingLine(satelliteDown, noTick), 'Falta: chamar o helicóptero com o KERNEL PANIC (o satélite está fora do ar)');

  const called = viewOf({ ...base, rebooted: true, helicopter: { phase: 'called', sinceTick: 4 } });
  assert.equal(missingLine(called, noTick), 'Resgate a caminho');

  const down = viewOf({ ...base, rebooted: true, helicopter: { phase: 'ok', sinceTick: 0, breakAtTick: 9000, takeOffAtTick: null }, satellite: { ...base.satellite, status: 'down', reason: 'crash' } });
  assert.equal(missingLine(down, noTick), 'Falta: alinhar a antena do satélite');
});

test('the repair names the part, the fuel, the civilians, then the boarding and the last call countdown', () => {
  const base = freshState();
  const broken = viewOf({ ...base, rebooted: true, helicopter: { phase: 'broken', sinceTick: 0, part: 'mangueira', repair: null } });
  assert.equal(missingLine(broken, noTick), 'Falta: peça mangueira hidráulica do helicóptero');

  const repairing = viewOf({ ...base, rebooted: true, helicopter: { phase: 'broken', sinceTick: 0, part: 'pa', repair: { actorId: '3', doneAtTick: 7 * TICK_RATE } } });
  assert.equal(missingLine(repairing, { survivor: true, tick: 0 }), 'Consertando o helicóptero: 7 s');

  const fuel = viewOf({ ...base, rebooted: true, helicopter: { phase: 'ok', sinceTick: 0, breakAtTick: 9000, takeOffAtTick: null } });
  assert.equal(missingLine(fuel, noTick), 'Falta abastecer: tanque em 70%');

  const full = { ...base, rebooted: true, supplies: { ...base.supplies, percent: 100 }, helicopter: { phase: 'ok' as const, sinceTick: 0, breakAtTick: 9000, takeOffAtTick: null } };
  assert.equal(missingLine(viewOf(full), noTick), 'Faltam 8 processos órfãos');
  const oneLeft = { ...full, civilians: { ...full.civilians, civilians: full.civilians.civilians.map((c, i) => (i === 0 ? c : { ...c, status: 'aboard' as const })) } };
  assert.equal(missingLine(viewOf(oneLeft), noTick), 'Falta 1 processo órfão');

  const boarding = { ...full, civilians: { ...full.civilians, civilians: full.civilians.civilians.map((c) => ({ ...c, status: 'aboard' as const })) } };
  assert.equal(missingLine(viewOf(boarding), noTick), 'Tudo pronto: embarque no heliporto para decolar');

  const lastCall = { ...boarding, helicopter: { phase: 'ok' as const, sinceTick: 0, breakAtTick: 9000, takeOffAtTick: 10 * TICK_RATE } };
  assert.equal(missingLine(viewOf(lastCall), { survivor: true, tick: 4 * TICK_RATE }), 'Decolagem em 6 s: fiquem no heliporto');
});

test('zombies and the dead see no missing line', () => {
  assert.equal(missingLine(viewOf(freshState()), { survivor: false, tick: 0 }), null);
});

test('a press at the nearest place: the escape wins only when it is nearer than the base', () => {
  const near = { distance: 40, line: 'E pega a peça' };
  assert.equal(pickUseLine({ distance: 60, line: 'E abre a porta' }, near), 'E pega a peça');
  assert.equal(pickUseLine({ distance: 30, line: 'E abre a porta' }, near), 'E abre a porta');
  assert.equal(pickUseLine({ distance: 40, line: 'E abre a porta' }, near), 'E abre a porta', 'a tie goes to the base, as the server reads it');
  assert.equal(pickUseLine(null, near), 'E pega a peça');
  assert.equal(pickUseLine({ distance: 10, line: null }, null), null);
});

test('the escape choice the hint shows is the one USE would make at that spot', () => {
  const base = freshState();
  const part = base.supplies.parts.pa;
  if (part.kind !== 'floor') throw new Error('a part starts on the floor');
  const view = viewOf({ ...base, rebooted: true });
  const state = escapeStateOf(view, escape, { powered: true, tick: 0 });
  const user = { id: '1', x: part.at.x + 5, y: part.at.y, z: part.at.z, zombie: false, alive: true, able: true };
  const choice = escapeChoice(escape, state, user);
  assert.ok(choice, 'a survivor by a floor part has a choice');
  assert.equal(escapeAnswerLine(choice, escape, state, { key: 'E', viewer: '1' }).startsWith('E pega'), true);
  assert.equal(escapeChoice(escape, state, { ...user, zombie: true }), null, 'zombies choose nothing here');
});

test('notices: the Code Red line tells where the helicopter stands, own actions only for the viewer, and a crowd is one sound per gap', () => {
  const calling = escapeNotice({ k: 'code-red', by: 1, post: 0, helicopter: 'calling' }, 1);
  assert.equal(calling?.text, 'KERNEL PANIC! Dutos fechados, OOM Killer armando, helicóptero a caminho.');
  assert.equal(calling?.sound, 'siren');
  assert.equal(escapeNotice({ k: 'fuel-filled', by: 2 }, 1), null);
  assert.equal(escapeNotice({ k: 'fuel-filled', by: 1 }, 1)?.text, 'Galão cheio. Leve-o ao helicóptero.');
  assert.equal(escapeNotice({ k: 'turret-fired', index: 0, target: 4 }, 1), null, 'shots are sounds, not notices');

  const gate = new CrowdGate();
  assert.equal(gate.allow('turret', 0), true);
  assert.equal(gate.allow('turret', CROWD_GAP_MS - 1), false);
  assert.equal(gate.allow('turret', CROWD_GAP_MS), true);
  assert.equal(gate.allow('alarm', 1), true, 'each kind has its own gap');
  assert.equal(crowdShare(0), 1);
  assert.ok(crowdShare(5000) >= 0.25 && crowdShare(5000) < crowdShare(500));
});
