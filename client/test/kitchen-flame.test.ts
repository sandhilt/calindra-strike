import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type Box, type MapDef, type MapProp } from '@calindra-strike/shared';
import { coneTouchesBox, flameCone, flamePoses, FLAME_CUT_RATIO, FLAME_FOOT_RATIO, FLAME_WIDTH_RANGE, type Flame } from '../src/game/render/kitchen-flame.ts';

/**
 * A box's underside this far above a flame's foot is cookware standing over the fire. Boxes at the foot's level or only
 * just above it are the fire's own bed: the coal, the burner ring, the griddle plate, the grill bars the flames rise through.
 */
const OVER_FIRE_UNITS = 0.5;
/** Masonry (grill walls, oven mouths and their glowing embers) is the fire's housing, not cookware, so a flame may come out of it. */
const MASONRY = 'brick';

const corners = (box: Box) => ({ min: [box.min.x, box.min.y, box.min.z] as const, max: [box.max.x, box.max.y, box.max.z] as const });

/** Boxes that stand over a flame: visible cookware or fittings whose underside clears the fire, not its bed or its masonry. */
function overFlame(map: MapDef, flame: Flame): Box[] {
  return map.boxes.filter((box) => box.visible && box.mat !== 'clip' && box.mat !== MASONRY && box.min.y > flame.y + OVER_FIRE_UNITS);
}

/** The axis-aligned bounds of a set of points. */
function bounds(points: readonly (readonly [number, number, number])[]): { min: readonly [number, number, number]; max: readonly [number, number, number] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of points) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], p[i]);
      max[i] = Math.max(max[i], p[i]);
    }
  }
  return { min: min as [number, number, number], max: max as [number, number, number] };
}

function overlapsBounds(box: { min: readonly number[]; max: readonly number[] }, reach: { min: readonly number[]; max: readonly number[] }): boolean {
  return [0, 1, 2].every((i) => box.min[i] <= reach.max[i] && box.max[i] >= reach.min[i]);
}

function flamesOf(map: MapDef): Flame[] {
  return map.props.filter((prop): prop is Flame => prop.kind === 'flame');
}

/** The box whose underside is `under` units over the flame's foot and that covers it: the cookware the flame heats. */
function cookwareOf(map: MapDef, flame: Flame): Box | undefined {
  const top = flame.y + (flame.under ?? 0);
  return overFlame(map, flame).find((box) => Math.abs(box.min.y - top) < 1e-6 && box.min.x < flame.x && box.max.x > flame.x && box.min.z < flame.z && box.max.z > flame.z);
}

test('a flame under a pan or a pot is one, meets its bottom and stays inside its footprint', () => {
  const widest = Math.max(FLAME_FOOT_RATIO, FLAME_CUT_RATIO) * FLAME_WIDTH_RANGE[1];
  let seen = 0;
  for (const map of getMaps()) {
    const under = flamesOf(map).filter((flame) => flame.under !== undefined);
    for (const flame of under) {
      const cookware = cookwareOf(map, flame);
      const where = `${map.id} ${flame.x},${flame.y},${flame.z}`;
      assert.ok(cookware, `no cookware stands on the flame at ${where}`);
      const reach = widest * flame.size;
      assert.ok(cookware.min.x <= flame.x - reach && cookware.max.x >= flame.x + reach && cookware.min.z <= flame.z - reach && cookware.max.z >= flame.z + reach, `the flame at ${where} comes out from under its cookware`);
      const twins = flamesOf(map).filter((other) => other !== flame && Math.hypot(other.x - flame.x, other.z - flame.z) < reach * 2);
      assert.equal(twins.length, 0, `more than one flame under the cookware at ${where}`);
      seen++;
    }
  }
  assert.ok(seen > 0, 'the food court has pots and pans over burners');
});

test('a cone touches a box it passes through and misses one beside, above or below it', () => {
  const flame: Flame = { kind: 'flame', x: 0, y: 0, z: 0, size: 10 };
  const pose = { height: 1, width: 1, sway: 0 };
  const cone = flameCone(flame, pose);
  assert.ok(coneTouchesBox(cone, { min: [-1, 1, -1], max: [1, 2, 1] }), 'a box across the cone at height 1 is hit');
  assert.ok(!coneTouchesBox(cone, { min: [6, 1, -1], max: [8, 2, 1] }), 'a box beside the cone at height 1 is missed');
  assert.ok(!coneTouchesBox(cone, { min: [-1, 12, -1], max: [1, 13, 1] }), 'a box above the tip is missed');
  assert.ok(coneTouchesBox(cone, { min: [-0.5, 9, -0.5], max: [0.5, 9.5, 0.5] }), 'the tip is inside the tip box');
});

