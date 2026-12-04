import assert from 'node:assert/strict';
import test from 'node:test';
import { trackerLedOn } from '../src/game/render/tracker-led.ts';

test('the normal tracker flashes for 90 ms each second', () => {
  const times = [0, 89, 90, 180, 999, 1000, 1089, 1090];
  assert.deepEqual(times.map(ms => trackerLedOn(ms, false)),
    [true, true, false, false, false, true, true, false]);
});

test('the express tracker flashes twice in every 600 ms cycle', () => {
  const times = [0, 89, 90, 179, 180, 269, 270, 599, 600, 780];
  assert.deepEqual(times.map(ms => trackerLedOn(ms, true)),
    [true, true, false, false, true, true, false, false, true, true]);
});

test('the same server time gives the same flash regardless of the previous sample', () => {
  const serverMs = 1780000000180;
  for (const express of [false, true]) {
    const first = trackerLedOn(serverMs, express);
    trackerLedOn(serverMs + 335, express);
    assert.equal(trackerLedOn(serverMs, express), first);
  }
});
