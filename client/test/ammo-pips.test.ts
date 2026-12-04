import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AMMO_PIP_MAX, ammoPipCount, ammoPipSpan, litAmmoPips } from '../src/game/render/ammo-pips.ts';

test('a magazine shows one pip per round, up to the pip maximum, and no pips without rounds', () => {
  assert.equal(ammoPipCount(7), 7);
  assert.equal(ammoPipCount(30), AMMO_PIP_MAX);
  assert.equal(ammoPipCount(100), AMMO_PIP_MAX);
  assert.equal(ammoPipCount(0), 0);
});

test('a full magazine lights every pip and an empty one none', () => {
  assert.equal(litAmmoPips(30, 30, 10), 10);
  assert.equal(litAmmoPips(0, 30, 10), 0);
  assert.equal(litAmmoPips(7, 7, 7), 7);
});

test('one round left still lights a pip', () => {
  assert.equal(litAmmoPips(1, 30, 10), 1);
  assert.equal(litAmmoPips(1, 7, 7), 1);
});

test('the lit count rounds up, so any round left shows and a missing round shows as missing', () => {
  assert.equal(litAmmoPips(15, 30, 10), 5);
  assert.equal(litAmmoPips(16, 30, 10), 6, 'ceil: 16 of 30 is 5.3 pips, so 6 light');
  assert.equal(litAmmoPips(29, 30, 10), 10, 'ceil: 29 of 30 still lights the last pip');
});

test('a halved magazine that holds more rounds than its capacity lights every pip and never more', () => {
  assert.equal(litAmmoPips(30, 15, 10), 10);
  assert.equal(litAmmoPips(12, 15, 10), 8);
});

test('a magazine with no capacity or no pips lights nothing', () => {
  assert.equal(litAmmoPips(0, 0, 0), 0);
  assert.equal(litAmmoPips(5, 0, 10), 0);
  assert.equal(litAmmoPips(5, 30, 0), 0);
});

test('the pips of a row share it out evenly, centred on its middle, each with a gap after it', () => {
  const length = 8;
  const spans = Array.from({ length: 4 }, (_, i) => ammoPipSpan(i, 4, length));
  assert.equal(spans[0].centre, -3);
  assert.equal(spans[3].centre, 3);
  for (let i = 1; i < spans.length; i++) assert.ok(spans[i].centre > spans[i - 1].centre);
  for (const span of spans) {
    assert.ok(span.size > 0 && span.size < length / 4, 'a pip is narrower than its slot, the gap is the rest');
  }
});
