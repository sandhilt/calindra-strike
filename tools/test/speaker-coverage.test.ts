import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, getMaps } from '../../shared/src/index.ts';
import { NavGrid } from '../../server/src/nav.ts';
import { AUDIBLE_UNITS, NEAR_UNITS, coverage, reaches } from '../speaker-coverage.ts';

// Minimum shares within 420 and 220 units respectively (tuning values).
const MIN_AUDIBLE: Readonly<Record<string, number>> = { forja: 0.994, 'forja-vulcao': 0.994, escritorio: 0.995, shopping: 0.985, 'shopping-natal': 0.985, servidores: 0.97, base: 0.95 };
const MIN_WELL_COVERED: Readonly<Record<string, number>> = { forja: 0.68, 'forja-vulcao': 0.68, escritorio: 0.66, shopping: 0.55, 'shopping-natal': 0.55, servidores: 0.63, base: 0.49 };
/** Allow one percentage point below the map minimum on any floor (tuning value). */
const FLOOR_SLACK = 0.01;

describe('speaker coverage', () => {
  for (const map of getMaps()) {
    const c = coverage(reaches(map, new NavGrid(new CollisionWorld(map), map)));
    const minAudible = MIN_AUDIBLE[map.id];
    const minWellCovered = MIN_WELL_COVERED[map.id];

    it(`${map.id} has a speaker in earshot of ${(minAudible * 100).toFixed(1)}% of where a player can walk`, () => {
      assert.ok(minAudible !== undefined, `no audible minimum for ${map.id}`);
      assert.ok(c.audible >= minAudible, `${(c.audible * 100).toFixed(1)}% of nodes have a speaker within ${AUDIBLE_UNITS} units`);
      for (const [floor, share] of Object.entries(c.audibleByFloor)) {
        // Under the lowest named floor there is only a flooded pit, which has no music.
        if (map.floors.length > 0 && !map.floors.some((f) => f.name === floor)) continue;
        assert.ok(share >= minAudible - FLOOR_SLACK, `${floor}: ${(share * 100).toFixed(1)}% of nodes are in earshot`);
      }
    });

    it(`${map.id} has a speaker within ${NEAR_UNITS} units of ${(minWellCovered * 100).toFixed(0)}% of where a player can walk`, () => {
      assert.ok(c.wellCovered >= minWellCovered, `${(c.wellCovered * 100).toFixed(1)}% of nodes have a speaker within ${NEAR_UNITS} units`);
    });
  }
});
