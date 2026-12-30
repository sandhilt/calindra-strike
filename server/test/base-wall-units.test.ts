import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type MapDef, type Vec3 } from '@calindra-strike/shared';
import { BASE_HAZARDS, type WallWreck } from '../../shared/src/maps/base/hazards.ts';

/** The cooling units sit on the outside walls: the first sixteen wrecks are the transformers, before them. */
const TRANSFORMERS = 16;
/** A unit hangs off its wall: its back this far out, and its body this deep and this tall. Units. */
const HANG_OUT_UNITS = 11;
const UNIT_DEPTH_UNITS = 20;
const UNIT_WIDTH_UNITS = 44;
const UNIT_HEIGHT_UNITS = 32;
/** A cooling unit lands this far out from the wall, on the ground. Units. */
const LAND_OUT_UNITS = 46;
/** A unit lands on free floor this wide around the landing (the preview's test). Units. */
const LAND_CLEAR_UNITS = 26;
/** Two wrecks are this far apart at least, landing to landing (the preview's spacing). Units. */
const WRECK_SPACING_UNITS = 420;
/** The wall behind a unit is a solid this far down and up the unit's band. Units. */
const WALL_LOW_Y = 90;
const WALL_HIGH_Y = 125;
/** A sign or a door this near the plane of a unit's wall is on that wall. Units. */
const WALL_FITTING_DEPTH_UNITS = 24;
/** Air between a unit and the sign beside it, so neither hides the other from the side. Units. */
const SIGN_GAP_UNITS = 6;
/** How far inside the wall the wall test reads. Units. */
const WALL_INSIDE_UNITS = 8;
/** A radiation source is hot this far above and below it, and this far past its radius (the preview's hot spots). Units. */
const HOT_BAND_UNITS = 120;
const HOT_MARGIN_UNITS = 130;

const map = getMaps().find((m) => m.id === 'base') as MapDef;
const solids = map.boxes.filter((box) => box.solid);
const covers = solids.filter((box) => box.max.y > 90);
const hazards = BASE_HAZARDS;

function overlapsSquare(box: { readonly min: Vec3; readonly max: Vec3 }, x: number, z: number, half: number): boolean {
  return x + half > box.min.x && x - half < box.max.x && z + half > box.min.z && z - half < box.max.z;
}

function walls(): WallWreck[] {
  return hazards.wrecks.filter((wreck): wreck is WallWreck => wreck.kind === 'wall');
}

function label(wreck: WallWreck): string {
  return `wall unit at ${wreck.at.x}, ${wreck.at.z}`;
}

test('the transformers keep their indices, and the cooling units come after them', () => {
  assert.ok(hazards.wrecks.length > TRANSFORMERS, 'there are wall units');
  hazards.wrecks.slice(0, TRANSFORMERS).forEach((wreck, i) => {
    assert.equal(wreck.kind, 'pole', `wreck ${i} stays a transformer`);
  });
  assert.ok(hazards.wrecks.slice(TRANSFORMERS).every((wreck) => wreck.kind === 'wall'), 'every wreck after them is a wall unit');
  const count = walls().length;
  assert.ok(count >= 8 && count <= 12, `8 to 12 wall units, got ${count}`);
});

test('the cooling units are spread over both halves of the base', () => {
  const west = walls().filter((wreck) => wreck.at.x < 0).length;
  const east = walls().filter((wreck) => wreck.at.x > 0).length;
  assert.ok(west >= 3 && east >= 3, `both halves have units, west ${west}, east ${east}`);
});

test('each cooling unit hangs from a solid wall, with its fan out and nothing on the wall', () => {
  for (const wreck of walls()) {
    const { out, wall } = wreck;
    assert.ok(out.x === 0 ? Math.abs(out.z) === 1 : Math.abs(out.x) === 1 && out.z === 0, `${label(wreck)} faces an axis`);
    assert.equal(wall.y, hazards.wrecks.find((w) => w.kind === 'wall')?.wall.y, 'every unit hangs at the same height');
    assert.ok(wall.y > WALL_LOW_Y && wall.y < WALL_HIGH_Y, `${label(wreck)} hangs in the wall band`);

    const inside = { x: wall.x - out.x * WALL_INSIDE_UNITS, y: wall.y, z: wall.z - out.z * WALL_INSIDE_UNITS };
    const behind = solids.find((box) => !box.shootThrough && box.min.y < WALL_LOW_Y && box.max.y > WALL_HIGH_Y
      && inside.x > box.min.x && inside.x < box.max.x && inside.z > box.min.z && inside.z < box.max.z);
    assert.ok(behind, `${label(wreck)} has a solid wall behind it, not a window`);

    const face = out.x === 0 ? (out.z > 0 ? behind.max.z : behind.min.z) : (out.x > 0 ? behind.max.x : behind.min.x);
    const along = out.x === 0 ? wall.z : wall.x;
    assert.ok(Math.abs(face - along) <= 1, `${label(wreck)} touches its wall face (face ${face}, unit ${along})`);
  }
});

