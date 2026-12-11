import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPAWN_PROTECT_TICKS, isUntouchable } from '../src/index.ts';

// [dropping, protect, inCab, untouchable, the case]
const CASES: ReadonlyArray<readonly [boolean, number, boolean, boolean, string]> = [
  [false, 0, false, false, 'on foot, no protection: can be hurt'],
  [true, 0, false, true, 'gliding'],
  [false, 1, false, true, 'last tick of landing protection'],
  [false, SPAWN_PROTECT_TICKS, false, true, 'a fresh landing protection'],
  [false, 0, true, true, 'in a lift cab'],
  [true, 5, true, true, 'gliding with protection left, in a cab: still one answer'],
  [true, SPAWN_PROTECT_TICKS, false, true, 'gliding with protection armed'],
  [false, 0, false, false, 'protection expired (counter back at 0)'],
];

test('untouchable: gliding, landing protection or a lift cab, touchable otherwise', () => {
  for (const [dropping, protect, inCab, expected, why] of CASES) {
    assert.equal(isUntouchable({ dropping, protect }, inCab), expected, why);
  }
});
