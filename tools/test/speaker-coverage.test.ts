import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, getMaps } from '../../shared/src/index.ts';
import { NavGrid } from '../../server/src/nav.ts';
import { AUDIBLE_UNITS, coverage, reaches } from '../speaker-coverage.ts';

/** Before the tabled speakers, 49% to 64% of every map's walkable nodes had no speaker in earshot. Raise this only on purpose. */
const MAX_SILENT_SHARE = 0.07;
/** A level of a mall is held to the same rule on its own, so a floor never goes quiet behind its neighbours. */
const MAX_SILENT_SHARE_PER_FLOOR = 0.08;

describe('speaker coverage', () => {
  for (const map of getMaps()) {
    it(`${map.id} has a speaker in earshot of nearly everywhere a player can walk`, () => {
      const c = coverage(reaches(map, new NavGrid(new CollisionWorld(map), map)));
      assert.ok(c.silent <= MAX_SILENT_SHARE, `${(c.silent * 100).toFixed(1)}% of nodes have no speaker within ${AUDIBLE_UNITS} units`);
      for (const [floor, share] of Object.entries(c.silentByFloor)) {
        assert.ok(share <= MAX_SILENT_SHARE_PER_FLOOR, `${floor}: ${(share * 100).toFixed(1)}% of nodes are out of earshot`);
      }
    });
  }
});
