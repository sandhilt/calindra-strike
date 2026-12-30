import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crashWhineOf } from '../src/game/crash-whine.ts';

test('a craft going down whines and falls in pitch, a jet higher than a helicopter', () => {
  for (const kind of ['jet', 'heli'] as const) {
    const whine = crashWhineOf(kind);
    assert.ok(whine.endHz < whine.hz, `${kind} falls as it comes in`);
    assert.ok(whine.seconds > 0);
  }
  assert.ok(crashWhineOf('jet').hz > crashWhineOf('heli').hz);
});
