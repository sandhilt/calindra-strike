import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DAY_CYCLE_MS, ZOMBIE_DUSK_MS, type ZombieSnapshot } from '@calindra-strike/shared';
import { ZOMBIE_MOON, zombieSkyCycle } from '../src/game/zombie.ts';

const round = (over: Partial<ZombieSnapshot> = {}): ZombieSnapshot => ({ phase: 'calm', until: 0, ...over });

describe('the sky of a zombie process round', () => {
  it('is the calm day while nobody has risen, whatever the shared clock says', () => {
    for (const now of [0, DAY_CYCLE_MS / 3, DAY_CYCLE_MS / 2, DAY_CYCLE_MS * 0.9]) {
      assert.deepEqual(zombieSkyCycle(round(), now), { phase: 'day', next: 'afternoon', blend: 0 }, `at ${now} ms`);
    }
  });

  it('wears down from the first rise and holds at night', () => {
    const dusk = 500_000;
    assert.equal(zombieSkyCycle(round({ phase: 'survive', until: 0, dusk }), dusk).phase, 'day');
    assert.equal(zombieSkyCycle(round({ phase: 'survive', until: 0, dusk }), dusk + ZOMBIE_DUSK_MS / 2).phase, 'afternoon');
    const night = zombieSkyCycle(round({ phase: 'survive', until: 0, dusk }), dusk + ZOMBIE_DUSK_MS);
    assert.deepEqual(night, { phase: 'night', next: 'night', blend: 0 });
  });

  it('draws the full moon every night of the round', () => {
    assert.equal(ZOMBIE_MOON, 'full');
  });
});
