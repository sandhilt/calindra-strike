import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBase } from '../src/maps/base/index.ts';
import {
  BASE_SCENERY,
  type BaseLampArea,
  type BaseSignKind,
  type BaseVehicleKind,
} from '../src/maps/base/scenery.ts';
import type { Box } from '../src/maps/types.ts';

const map = buildBase();
const allSolids = map.boxes.filter((b) => b.solid);
const visibleSolids = map.boxes.filter((b) => b.solid && b.mat !== 'clip');

function pointInside(x: number, y: number, z: number, box: Box): boolean {
  return x > box.min.x && x < box.max.x && y > box.min.y && y < box.max.y && z > box.min.z && z < box.max.z;
}

test('every vehicle stands squarely over an existing solid box of the map within a few units', () => {
  assert.equal(BASE_SCENERY.vehicles.length, 14, 'seven mirrored vehicle pairs on the base');

  const kinds = new Set<BaseVehicleKind>(BASE_SCENERY.vehicles.map((v) => v.kind));
  assert.deepEqual([...kinds].sort(), ['jeep', 'tank', 'truck']);

  const matchedBoxes = new Set<Box>();
  for (const v of BASE_SCENERY.vehicles) {
    const match = visibleSolids.find((b) => {
      const cx = (b.min.x + b.max.x) / 2;
      const cz = (b.min.z + b.max.z) / 2;
      const w = b.max.x - b.min.x;
      const h = b.max.y - b.min.y;
      const d = b.max.z - b.min.z;
      return (
        Math.abs(cx - v.x) < 1
        && Math.abs(cz - v.z) < 1
        && Math.abs(b.min.y - v.y) < 0.5
        && Math.abs(w - v.footprint.width) <= 4
        && Math.abs(d - v.footprint.depth) <= 4
        && Math.abs(h - v.footprint.height) <= 4
      );
    });
    assert.ok(match, `vehicle ${v.id} at (${v.x}, ${v.y}, ${v.z}) matches a solid cover box`);
    assert.equal(matchedBoxes.has(match), false, `vehicle ${v.id} does not share its solid box with another vehicle`);
    matchedBoxes.add(match);
  }
});

test('every sign hangs on a solid wall face, none sits inside a solid, and all six categories appear on both halves', () => {
  const kinds = new Set<BaseSignKind>(BASE_SCENERY.signs.map((s) => s.kind));
  assert.deepEqual(
    [...kinds].sort(),
    ['biohazard', 'dog', 'minefield', 'radiation', 'restricted', 'shock'],
  );

  // Mirror symmetry: every sign on half 0 has a mirrored twin at (-x, y, -z).
  const halfCount = BASE_SCENERY.signs.length / 2;
  assert.equal(Number.isInteger(halfCount), true);
  for (let i = 0; i < halfCount; i++) {
    const a = BASE_SCENERY.signs[i];
    const b = BASE_SCENERY.signs[i + halfCount];
    assert.ok(Math.abs(a.x + b.x) < 1e-6 && Math.abs(a.z + b.z) < 1e-6 && a.y === b.y, `sign ${a.id} mirrors ${b.id}`);
  }

  const { maxX, maxZ } = map.bounds;
  for (const s of BASE_SCENERY.signs) {
    if (s.onStakes) {
      assert.ok(Math.abs(s.x) > maxX || Math.abs(s.z) > maxZ, `sign ${s.id} stands outside the walls`);
      continue;
    }
    const nx = Math.round(Math.sin(s.yaw));
    const nz = Math.round(Math.cos(s.yaw));
    assert.equal(Math.abs(nx) + Math.abs(nz), 1, `sign ${s.id} aligns with an orthogonal wall face`);

    const tx = nz;
    const tz = -nx;
    const halfW = s.width / 2;
    const halfH = (s.width * 0.75) / 2;

    for (const u of [-0.95, 0, 0.95]) {
      for (const v of [-0.95, 0, 0.95]) {
        const px = s.x + tx * halfW * u;
        const py = s.y + halfH * v;
        const pz = s.z + tz * halfW * u;

        const inside = allSolids.find((b) => pointInside(px, py, pz, b));
        assert.equal(inside, undefined, `sign ${s.id} sample (${px.toFixed(1)}, ${py.toFixed(1)}, ${pz.toFixed(1)}) is outside solids`);

        // Must have a solid wall directly behind the sign face within 0.5..5 units along (-nx, -nz).
        let nearest = Infinity;
        for (const b of visibleSolids) {
          if (py < b.min.y - 0.01 || py > b.max.y + 0.01) continue;
          if (nx !== 0) {
            if (pz < b.min.z - 0.01 || pz > b.max.z + 0.01) continue;
            const face = nx > 0 ? b.max.x : b.min.x;
            const dist = (px - face) * nx;
            if (dist >= 0 && dist < nearest) nearest = dist;
          } else {
            if (px < b.min.x - 0.01 || px > b.max.x + 0.01) continue;
            const face = nz > 0 ? b.max.z : b.min.z;
            const dist = (pz - face) * nz;
            if (dist >= 0 && dist < nearest) nearest = dist;
          }
        }
        assert.ok(
          nearest >= 0.5 && nearest <= 5,
          `sign ${s.id} (${s.title}) hangs flush against a wall face (gap=${nearest.toFixed(2)})`,
        );
      }
    }
  }

  // No two signs overlap on the same wall face.
  for (let i = 0; i < BASE_SCENERY.signs.length; i++) {
    const a = BASE_SCENERY.signs[i];
    for (let j = i + 1; j < BASE_SCENERY.signs.length; j++) {
      const b = BASE_SCENERY.signs[j];
      if (Math.abs(a.yaw - b.yaw) > 0.01) continue;
      if (Math.abs(a.y - b.y) >= ((a.width + b.width) * 0.75) / 2) continue;
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(dist >= (a.width + b.width) / 2, `signs ${a.id} and ${b.id} do not overlap (dist=${dist.toFixed(1)})`);
    }
  }
});