test('nothing stands in the way of the unit or hangs over it', () => {
  for (const wreck of walls()) {
    const { out, wall } = wreck;
    const side = out.x === 0 ? 'z' : 'x';
    const outward = out.x === 0 ? out.z : out.x;
    const centreX = wall.x + out.x * HANG_OUT_UNITS;
    const centreZ = wall.z + out.z * HANG_OUT_UNITS;
    const half = { w: UNIT_WIDTH_UNITS / 2, d: UNIT_DEPTH_UNITS / 2, h: UNIT_HEIGHT_UNITS / 2 };
    const spanX = out.x === 0 ? half.w : half.d;
    const spanZ = out.x === 0 ? half.d : half.w;
    const hung = solids.filter((box) => box.max.y > wall.y - half.h && box.min.y < wall.y + half.h
      && box.max.x > centreX - spanX && box.min.x < centreX + spanX
      && box.max.z > centreZ - spanZ && box.min.z < centreZ + spanZ);
    const wallBox = solids.find((box) => box.min.y < WALL_LOW_Y && box.max.y > WALL_HIGH_Y
      && wall.x - out.x * WALL_INSIDE_UNITS > box.min.x && wall.x - out.x * WALL_INSIDE_UNITS < box.max.x
      && wall.z - out.z * WALL_INSIDE_UNITS > box.min.z && wall.z - out.z * WALL_INSIDE_UNITS < box.max.z);
    assert.deepEqual(hung.filter((box) => box !== wallBox).length, 0, `${label(wreck)} has room for its body (${side}, ${outward})`);

    const landing = wreck.at;
    assert.ok(Math.abs(Math.hypot(landing.x - wall.x, landing.z - wall.z) - LAND_OUT_UNITS) <= 1, `${label(wreck)} lands ${LAND_OUT_UNITS} out`);
    const blocked = solids.some((box) => box.max.y > 4 && box.min.y < 60 && overlapsSquare(box, landing.x, landing.z, LAND_CLEAR_UNITS));
    assert.equal(blocked, false, `${label(wreck)} has free floor where it lands`);

    const over = covers.some((box) => wall.x + out.x * 40 > box.min.x && wall.x + out.x * 40 < box.max.x
      && wall.z + out.z * 40 > box.min.z && wall.z + out.z * 40 < box.max.z);
    assert.equal(over, false, `${label(wreck)} has no roof over the spot`);

    for (const source of hazards.radiation) {
      const band = Math.abs(landing.y - source.at.y) < HOT_BAND_UNITS;
      const reach = Math.hypot(landing.x - source.at.x, landing.z - source.at.z);
      assert.ok(!band || reach >= source.radius + HOT_MARGIN_UNITS, `${label(wreck)} is away from radiation`);
    }
    for (const cask of hazards.casks) {
      assert.ok(Math.abs(cask.y) >= 50 || Math.hypot(landing.x - cask.x, landing.z - cask.z) >= 200, `${label(wreck)} is away from the drums`);
    }
  }
});

test('no cooling unit covers a sign or a door', () => {
  const half = UNIT_WIDTH_UNITS / 2;
  for (const { out, wall, ...wreck } of walls()) {
    const facesZ = out.x === 0;
    const flush = (p: { readonly x: number; readonly z: number }): boolean => Math.abs(facesZ ? p.z - wall.z : p.x - wall.x) <= WALL_FITTING_DEPTH_UNITS;
    const apart = (p: { readonly x: number; readonly z: number }): number => Math.abs(facesZ ? p.x - wall.x : p.z - wall.z);
    for (const sign of map.scenery?.signs ?? []) {
      if (Math.abs(sign.y - wall.y) > UNIT_HEIGHT_UNITS / 2 + sign.width / 2 || !flush(sign)) continue;
      assert.ok(apart(sign) >= half + sign.width / 2 + SIGN_GAP_UNITS, `the unit at ${wreck.at.x}, ${wreck.at.z} covers the sign ${sign.id}`);
    }
    for (const door of map.barriers ?? []) {
      if (Math.abs(door.y) > 1 || !flush(door)) continue;
      assert.ok(apart(door) >= half + door.width / 2, `the unit at ${wreck.at.x}, ${wreck.at.z} covers the door ${door.name}`);
    }
  }
});

test('a cooling unit lands 420 units from every other wreck', () => {
  hazards.wrecks.forEach((wreck, i) => {
    if (wreck.kind !== 'wall') return;
    hazards.wrecks.forEach((other, j) => {
      if (i === j) return;
      const distance = Math.hypot(wreck.at.x - other.at.x, wreck.at.z - other.at.z);
      assert.ok(distance >= WRECK_SPACING_UNITS, `wreck ${i} and wreck ${j} are ${distance.toFixed(1)} apart`);
    });
  });
});
