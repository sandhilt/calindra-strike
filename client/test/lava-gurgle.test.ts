import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DRAIN_FALL_MS } from '../src/game/render/lava-drain-look.ts';
import { LAVA_RISE_TICKS } from '@calindra-strike/shared';
import { GURGLE_SECONDS, gurgleBubbles, lavaBubbling, nearestLavaDrain } from '../src/game/lava-gurgle.ts';

/** A fixed sequence of values in 0..1, repeated, so the schedule is the same on every run. */
function cycle(values: readonly number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length];
}

describe('the gurgle under a draining grate', () => {
  it('lasts as long as the lava falls through the grate', () => {
    assert.equal(GURGLE_SECONDS, DRAIN_FALL_MS / 1000);
  });

  it('pops inside its length, rising in time, with pitches in the bubble band', () => {
    const bubbles = gurgleBubbles(cycle([0.1, 0.9, 0.5, 0.3]));
    assert.ok(bubbles.length > 3);
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      assert.ok(b.at < GURGLE_SECONDS);
      assert.ok(b.hz >= 180 && b.hz <= 340);
      if (i > 0) assert.ok(b.at > bubbles[i - 1].at);
    }
  });

  it('thins out: the gaps between pops grow as the fall ends', () => {
    const bubbles = gurgleBubbles(cycle([0.5]));
    const first = bubbles[1].at - bubbles[0].at;
    const last = bubbles[bubbles.length - 1].at - bubbles[bubbles.length - 2].at;
    assert.ok(last > first);
  });

  it('is bounded even when the random source keeps the gaps short', () => {
    const bubbles = gurgleBubbles(() => 0, 1000);
    assert.ok(bubbles.length <= 80);
  });
});

describe('the lava bubbling on the base', () => {
  it('bubbles while the lava stands on the floor, and goes quiet once the water hardens it', () => {
    assert.equal(lavaBubbling({ next: 0, clock: null, cooled: false }), false, 'calm lava does not bubble');
    assert.equal(lavaBubbling({ next: 0, clock: LAVA_RISE_TICKS, cooled: false }), true);
    assert.equal(lavaBubbling({ next: 0, clock: LAVA_RISE_TICKS, cooled: true }), false);
  });

  it('gurgles at the drain nearest the listener, at the floor\'s height, and at none without drains', () => {
    const drains = [{ x: 0, z: 0 }, { x: 300, z: 40 }];
    assert.deepEqual(nearestLavaDrain(drains, -640, { x: 280, z: 0 }), { x: 300, y: -640, z: 40 });
    assert.equal(nearestLavaDrain([], -640, { x: 0, z: 0 }), null);
  });
});
