import assert from 'node:assert/strict';
import test from 'node:test';
import { DesertWeatherCall, GaleCall, GALE_CALL } from '../src/game/weather-call.ts';

test('a gale is called once, when the blend into it begins', () => {
  const call = new GaleCall();
  assert.equal(call.step({ id: 'clear', next: 'gale', blend: 0 }), false);
  assert.equal(call.step({ id: 'clear', next: 'gale', blend: 0.1 }), true);
  assert.equal(call.step({ id: 'clear', next: 'gale', blend: 0.6 }), false);
  assert.equal(call.step({ id: 'gale', next: 'clear', blend: 0 }), false);
});

test('the gale with rain is called too, and a new gale after clear sky is called again', () => {
  const call = new GaleCall();
  assert.equal(call.step({ id: 'rain', next: 'squall', blend: 0.2 }), true);
  assert.equal(call.step({ id: 'squall', next: 'clear', blend: 0.5 }), false);
  assert.equal(call.step({ id: 'clear', next: 'clear', blend: 0 }), false);
  assert.equal(call.step({ id: 'clear', next: 'gale', blend: 0.3 }), true);
});

test('the tropical storm is a gale too: called as it builds, not again when it turns to the thunderstorm', () => {
  const call = new GaleCall();
  assert.equal(call.step({ id: 'rain', next: 'tropical', blend: 0.2 }), true);
  assert.equal(call.step({ id: 'tropical', next: 'storm', blend: 0.4 }), false);
});

test('the hurricane is a gale too: called as it builds, and not again when it eases to the tropical storm', () => {
  const call = new GaleCall();
  assert.equal(call.step({ id: 'storm', next: 'hurricane', blend: 0.3 }), true);
  assert.equal(call.step({ id: 'hurricane', next: 'tropical', blend: 0.5 }), false);
});

test('a gale that turns into the other gale is not called twice, and joining mid-gale stays silent', () => {
  const call = new GaleCall();
  assert.equal(call.step({ id: 'gale', next: 'squall', blend: 0.4 }), false);
  assert.equal(call.step({ id: 'squall', next: 'rain', blend: 0.4 }), false);
  assert.match(GALE_CALL, /vendaval/);
});

test('desert warnings call for cover as the weather builds and do not repeat in the same climate', () => {
  const call = new DesertWeatherCall();
  assert.equal(call.step({ id: 'clear', next: 'hail', blend: 0 }), null);
  assert.equal(call.step({ id: 'clear', next: 'hail', blend: 0.01 }), 'Granizo! Procure cobertura.');
  assert.equal(call.step({ id: 'hail', next: 'radioactiveRain', blend: 0 }), null);
  assert.equal(call.step({ id: 'hail', next: 'radioactiveRain', blend: 0.01 }), 'Chuva radioativa! Procure cobertura.');
  assert.equal(call.step({ id: 'radioactiveRain', next: 'snow', blend: 0.7 }), null);
  assert.equal(call.step({ id: 'snow', next: 'clear', blend: 0 }), null);
  assert.equal(call.step({ id: 'hail', next: 'clear', blend: 0 }), 'Granizo! Procure cobertura.');
  assert.equal(call.step(null), null);
  assert.equal(call.step({ id: 'hail', next: 'clear', blend: 0 }), 'Granizo! Procure cobertura.');
});
