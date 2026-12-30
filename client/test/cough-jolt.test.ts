import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TICK_MS, coughOffsetsTicks } from '@calindra-strike/shared';
import { coughJolt } from '../src/game/render/avatar.ts';

/** How long one jolt lasts after its cough (seconds): the jolt window in `render/avatar.ts`. */
const JOLT_SECONDS = 0.25;

describe('the body jolt of a cough', () => {
  const firstCough = (coughOffsetsTicks()[0] * TICK_MS) / 1000;

  it('is full at each cough and gone once its window has passed', () => {
    assert.equal(coughJolt(firstCough), 1);
    assert.equal(coughJolt(firstCough + JOLT_SECONDS), 0);
    for (const ticks of coughOffsetsTicks()) {
      const at = (ticks * TICK_MS) / 1000;
      assert.equal(coughJolt(at), 1, `a cough at ${at} s jolts the body`);
    }
  });

  it('eases off through its window, and is still before the first cough', () => {
    assert.ok(coughJolt(firstCough + 0.1) > coughJolt(firstCough + 0.2), 'the jolt eases off');
    assert.equal(coughJolt(firstCough - 1), 0, 'no jolt before the first cough');
  });
});
