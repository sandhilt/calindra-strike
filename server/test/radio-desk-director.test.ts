import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DESK_ALERTS, DESK_START, deskScriptIndex, type DeskAlert } from '@calindra-strike/shared';
import { RadioDeskDirector, type DeskInput, type DeskPerson } from '../src/radio-desk-director.ts';

const RADIOS = [{ x: 190, y: 0, z: -60 }, { x: 190, y: 176, z: 120 }];
const NO_ALERTS: Record<DeskAlert, boolean> = {
  black: false, flood: false, quake: false, lava: false, gas: false, fire: false, spill: false, sat: false, heli: false, boom: false, shock: false,
};
const person = (over: Partial<DeskPerson> = {}): DeskPerson => ({ id: 1, onFoot: true, canHear: true, depthUnits: 0, dose: 0, ...over });
const input = (over: Partial<DeskInput> = {}): DeskInput => ({
  seconds: 1 / 60, alerts: NO_ALERTS, storm: false, blackout: false, satelliteDown: false, airEvent: false, people: [person()], ...over,
});
const random = () => 0.2;

/** Ticks the director for `seconds` with `over` on each tick. */
function tick(d: RadioDeskDirector, seconds: number, over: Partial<DeskInput> = {}): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) d.step(input(over));
}

test('a black-out calls the desk after its wait, and everybody hears the same line', () => {
  const d = new RadioDeskDirector(RADIOS);
  d.reset(random);
  tick(d, 0.1, { alerts: { ...NO_ALERTS, black: true }, people: [person({ id: 1 }), person({ id: 2 })] });
  tick(d, 3.7, { alerts: { ...NO_ALERTS, black: true }, people: [person({ id: 1 }), person({ id: 2 })] });
  const talk = d.talk();
  assert.ok(talk, 'the desk talks');
  assert.equal(talk.script, deskScriptIndex(DESK_ALERTS.black));
  assert.equal(talk.line, 0);
});

test('the round opens with the lovely-day line, cutting in on whatever is running', () => {
  const d = new RadioDeskDirector(RADIOS);
  d.reset(random);
  d.interrupt(DESK_START);
  tick(d, 1 / 30);
  assert.equal(d.talk()?.script, deskScriptIndex(DESK_START));
});

test('a press talks when the line is free and does nothing when it is busy', () => {
  const d = new RadioDeskDirector(RADIOS);
  d.reset(random);
  d.press();
  const first = d.talk();
  assert.ok(first);
  d.press();
  assert.equal(d.talk()?.seq, first.seq, 'the same conversation is still on');
});

test('a survivor\u2019s radio reach is by distance to the nearest field radio, and only in reach', () => {
  const d = new RadioDeskDirector(RADIOS);
  assert.equal(d.radioDistance({ x: 190, y: 0, z: -60 }), 0);
  assert.equal(d.radioDistance({ x: 0, y: 0, z: 0 }), Infinity);
  assert.equal(d.radioDistance({ x: 190, y: 0, z: -60 }, 5), 0, 'a farther USE action loses to the radio');
  assert.equal(d.radioDistance({ x: 190, y: 0, z: -60 }, 0), Infinity, 'a nearer or equal one wins');
});

test('interference is per person: the one in a storm underground hears more than the one on the ground', () => {
  const d = new RadioDeskDirector(RADIOS);
  d.reset(random);
  const people = [person({ id: 1, depthUnits: 860, onFoot: true }), person({ id: 2, depthUnits: 0, onFoot: true })];
  tick(d, 2, { people, storm: true });
  assert.ok(d.levelOf(1) > d.levelOf(2), `${d.levelOf(1)} > ${d.levelOf(2)}`);
  assert.ok(d.levelOf(1) > 0.3);
});

test('a person who leaves stops counting, and stop() silences the desk', () => {
  const d = new RadioDeskDirector(RADIOS);
  d.reset(random);
  tick(d, 1, { people: [person({ id: 7 })], storm: true });
  assert.ok(d.levelOf(7) > 0);
  tick(d, 1 / 60, { people: [person({ id: 8 })] });
  assert.equal(d.levelOf(7), 0);
  d.interrupt(DESK_START);
  d.stop();
  assert.equal(d.talk(), null);
});
