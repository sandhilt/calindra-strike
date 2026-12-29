import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, getMaps } from '../../shared/src/index.ts';
import { NavGrid } from '../../server/src/nav.ts';
import { AUDIBLE_UNITS, NEAR_UNITS, coverage, reaches } from '../speaker-coverage.ts';

/**
 * The least share of the walkable nodes in earshot (`AUDIBLE_UNITS`), per map, measured with the tabled speakers (tuning values,
 * a few points under the measured share). The malls reach the 99% target. The yards do not: the open floor of the Forja, the Vulcão
 * and the Escritório stands more than the audible range from every wall and solid a cabinet can hang on, and no tabled spot
 * reaches it (`tools/speaker-spots.ts`). Raise these only on purpose.
 */
const MIN_AUDIBLE: Readonly<Record<string, number>> = { forja: 0.94, 'forja-vulcao': 0.94, escritorio: 0.94, shopping: 0.985, 'shopping-natal': 0.985 };
/** A level is held this much below its map's share, so a floor never goes quiet behind its neighbours (tuning value). */
const FLOOR_SLACK = 0.01;
/**
 * The least share of the nodes with a speaker within `NEAR_UNITS` (well covered). The target is 70%, which the walls and the 160
 * unit gap between cabinets do not reach: the maps measure 57% to 62% (tuning value, a few points under).
 */
const MIN_WELL_COVERED = 0.55;

describe('speaker coverage', () => {
  for (const map of getMaps()) {
    const c = coverage(reaches(map, new NavGrid(new CollisionWorld(map), map)));
    const minAudible = MIN_AUDIBLE[map.id];

    it(`${map.id} has a speaker in earshot of ${(minAudible * 100).toFixed(1)}% of where a player can walk`, () => {
      assert.ok(minAudible !== undefined, `no audible minimum for ${map.id}`);
      assert.ok(c.audible >= minAudible, `${(c.audible * 100).toFixed(1)}% of nodes have a speaker within ${AUDIBLE_UNITS} units`);
      for (const [floor, share] of Object.entries(c.audibleByFloor)) {
        assert.ok(share >= minAudible - FLOOR_SLACK, `${floor}: ${(share * 100).toFixed(1)}% of nodes are in earshot`);
      }
    });

    it(`${map.id} has a speaker within ${NEAR_UNITS} units of ${(MIN_WELL_COVERED * 100).toFixed(0)}% of where a player can walk`, () => {
      assert.ok(c.wellCovered >= MIN_WELL_COVERED, `${(c.wellCovered * 100).toFixed(1)}% of nodes have a speaker within ${NEAR_UNITS} units`);
    });
  }
});