for (const map of getMaps()) {
  test(`${map.id}: no flame reaches into the cookware or cooking surface over it`, () => {
    const poses = flamePoses();
    const failures: string[] = [];
    // A flame under cookware is cut at its bottom, so only the open fires can reach into something.
    for (const flame of flamesOf(map).filter(({ under }) => under === undefined)) {
      const cones = poses.map((pose) => flameCone(flame, pose));
      const reach = bounds(cones.flatMap((cone) => [...cone.foot, cone.tip]));
      const boxes = overFlame(map, flame).filter((box) => overlapsBounds(corners(box), reach));
      for (const cone of cones) {
        for (const box of boxes) {
          if (coneTouchesBox(cone, corners(box))) {
            failures.push(`flame at ${flame.x.toFixed(1)},${flame.y},${flame.z.toFixed(1)} size ${flame.size.toFixed(1)} reaches ${box.mat} ${box.min.x},${box.min.y},${box.min.z}..${box.max.x},${box.max.y},${box.max.z}`);
          }
        }
      }
    }
    assert.deepEqual([...new Set(failures)].slice(0, 20), []);
  });
}

type Cook = Extract<MapProp, { kind: 'cook' }>;

/** Cooking voices that stand over a gas ring: the pots and the griddle's frying pan. */
const GAS_VOICES: readonly Cook['voice'][] = ['boil', 'griddle'];
/** How far a gas flame may stand from its cook point and still be the one under it (units, tuning value): a griddle's pan sits a few units off its point. */
const BURNER_REACH_UNITS = 16;
/** Half the width of a brick grill's coal bed, from its cook point (units, tuning value): the coals run about 33 units either side. */
const COAL_BED_HALF_UNITS = 40;

function cooksOf(map: MapDef): Cook[] {
  return map.props.filter((prop): prop is Cook => prop.kind === 'cook');
}

test('every gas ring under a pot or a griddle pan has exactly one burner flame under it', () => {
  let rings = 0;
  for (const map of getMaps()) {
    const flames = flamesOf(map);
    for (const cook of cooksOf(map).filter((c) => GAS_VOICES.includes(c.voice))) {
      const where = `${map.id} ${cook.voice} ${cook.x},${cook.y},${cook.z}`;
      const burners = flames.filter((f) => f.burner === true && Math.hypot(f.x - cook.x, f.z - cook.z) <= BURNER_REACH_UNITS);
      assert.equal(burners.length, 1, `${where} has ${burners.length} burner flames under it, want one`);
      const [flame] = burners;
      assert.ok(flame.under !== undefined && flame.under > 0 && flame.y < cook.y, `the burner flame at ${where} is not under the cookware`);
      rings++;
    }
  }
  assert.ok(rings > 0, 'the food court has gas rings');
});

test('a flame cut under cookware is a gas burner', () => {
  for (const map of getMaps()) {
    for (const flame of flamesOf(map).filter((f) => f.under !== undefined)) {
      assert.equal(flame.burner, true, `${map.id} flame at ${flame.x},${flame.y},${flame.z} is cut under cookware but is not a gas burner`);
    }
  }
});

test('the coal flames of a brick grill overlap into one bed', () => {
  let beds = 0;
  for (const map of getMaps()) {
    const flames = flamesOf(map);
    for (const cook of cooksOf(map).filter((c) => c.voice === 'charcoal')) {
      const where = `${map.id} grill ${cook.x},${cook.y},${cook.z}`;
      const coals = flames
        .filter((f) => f.under === undefined && f.z === cook.z && Math.abs(f.x - cook.x) <= COAL_BED_HALF_UNITS)
        .sort((a, b) => a.x - b.x);
      assert.ok(coals.length >= 2, `the grill at ${where} has ${coals.length} coal flames`);
      for (let i = 1; i < coals.length; i++) {
        const [a, b] = [coals[i - 1], coals[i]];
        const gap = Math.hypot(b.x - a.x, b.z - a.z);
        const reach = FLAME_FOOT_RATIO * (a.size + b.size);
        assert.ok(gap < reach, `coal flames at ${a.x} and ${b.x} of the grill at ${where} do not overlap (${gap.toFixed(1)} apart, feet reach ${reach.toFixed(1)})`);
      }
      beds++;
    }
  }
  assert.ok(beds > 0, 'the food court has brick grills');
});
