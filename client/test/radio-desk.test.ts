import assert from 'node:assert/strict';
import { test } from 'node:test';
import { garbleLine, type DeskSpeaker } from '@calindra-strike/shared';
import { pickUseLine } from '../src/game/base/escape-prompts.ts';
import { DESK_COLOUR, deskCaption, fieldRadioLine, radioDip, stationDuck } from '../src/game/base/radio-desk.ts';
import { proximity, FIELD_RADIO_STATIC_UNITS } from '../src/game/base/radio-desk-sync.ts';

test('the caption names the speaker and garbles the words with the viewer\'s own interference', () => {
  const text = 'Bloqueio ativado, fique onde está.';
  assert.equal(deskCaption('base', text, 0), `Rádio, Base: ${text}`);
  assert.equal(deskCaption('suporte', text, 0.9), `Rádio, Suporte: ${garbleLine(text, 0.9)}`);
});

test('the set dips with interference and never falls below its floor', () => {
  assert.equal(radioDip(0, 1), 1);
  for (let t = 0; t < 20; t += 0.25) {
    const g = radioDip(1, t);
    assert.ok(g >= 0.12 && g <= 1, `gain ${g} at ${t}`);
  }
});

test('the station is silent without power, lower while the radio talks, and unchanged otherwise', () => {
  assert.equal(stationDuck({ powered: false, talking: false, level: 0, t: 0 }), 0);
  assert.equal(stationDuck({ powered: true, talking: true, level: 0, t: 0 }), 0.3);
  assert.equal(stationDuck({ powered: true, talking: false, level: 0, t: 0 }), 1);
});

test('a press on a field radio says what the press does, and the nearest line wins', () => {
  assert.equal(fieldRadioLine({ key: 'E', distance: Infinity, talking: false, asksHelicopter: false }), null);
  assert.equal(fieldRadioLine({ key: 'E', distance: 10, talking: true, asksHelicopter: true })?.line, 'Rádio em uso: ouça o suporte');
  assert.equal(fieldRadioLine({ key: 'E', distance: 10, talking: false, asksHelicopter: true })?.line, 'E pede outro helicóptero pelo rádio');
  assert.equal(fieldRadioLine({ key: 'E', distance: 10, talking: false, asksHelicopter: false })?.line, 'E fala com o suporte pelo rádio');
  assert.equal(pickUseLine({ distance: 30, line: 'far' }, null, { distance: 12, line: 'near' }), 'near');
  assert.equal(pickUseLine(null, null), null);
});

test('static grows as the listener nears a field radio and is silent out of range', () => {
  const radio = { x: 0, y: 0, z: 0 };
  assert.equal(proximity({ x: FIELD_RADIO_STATIC_UNITS + 5, y: 0, z: 0 }, [radio]), 0);
  const near = proximity({ x: 10, y: 0, z: 0 }, [radio]);
  const far = proximity({ x: 200, y: 0, z: 0 }, [radio]);
  assert.ok(near > far && far > 0);
  assert.ok(near <= 1);
});

test('each speaker has its own caption colour', () => {
  const speakers: DeskSpeaker[] = ['base', 'suporte'];
  assert.equal(DESK_COLOUR.base, '#63d471');
  assert.equal(DESK_COLOUR.suporte, '#ffb52e');
  for (const s of speakers) assert.match(deskCaption(s, 'x', 0), /^Rádio, (Base|Suporte): x$/);
});
