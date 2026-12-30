import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AIR_MAX_TICKS, SHORT_TIMING, TICK_RATE, getMaps, readHazards, type BaseHazards, type HazardEvent,
} from '@calindra-strike/shared';
import { pickUseLine } from '../src/game/base/escape-prompts.ts';
import { geigerRate, hazardAnswerLine, hazardCountdownLine, hazardMeterLabel, hazardNotice, hazardSound, hazardSpot, hazardUseLine, mineWarning, roomSpot } from '../src/game/base/hazard-texts.ts';

function baseHazards(): BaseHazards {
  const places = getMaps().find((m) => m.id === 'base')?.hazards;
  if (!places) throw new Error('the base map has its hazard places');
  return places;
}
const places = baseHazards();
const ROOM = (name: string): number => places.rooms.findIndex((r) => r.name === name);
const VIEWER = 1;

test('the warning of a short circuit names the room with its article, verbatim', () => {
  const warned: HazardEvent = { kind: 'seal', by: 'short', room: ROOM('reator'), phase: 'warned' };
  assert.equal(hazardNotice(warned, places, VIEWER)?.text, 'CURTO-CIRCUITO no reator! As portas vão lacrar em 6 segundos. Saia já!');
  const hospital: HazardEvent = { kind: 'seal', by: 'short', room: ROOM('enfermaria'), phase: 'warned' };
  assert.equal(hazardNotice(hospital, places, VIEWER)?.text, 'CURTO-CIRCUITO na enfermaria! As portas vão lacrar em 6 segundos. Saia já!');
});

test('a sealed room says it is locked in the room\'s gender, and the radiation spill has its own words', () => {
  const sealed: HazardEvent = { kind: 'seal', by: 'short', room: ROOM('enfermaria'), phase: 'sealed' };
  assert.equal(hazardNotice(sealed, places, VIEWER)?.text, 'Contenção de incêndio: enfermaria lacrada. Quem ficou dentro só sai pelos dutos.');
  const spill: HazardEvent = { kind: 'seal', by: 'spill', room: ROOM('reator'), phase: 'sealed' };
  assert.equal(hazardNotice(spill, places, VIEWER)?.text, 'Quarentena: reator lacrado. Quem ficou dentro só sai pelos dutos.');
  const opened: HazardEvent = { kind: 'seal', by: 'spill', room: ROOM('reator'), phase: 'opened' };
  assert.equal(hazardNotice(opened, places, VIEWER)?.text, 'Descontaminação concluída. Portas liberadas.');
});

test('the flood, the quake, the lava, the duct and the nitrogen leak say their rule texts', () => {
  const text = (ev: HazardEvent): string | undefined => hazardNotice(ev, places, VIEWER)?.text;
  assert.equal(text({ kind: 'flood', filling: true }), 'FLOODOUT! Dutos e subsolo estão enchendo de água. Feche a válvula na casa de bombas.');
  assert.equal(text({ kind: 'flood', filling: false }), 'Válvula fechada. A água está baixando.');
  assert.equal(text({ kind: 'quake', phase: 'started' }), 'TERREMOTO! Passagem do subsolo desabando.');
  assert.equal(text({ kind: 'lava', phase: 'erupted' }), 'A lava está subindo pelas bocas de lobo! Suba numa plataforma ou no elevador.');
  assert.equal(text({ kind: 'lava', phase: 'cooled' }), 'A água endureceu a lava');
  assert.equal(text({ kind: 'duct', phase: 'started', spot: 0, ductKind: 'steam' }), 'Vapor fervendo no duto! Espere o intervalo para passar');
  assert.equal(text({ kind: 'nitrogen', phase: 'leaked', room: 0 }), 'VAZAMENTO DE NITROGÊNIO no Ring 2! Saia da sala de resfriamento.');
  assert.equal(text({ kind: 'shock', phase: 'loose', spot: 0 }), 'CABO SOLTO! Saia da poça e desligue a caixa de disjuntores na parede');
  assert.equal(text({ kind: 'shock', phase: 'cut', spot: 0 }), 'Disjuntor desligado. A poça está segura.');
});

test('drowning is said to the drowned one only, and the refusals to the one who asked', () => {
  assert.equal(hazardNotice({ kind: 'drown', target: VIEWER }, places, VIEWER)?.text, 'Você se afogou');
  assert.equal(hazardNotice({ kind: 'drown', target: 9 }, places, VIEWER), null);
  assert.ok(hazardNotice({ kind: 'refused', why: 'busy' }, places, VIEWER));
});

test('the countdown: the seconds before the doors lock, then the seconds left inside a sealed room', () => {
  const warning = readHazards({ s: [ROOM('reator'), 1, 0] }, places);
  assert.equal(hazardCountdownLine(warning, places), 'Portas lacram em 6 s');
  const sealed = readHazards({ s: [ROOM('reator'), 2, 6 * TICK_RATE] }, places);
  assert.equal(hazardCountdownLine(sealed, places), `Incêndio no reator: ${Math.ceil((SHORT_TIMING.endTicks - 6 * TICK_RATE) / TICK_RATE)} s`);
  const spill = readHazards({ p: [ROOM('armazem'), 2, 0] }, places);
  assert.equal(hazardCountdownLine(spill, places), 'Vazamento radioativo no armazém: 29 s');
  assert.equal(hazardCountdownLine(readHazards({}, places), places), null);
});

