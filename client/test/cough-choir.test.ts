import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TICK_MS, coughOffsetsTicks } from '@calindra-strike/shared';
import { COUGH_AUDIBLE_UNITS, COUGH_GAP_MS, CoughChoir, audibleCoughers } from '../src/game/cough-choir.ts';

const TIMES = coughOffsetsTicks().map((ticks) => ticks * TICK_MS);
const LAST = TIMES.at(-1) as number;
const other = (id: number, distanceUnits: number) => ({ id, own: false, distanceUnits });

/** Runs the whole cough through in 50 ms frames and notes who was heard when. */
function play(choir: CoughChoir, coughing: Parameters<CoughChoir['step']>[1]): { id: number; at: number }[] {
  const heard: { id: number; at: number }[] = [];
  for (let at = 0; at < LAST + 50; at += 50) for (const id of choir.step(at, coughing)) heard.push({ id, at });
  return heard;
}

describe('the cough crowd rule', () => {
  it('lets the two nearest inside the audible range be heard, and nobody beyond it', () => {
    assert.deepEqual(audibleCoughers([other(1, 300), other(2, 100), other(3, 200)]), [2, 3]);
    assert.deepEqual(audibleCoughers([other(1, COUGH_AUDIBLE_UNITS + 1)]), []);
    assert.deepEqual(audibleCoughers([other(1, COUGH_AUDIBLE_UNITS)]), [1]);
    assert.deepEqual(audibleCoughers([]), []);
  });

  it('plays the viewer own coughs on the server timeline, every one of them', () => {
    const choir = new CoughChoir();
    const me = [{ id: 7, own: true, distanceUnits: 0 }];
    assert.deepEqual(choir.step(0, me), [7], 'the first cough comes at once');
    assert.deepEqual(choir.step(TIMES[1] - 1, me), []);
    assert.deepEqual(choir.step(TIMES[1], me), [7]);
    assert.deepEqual(choir.step(TIMES[2], me), [7]);
  });

  it('never plays two other players coughs inside the gap, and drops everyone past the two nearest', () => {
    const heard = play(new CoughChoir(), [other(1, 50), other(2, 80), other(3, 120), other(4, 900)]);
    assert.ok(heard.length > 2, 'the crowd is not silent');
    assert.deepEqual([...new Set(heard.map((h) => h.id))].toSorted(), [1, 2]);
    for (let i = 1; i < heard.length; i++) assert.ok(heard[i].at - heard[i - 1].at >= COUGH_GAP_MS, `two coughs ${heard[i].at - heard[i - 1].at} ms apart`);
  });

  it('never silences the viewer own cough behind another player', () => {
    const mine = play(new CoughChoir(), [{ id: 7, own: true, distanceUnits: 0 }, other(1, 50)]).filter((h) => h.id === 7);
    assert.equal(mine.length, TIMES.length, 'every own cough plays');
  });

  it('forgets a player who stops coughing, so the next cough starts the timeline again', () => {
    const choir = new CoughChoir();
    const me = [{ id: 7, own: true, distanceUnits: 0 }];
    assert.deepEqual(choir.step(0, me), [7]);
    assert.deepEqual(choir.step(500, []), []);
    assert.deepEqual(choir.step(600, me), [7]);
  });
});