test('every ceiling lamp hangs under a solid ceiling, clear of all solids, across every zone', () => {
  const areas = new Set<BaseLampArea>(BASE_SCENERY.lamps.map((l) => l.area));
  assert.deepEqual([...areas].sort(), ['corridor', 'mine', 'room', 'underground', 'vent']);

  // Both corridors and mine include flickering/failing lamps, and blackout red emergency lamps exist.
  assert.ok(BASE_SCENERY.lamps.some((l) => l.area === 'corridor' && l.flicker !== 'steady'));
  assert.ok(BASE_SCENERY.lamps.some((l) => l.area === 'mine' && l.flicker !== 'steady'));
  assert.ok(BASE_SCENERY.lamps.some((l) => l.emergency === 'red'));
  assert.ok(BASE_SCENERY.lamps.some((l) => l.emergency === 'off'));

  for (const l of BASE_SCENERY.lamps) {
    const halfW = l.width / 2;
    const halfD = l.depth / 2;
    const samples: readonly (readonly [number, number])[] = [
      [l.x, l.z],
      [l.x - halfW, l.z - halfD],
      [l.x + halfW, l.z - halfD],
      [l.x - halfW, l.z + halfD],
      [l.x + halfW, l.z + halfD],
    ];

    for (const [px, pz] of samples) {
      const inside = allSolids.find((b) => pointInside(px, l.y, pz, b));
      assert.equal(inside, undefined, `lamp ${l.id} sample (${px.toFixed(1)}, ${l.y}, ${pz.toFixed(1)}) is outside solids`);

      let ceilingGap = Infinity;
      for (const b of visibleSolids) {
        if (px < b.min.x || px > b.max.x || pz < b.min.z || pz > b.max.z) continue;
        if (b.min.y >= l.y) ceilingGap = Math.min(ceilingGap, b.min.y - l.y);
      }
      assert.ok(
        ceilingGap >= 0.5 && ceilingGap <= 14,
        `lamp ${l.id} sits under a solid ceiling (gap=${ceilingGap.toFixed(2)})`,
      );
    }
  }
});

test('the dog broken cage stands on S4 floor, under S4 ceiling, and clear of other visible geometry', () => {
  const { cage } = BASE_SCENERY;
  assert.equal(cage.y, -860, 'cage stands on S4 floor');

  // Verify solid floor directly under the cage and solid ceiling directly above it.
  const floor = visibleSolids.find(
    (b) => cage.x >= b.min.x && cage.x <= b.max.x && cage.z >= b.min.z && cage.z <= b.max.z && Math.abs(b.max.y - cage.y) < 0.5,
  );
  assert.ok(floor, 'solid S4 floor sits under the cage');

  const ceiling = visibleSolids.find(
    (b) => cage.x >= b.min.x && cage.x <= b.max.x && cage.z >= b.min.z && cage.z <= b.max.z && b.min.y >= cage.y + cage.height,
  );
  assert.ok(ceiling, 'solid S4 ceiling sits above the cage');

  const footprintClear = visibleSolids.filter((box) => box.visible).every(
    (b) =>
      b.max.x <= cage.x - cage.halfExtent
      || b.min.x >= cage.x + cage.halfExtent
      || b.max.z <= cage.z - cage.halfExtent
      || b.min.z >= cage.z + cage.halfExtent
      || b.max.y <= cage.y + 0.1
      || b.min.y >= cage.y + cage.height - 0.1,
  );
  assert.equal(footprintClear, true, 'cage volume intersects no visible map solid');
});
