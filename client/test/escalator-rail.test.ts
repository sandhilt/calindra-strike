import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type Box } from '@calindra-strike/shared';
import { DECK, GALLERY_Z, RAIL } from '../../shared/src/maps/shopping-levels.ts';
import { stepGeometry } from '../src/game/render/prop-motion.ts';
import { ESCALATOR_GLASS_DEPTH_UNITS, ESCALATOR_HANDRAIL_DEPTH_UNITS, ESCALATOR_HANDRAIL_UNITS, ESCALATOR_GLASS_UNITS, ESCALATOR_SIDE_BAND_UNITS, railEdge } from '../src/game/render/escalator-rail.ts';

/** The floor railing at the top of each level: RAIL units of glass under a 4 unit steel cap. */
const FLOOR_GLASS_UNITS = RAIL;
const FLOOR_CAP_TOP_UNITS = RAIL + 4;
/** The invisible step blockers stand this high over each step (ESCALATOR_SIDE in the shopping maps). */
const BLOCKER_UNITS = 80;

const SHAPE = { length: 320, height: 192 };
const RISE = stepGeometry(SHAPE).rise;

/** Height of a polyline edge at `u`, linear between its points. */
function heightAt(edge: readonly (readonly [number, number])[], u: number): number {
  for (let i = 1; i < edge.length; i++) {
    const [u0, v0] = edge[i - 1];
    const [u1, v1] = edge[i];
    if (u >= u0 && u <= u1) return u1 === u0 ? v1 : v0 + ((v1 - v0) * (u - u0)) / (u1 - u0);
  }
  throw new Error(`u ${u} is off the edge`);
}

test('the escalator glass is the floor railing glass, with the same cap on top', () => {
  assert.equal(ESCALATOR_GLASS_UNITS, FLOOR_GLASS_UNITS);
  assert.equal(ESCALATOR_GLASS_UNITS + ESCALATOR_HANDRAIL_UNITS, FLOOR_CAP_TOP_UNITS);
});

const shopping = getMaps().find((map) => map.id === 'shopping');
assert.ok(shopping, 'the shopping map');
/** One stretch of the deck railing the ground escalators run out into, and the cap over it. */
const deckRail = (y: number, mat: Box['mat']): Box => {
  // The railing glass is its solid (MapBuilder.glassWall): the drawn pane sits inside it.
  const box = shopping.boxes.find((b) => (b.visible || b.solid) && b.mat === mat && b.min.y === y && b.max.z === GALLERY_Z + (mat === 'glass' ? 0 : 1));
  assert.ok(box, `the deck railing ${mat} at y ${y}`);
  return box;
};

test('the escalator balustrade is as thick as the floor railing it runs into', () => {
  const pane = deckRail(DECK, 'glass');
  const cap = deckRail(DECK + RAIL, 'metal');
  assert.equal(ESCALATOR_GLASS_DEPTH_UNITS, pane.max.z - pane.min.z);
  assert.equal(ESCALATOR_HANDRAIL_DEPTH_UNITS, cap.max.z - cap.min.z);
  // The cap stands proud of its pane by the same hair on each side, so the handrail reads as a cap and not as a bar.
  assert.equal(ESCALATOR_HANDRAIL_DEPTH_UNITS - ESCALATOR_GLASS_DEPTH_UNITS, 2);
});

test('the glass keeps one height over the nose line the whole way up, and starts on the step nose', () => {
  const nose = railEdge(SHAPE, RISE, 0);
  const glass = railEdge(SHAPE, RISE, ESCALATOR_GLASS_UNITS);
  for (let u = 0; u <= SHAPE.length; u += 8) assert.ok(Math.abs(heightAt(glass, u) - heightAt(nose, u) - ESCALATOR_GLASS_UNITS) < 1e-9, `u ${u}`);
  assert.equal(heightAt(nose, 0), RISE);
});

const escalators = getMaps().flatMap((map) => map.props.flatMap((p) => (p.kind === 'escalator' ? [{ map, e: p }] : [])));

test('the two shopping maps have their 16 escalators, and each one is checked below', () => {
  assert.equal(escalators.length, 16);
});

for (const [index, { map, e }] of escalators.entries()) {
  test(`escalator ${index} (${map.name} at ${e.x},${e.z}, ${e.travel}) ends level with its floor railing`, () => {
    const shape = { length: e.length, height: e.height };
    const rise = stepGeometry(shape).rise;
    const glass = railEdge(shape, rise, ESCALATOR_GLASS_UNITS);
    const rail = railEdge(shape, rise, ESCALATOR_GLASS_UNITS + ESCALATOR_HANDRAIL_UNITS);
    assert.equal(heightAt(glass, shape.length), e.height + FLOOR_GLASS_UNITS);
    assert.equal(heightAt(rail, shape.length), e.height + FLOOR_CAP_TOP_UNITS);

    // The invisible step blockers keep their height, so they stand over the drawn glass by the same margin all the way.
    const sides = map.boxes.filter((b) => {
      if (b.visible || b.mat !== 'glass') return false;
      const cx = (b.min.x + b.max.x) / 2 - e.x;
      const cz = (b.min.z + b.max.z) / 2 - e.z;
      const u = cx * e.dirX + cz * e.dirZ;
      const across = Math.abs(-cx * e.dirZ + cz * e.dirX);
      return u > 0 && u <= shape.length + 8 && across <= e.width / 2 + 12 && b.min.y >= e.y && b.min.y <= e.y + e.height;
    });
    assert.ok(sides.length > 0, 'the step blockers');
    for (const b of sides) {
      assert.equal(b.max.y - b.min.y, BLOCKER_UNITS, 'blocker height');
      // The drawn balustrade stands in the band the blockers occupy, so the pane and its handrail never cross the steps.
      assert.equal(Math.abs(e.dirZ) * (b.max.x - b.min.x) + Math.abs(e.dirX) * (b.max.z - b.min.z), ESCALATOR_SIDE_BAND_UNITS, 'blocker band');
    }
  });
}
