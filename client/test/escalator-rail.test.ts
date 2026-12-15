import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import { RAIL } from '../../shared/src/maps/shopping-levels.ts';
import { stepGeometry } from '../src/game/render/prop-motion.ts';
import { ESCALATOR_HANDRAIL_UNITS, ESCALATOR_TOP_DROP_UNITS, ESCALATOR_TOP_TAPER_UNITS, ESCALATOR_GLASS_UNITS, railEdge } from '../src/game/render/escalator-rail.ts';

/** The floor railing at the top of each level: RAIL units of glass under a 4 unit charcoal cap. */
const FLOOR_GLASS_UNITS = RAIL;
const FLOOR_CAP_TOP_UNITS = RAIL + 4;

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

test('the glass and handrail keep their full height up the climb, until the taper', () => {
  const full = railEdge(SHAPE, RISE, ESCALATOR_GLASS_UNITS, 0);
  const tapered = railEdge(SHAPE, RISE, ESCALATOR_GLASS_UNITS, ESCALATOR_TOP_DROP_UNITS);
  const taperFrom = SHAPE.length - ESCALATOR_TOP_TAPER_UNITS;
  for (let u = 0; u <= taperFrom; u += 8) assert.ok(Math.abs(heightAt(tapered, u) - heightAt(full, u)) < 1e-9, `u ${u}`);
  assert.equal(heightAt(tapered, 0), RISE + ESCALATOR_GLASS_UNITS);
});

test('the glass ends at the floor glass height and the handrail at the floor cap, level with the railing', () => {
  const glass = railEdge(SHAPE, RISE, ESCALATOR_GLASS_UNITS, ESCALATOR_TOP_DROP_UNITS);
  const rail = railEdge(SHAPE, RISE, ESCALATOR_GLASS_UNITS + ESCALATOR_HANDRAIL_UNITS, ESCALATOR_TOP_DROP_UNITS);
  assert.equal(heightAt(glass, SHAPE.length), SHAPE.height + FLOOR_GLASS_UNITS);
  assert.equal(heightAt(rail, SHAPE.length), SHAPE.height + FLOOR_CAP_TOP_UNITS);
  assert.equal(ESCALATOR_HANDRAIL_UNITS, FLOOR_CAP_TOP_UNITS - FLOOR_GLASS_UNITS);
});

test('the taper only ever sinks, by no more than the drop, and the glass pane still starts on the step nose', () => {
  const edge = railEdge(SHAPE, RISE, ESCALATOR_GLASS_UNITS, ESCALATOR_TOP_DROP_UNITS);
  const full = railEdge(SHAPE, RISE, ESCALATOR_GLASS_UNITS, 0);
  let last = 0;
  for (let u = SHAPE.length - ESCALATOR_TOP_TAPER_UNITS; u <= SHAPE.length; u += 2) {
    const sink = heightAt(edge, u) - heightAt(full, u);
    assert.ok(sink <= last + 1e-9, `rises at u ${u}`);
    assert.ok(sink >= -ESCALATOR_TOP_DROP_UNITS - 1e-9, `sinks past the drop at u ${u}`);
    last = sink;
  }
  assert.equal(heightAt(railEdge(SHAPE, RISE, 0, 0), 0), RISE);
});

const escalators = getMaps().flatMap((map) => map.props.flatMap((p) => (p.kind === 'escalator' ? [{ map, e: p }] : [])));

test('the two shopping maps have their 16 escalators, and each one is checked below', () => {
  assert.equal(escalators.length, 16);
});

for (const [index, { map, e }] of escalators.entries()) {
  test(`escalator ${index} (${map.name} at ${e.x},${e.z}, ${e.travel}) ends level with its floor railing`, () => {
    const shape = { length: e.length, height: e.height };
    const rise = stepGeometry(shape).rise;
    const glass = railEdge(shape, rise, ESCALATOR_GLASS_UNITS, ESCALATOR_TOP_DROP_UNITS);
    const rail = railEdge(shape, rise, ESCALATOR_GLASS_UNITS + ESCALATOR_HANDRAIL_UNITS, ESCALATOR_TOP_DROP_UNITS);
    assert.equal(e.y + heightAt(glass, shape.length), e.y + e.height + FLOOR_GLASS_UNITS);
    assert.equal(e.y + heightAt(rail, shape.length), e.y + e.height + FLOOR_CAP_TOP_UNITS);

    // The invisible step blockers still stand ESCALATOR_GLASS_UNITS over the last step: at most the taper's drop above the drawn glass.
    const cos = e.dirX;
    const sin = e.dirZ;
    const sides = map.boxes.filter((b) => {
      if (b.visible || b.mat !== 'glass' || b.max.y <= e.y + e.height) return false;
      const cx = (b.min.x + b.max.x) / 2 - e.x;
      const cz = (b.min.z + b.max.z) / 2 - e.z;
      const u = cx * cos + cz * sin;
      const across = Math.abs(-cx * sin + cz * cos);
      return u > shape.length - ESCALATOR_TOP_TAPER_UNITS && u <= shape.length + 8 && across <= e.width / 2 + 12;
    });
    assert.ok(sides.length > 0, 'the step blockers at the top');
    const blockTop = Math.max(...sides.map((b) => b.max.y)) - e.y;
    assert.ok(blockTop - (e.height + FLOOR_GLASS_UNITS) <= ESCALATOR_TOP_DROP_UNITS, `blocker ${blockTop} above the drawn glass`);
  });
}
