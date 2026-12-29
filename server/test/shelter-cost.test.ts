import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TICK_RATE } from '@calindra-strike/shared';
import { BEHIND_THE_FRONT_COST, FRONT_MARGIN_TICKS, LATE_FOR_FRONT_COST, shelterCost, VOLCANO_ROCK_COST_UNITS, type ShelterCostInput } from '../src/shelter-cost.ts';

const quiet = (over: Partial<ShelterCostInput>): ShelterCostInput => ({
  walkUnits: 0, volcanoRock: false, floodTick: undefined, frontTick: undefined, nowTick: 0, nearerThanBot: false, ...over,
});

describe('shelterCost', () => {
  it('is the walk alone for an object while the volcano is quiet', () => {
    assert.equal(shelterCost(quiet({ walkUnits: 300 })), 300);
  });

  it('takes the volcano-rock penalty off the platform, so an object a little further on wins', () => {
    const rock = shelterCost(quiet({ walkUnits: 100, volcanoRock: true }));
    const object = shelterCost(quiet({ walkUnits: 100 + VOLCANO_ROCK_COST_UNITS - 1 }));
    assert.ok(object < rock, `object ${object} beats rock ${rock}`);
  });

  it('charges the late penalty when the walk ends after the front, counting the margin', () => {
    const frontTick = 600;
    const walkUnits = 250; // one second of running
    const reachable = frontTick - TICK_RATE - FRONT_MARGIN_TICKS;
    const flood = { walkUnits, floodTick: 0, frontTick, nearerThanBot: false };
    assert.equal(shelterCost(quiet({ ...flood, nowTick: reachable })), walkUnits);
    assert.equal(shelterCost(quiet({ ...flood, nowTick: reachable + 1 })), walkUnits + LATE_FOR_FRONT_COST);
  });

  it('charges a shelter nearer the volcano than the bot once the flood runs, however short the walk', () => {
    const flooding = { walkUnits: 40, floodTick: 600, frontTick: 1000, nowTick: 700, nearerThanBot: true };
    assert.equal(shelterCost(quiet(flooding)), 40 + BEHIND_THE_FRONT_COST);
  });

  it('does not charge the nearer shelter during the warning, before the flood starts', () => {
    const warning = { walkUnits: 40, floodTick: 900, frontTick: 1000, nowTick: 700, nearerThanBot: true };
    assert.equal(shelterCost(quiet(warning)), 40);
  });

  it('ranks an object the front reaches in time below a platform the front reaches first', () => {
    const object = shelterCost(quiet({ walkUnits: 200, floodTick: 0, frontTick: 1300, nowTick: 900 }));
    const platform = shelterCost(quiet({ walkUnits: 150, volcanoRock: true, floodTick: 0, frontTick: 1000, nowTick: 900 }));
    assert.ok(object < platform, `object ${object} vs platform ${platform}`);
  });
});
