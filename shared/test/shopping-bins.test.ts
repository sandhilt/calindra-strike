import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type Box } from '../src/index.ts';
import { BIN_GLASS_GAP_UNITS, BIN_STEEL } from '../src/maps/shopping-cover.ts';

/** The invisible stepped blockers under each escalator's drawn glass, apron and handrail (80 units tall). */
const isEscalatorSide = (b: Box): boolean => b.mat === 'glass' && !b.visible && b.max.y - b.min.y === 80;
const isBinBody = (b: Box): boolean => b.mat === 'metal' && b.tint === BIN_STEEL;
const gap = (a: Box, b: Box): number => Math.max(
  Math.max(a.min.x - b.max.x, b.min.x - a.max.x),
  Math.max(a.min.z - b.max.z, b.min.z - a.max.z),
);
const sharesHeight = (a: Box, b: Box): boolean => a.max.y > b.min.y && a.min.y < b.max.y;

for (const map of getMaps().filter((m) => m.id.startsWith('shopping'))) {
  test(`${map.id}: no waste bin part shares a plane with an escalator side, so none flickers against its glass`, () => {
    const sides = map.boxes.filter(isEscalatorSide);
    const bodies = map.boxes.filter(isBinBody);
    assert.ok(bodies.length > 0);
    // The lid and flaps are the charcoal decoration touching a body.
    const parts = [...bodies, ...map.boxes.filter((b) => b.mat === 'charcoal' && b.visible && bodies.some((body) => gap(b, body) <= 0 && sharesHeight(b, { ...body, max: { ...body.max, y: body.max.y + 6 } })))];
    let near = 0;
    for (const part of parts) {
      for (const side of sides) {
        if (!sharesHeight(part, side)) continue;
        assert.ok(gap(part, side) >= 1, `bin part ${JSON.stringify([part.min, part.max])} touches the escalator side ${JSON.stringify([side.min, side.max])}`);
        if (gap(part, side) < BIN_GLASS_GAP_UNITS + 1) near++;
      }
    }
    // The bins still stand beside the escalators they guard.
    assert.ok(near > 0);
  });
}
