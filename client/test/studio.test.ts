import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY_CYCLE_MS, WEAPON, dayCycleAt } from '@calindra-strike/shared';
import { SceneClock } from '../src/debug/scene-clock.ts';
import { MAX_RECORD_SECONDS, SHAKE_UNITS, boundToGame, studioPress, parseClock, parseStudio, parseTod, phaseSeconds, shakeOffset, timeKey, typingIn, viewerQuery } from '../src/debug/studio.ts';
import { opensScenario, scenarioStartOf, viewerRequest } from '../src/debug/weapon-debug.ts';

test('the shake swings both ways and never past its size', () => {
  const offsets = Array.from({ length: 100 }, (_, i) => shakeOffset(i / 100));
  assert.ok(offsets.every((o) => Math.abs(o) <= SHAKE_UNITS));
  assert.ok(Math.max(...offsets) > 0.19 && Math.min(...offsets) < -0.19);
});

test('the time keys pause, step and walk the speed presets', () => {
  const clock = new SceneClock();
  assert.equal(timeKey(clock, 'KeyP'), true);
  assert.equal(clock.paused, true);
  timeKey(clock, 'BracketLeft');
  assert.equal(clock.speed, 0.5);
  timeKey(clock, 'BracketRight');
  timeKey(clock, 'BracketRight');
  assert.equal(clock.speed, 1.5);
  assert.equal(timeKey(clock, 'KeyW'), false);
});

test('the studio keys give way to the game keys and to typing', () => {
  for (const code of ['KeyP', 'Period', 'BracketLeft', 'BracketRight', 'KeyH', 'KeyK', 'KeyO', 'KeyJ', 'KeyV']) {
    assert.equal(boundToGame({}, code), false, code);
  }
  assert.equal(boundToGame({}, 'KeyG'), true);
  assert.equal(typingIn({ tagName: 'TEXTAREA' }), true);
  assert.equal(typingIn({ tagName: 'INPUT', type: 'number' }), true);
  assert.equal(typingIn({ tagName: 'INPUT', type: 'checkbox' }), false);
  assert.equal(typingIn(null), false);
});

test('a held key and a browser shortcut are no studio key, unless the mouse holds the keys', () => {
  const press = { repeat: false, ctrlKey: false, altKey: false, metaKey: false };
  assert.equal(studioPress(press, false), true);
  assert.equal(studioPress({ ...press, repeat: true }, false), false);
  assert.equal(studioPress({ ...press, ctrlKey: true }, false), false, 'Ctrl+P prints');
  assert.equal(studioPress({ ...press, altKey: true }, false), false);
  assert.equal(studioPress({ ...press, metaKey: true }, true), false);
  assert.equal(studioPress({ ...press, ctrlKey: true }, true), true, 'Ctrl is the camera going down');
});

test('record takes a finite number of seconds, up to the longest recording', () => {
  const seconds = (value: string) => parseStudio(new URLSearchParams('record=' + value)).recordSeconds;
  assert.equal(seconds('5'), 5);
  assert.equal(seconds('1e9'), MAX_RECORD_SECONDS);
  for (const bad of ['Infinity', '-1', '0', 'x', '']) assert.equal(seconds(bad), null, bad);
});

test('tod takes a phase by name or a second of the cycle, in the steady light of that phase', () => {
  for (const phase of ['day', 'afternoon', 'night'] as const) {
    const seconds = parseTod(phase);
    assert.equal(seconds, phaseSeconds(phase));
    const cycle = dayCycleAt((seconds ?? 0) * 1000);
    assert.equal(cycle.phase, phase);
    assert.equal(cycle.blend, 0);
  }
  assert.equal(parseTod(String(DAY_CYCLE_MS / 1000 + 5)), 5);
  assert.equal(parseTod('noon'), null);
  assert.equal(parseTod(null), null);
});

test('the clock parameters', () => {
  assert.deepEqual(parseClock(new URLSearchParams('speed=0.25&pause=1&at=2')), { speed: 0.25, paused: true, at: 2 });
  assert.deepEqual(parseClock(new URLSearchParams('speed=fast&at=-1')), { speed: 1, paused: false, at: null });
});

test('the studio parameters open the explorer, the clock ones alone do not', () => {
  assert.equal(opensScenario(viewerRequest('?viewer&speed=0.5&pause=1')), false);
  for (const query of ['scene=1', 'gun=0', 'hud=0', 'shake=1', 'tod=night', 'record=3', 'cam=0,1,2,3,4,5,6,70']) {
    assert.equal(opensScenario(viewerRequest('?viewer&' + query)), true, query);
  }
  assert.deepEqual(scenarioStartOf(viewerRequest('?viewer&scene=1&map=shopping')), { map: 'shopping' });
  const studio = parseStudio(new URLSearchParams('cam=0,1,2,3,4,5,6,70;2,1,2,3,4,5,6,70&camt=1&play=1&loop=1&flow=1&gun=0'));
  assert.partialDeepStrictEqual(studio, { camSeconds: 1, play: true, loop: true, flow: true, gun: 'hide', clean: false });
  assert.equal(studio.keys.length, 2);
  assert.equal(parseStudio(new URLSearchParams('camt=1&play=1')).play, false, 'nothing to play without keys');
});

test('the viewer query of a copied shot sets the same scene up again', () => {
  const query = viewerQuery({ map: 'shopping', weather: null, eclipse: 'solar', tod: phaseSeconds('night'), gameMode: 'defuse', laptop: 'defusing', story: 2, aura: 'gold', carry: 'laptop', walk: true, vest: true, gun: 'show', weapon: 'AWP', paused: true, speed: 2, layers: true });
  const request = viewerRequest('?viewer&' + query);
  assert.partialDeepStrictEqual(request, { map: 'shopping', eclipse: 'solar', gameMode: 'defuse', laptop: 'defusing', story: 2, aura: 'gold', carry: 'laptop', walk: true, studio: { scene: true, clean: true, layers: true, gun: 'show', tod: phaseSeconds('night') }, clock: { paused: true, speed: 2 } });
  assert.partialDeepStrictEqual(scenarioStartOf(request), { map: 'shopping', mode: 'defuse', aura: 'gold', carry: 'laptop', walking: true, vest: true, weapon: WEAPON.SNIPER });
});

test('a climate and a game mode on one URL both show', () => {
  assert.deepEqual(scenarioStartOf(viewerRequest('?viewer&weather=storm&mode=ctf')), { map: 'forja', climate: 'storm', flash: false, mode: 'ctf', laptop: undefined, story: undefined });
});