test('each hazard event plays its sound, and the silent ones play none', () => {
  assert.equal(hazardSound({ kind: 'lightning', phase: 'struck', x: 0, y: 0, z: 0 }, 1), 'thunder');
  assert.equal(hazardSound({ kind: 'mine', phase: 'blast', mine: 0 }, 1), 'boom');
  assert.equal(hazardSound({ kind: 'mine', phase: 'fused', mine: 0 }, 1), 'mine-beep');
  assert.equal(hazardSound({ kind: 'quake', phase: 'started' }, 1), 'rumble');
  assert.equal(hazardSound({ kind: 'quake', phase: 'ended' }, 1), null);
  assert.equal(hazardSound({ kind: 'mine', phase: 'rearmed', mine: 0 }, 1), null);
  assert.equal(hazardSound({ kind: 'drown', target: 1 }, 1), 'denied');
  assert.equal(hazardSound({ kind: 'drown', target: 2 }, 1), null, 'only the drowned one hears it');
});

test('a hazard event is heard from its room, its cable or its valve', () => {
  const at = hazardSpot({ kind: 'seal', by: 'short', room: ROOM('reator'), phase: 'warned' }, places);
  assert.deepEqual(at, roomSpot(places, ROOM('reator')));
  assert.deepEqual(hazardSpot({ kind: 'flood', filling: true }, places), places.valve.at);
  assert.deepEqual(hazardSpot({ kind: 'shock', phase: 'loose', spot: 2 }, places), places.cables[2].at);
  assert.equal(hazardSpot({ kind: 'drown', target: 1 }, places), null);
});

test('the press line names the valve\'s action from the flood state, with the viewer\'s key', () => {
  const filling = readHazards({ u: 1, f: [0.2, 1] }, places);
  const drained = readHazards({ u: 1 }, places);
  const valve = { x: places.valve.at.x, y: places.valve.at.y, z: places.valve.at.z, zombie: false };
  assert.equal(hazardUseLine(places, filling, valve, 'F')?.line, 'F fecha a válvula');
  assert.equal(hazardUseLine(places, drained, valve, 'F')?.line, 'F abre a válvula e inunda tudo');
  assert.equal(hazardUseLine(places, drained, { ...valve, zombie: true }, 'F'), null, 'zombies work no hazard place');
  assert.equal(hazardAnswerLine({ ref: { kind: 'rubble', site: 0 }, answer: { kind: 'dig', site: 0 }, distance: 0 }, drained, 'E'), 'E escava os escombros');
});

test('the Geiger clicks grow with the dose and stop at zero', () => {
  assert.equal(geigerRate(0), 0);
  assert.ok(geigerRate(10) > 0);
  assert.ok(geigerRate(90) > geigerRate(10));
});

test('the meters read in whole seconds and percent', () => {
  assert.equal(hazardMeterLabel('air', { id: 1, dose: 0, cold: 0, air: AIR_MAX_TICKS / 2, ice: 0, stun: 0, slow: 0 }), 'Ar: 5 s');
  assert.equal(hazardMeterLabel('dose', { id: 1, dose: 33.4, cold: 0, air: AIR_MAX_TICKS, ice: 0, stun: 0, slow: 0 }), 'Radiação: 33%');
  assert.equal(hazardMeterLabel('cold', { id: 1, dose: 0, cold: 12.6, air: AIR_MAX_TICKS, ice: 0, stun: 0, slow: 0 }), 'Frio: 13%');
});

test('at a place that is both a hazard and a base place, the hazard wins only when nearer than both', () => {
  const base = { distance: 60, line: 'E abre a porta' };
  const escape = { distance: 50, line: 'E pega a peça' };
  const hazard = { distance: 40, line: 'E fecha a válvula' };
  assert.equal(pickUseLine(base, escape, hazard), 'E fecha a válvula');
  assert.equal(pickUseLine(base, escape, { distance: 50, line: 'E fecha a válvula' }), 'E pega a peça', 'a tie with the escape goes to the escape, which is applied first');
  assert.equal(pickUseLine(base, null, { distance: 59, line: 'E fecha a válvula' }), 'E fecha a válvula');
  assert.equal(pickUseLine(base, null, { distance: 61, line: 'E fecha a válvula' }), 'E abre a porta');
  assert.equal(pickUseLine(null, null, null), null);
});

test('a mine near the feet warns twice, and a spent one not at all', () => {
  const [mine] = places.mines;
  const state = readHazards({}, places);
  const alone = { ...places, mines: [mine] };
  const at = (off: number) => mineWarning(state, alone, { ...mine, x: mine.x + off });
  assert.equal(at(180), null);
  assert.equal(at(120), 'Mina por perto. Olhe para o chão.');
  assert.equal(at(60), 'MINA NO SEU PÉ!');
  assert.equal(mineWarning({ ...state, mines: [{ phase: 'hidden', left: 60 }] }, alone, mine), null);
});
