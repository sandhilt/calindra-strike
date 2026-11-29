import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, PLAYER_RADIUS, ctfBases, getMaps } from '@calindra-strike/shared';
import { STAND_TOP_UNITS, buildStand } from '../src/game/render/flags.ts';

/** Matches the stand footprint radius in render/flags.ts (foot and cradle, with a margin). */
const FOOT_RADIUS_UNITS = 16;
const SAMPLES = 16;
const FLOOR_TOLERANCE_UNITS = 1;
const BAG_TOP_MARGIN_UNITS = 32;
const FLOOR_PROBE_UNITS = 1;

test('every map that plays CTF has a stand that sits on the floor and clears the solids around its base', () => {
  let checked = 0;
  for (const map of getMaps()) {
    const collision = new CollisionWorld(map);
    assert.equal(map.flagBases.length, 2, `${map.id}: CTF needs two bases`);
    ctfBases(map, (x, z) => collision.groundBelow(x, map.dropHeight, z, PLAYER_RADIUS)).forEach((base, team) => {
      const ground = base.y;
      // Read from just above the base: the canopy over the Mirante is far above it.
      const floor = collision.groundBelow(base.x, base.y + FLOOR_PROBE_UNITS, base.z, PLAYER_RADIUS);
      assert.ok(Number.isFinite(ground) && ground >= 0, `${map.id} team ${team}: no floor under the base`);
      assert.equal(floor, ground, `${map.id} team ${team}: the floor under the base is not its height`);
      const where = `${map.id} team ${team}`;

      for (let i = 0; i <= SAMPLES; i++) {
        const angle = (i / SAMPLES) * Math.PI * 2;
        const r = i === SAMPLES ? 0 : FOOT_RADIUS_UNITS * 0.8;
        const x = base.x + Math.cos(angle) * r;
        const z = base.z + Math.sin(angle) * r;
        const floor = collision.groundBelow(x, base.y + FLOOR_PROBE_UNITS, z, 0);
        assert.ok(Math.abs(floor - ground) <= FLOOR_TOLERANCE_UNITS, `${where}: foot point (${x.toFixed(0)}, ${z.toFixed(0)}) stands on ${floor} not ${ground}`);
      }

      for (const box of map.boxes) {
        if (!box.solid) continue;
        checked++;
        const overlapsX = base.x + FOOT_RADIUS_UNITS > box.min.x && base.x - FOOT_RADIUS_UNITS < box.max.x;
        const overlapsZ = base.z + FOOT_RADIUS_UNITS > box.min.z && base.z - FOOT_RADIUS_UNITS < box.max.z;
        // The home backpack reaches about 27 units above its cradle, so a ceiling anywhere up to the bag's top counts.
        const reachesStand = box.max.y > ground + FLOOR_TOLERANCE_UNITS && box.min.y < ground + STAND_TOP_UNITS + BAG_TOP_MARGIN_UNITS;
        assert.ok(!(overlapsX && overlapsZ && reachesStand), `${where}: solid box ${JSON.stringify([box.min, box.max])} clips the stand`);
      }
    });
  }
  assert.ok(checked > 100, `only ${checked} solid boxes were checked`);
});

test('the stand is one merged mesh of vertex-coloured parts, built from local ground origin', () => {
  const geometry = buildStand('#ff0000');
  assert.ok(geometry);
  const box = geometry.boundingBox ?? (geometry.computeBoundingBox(), geometry.boundingBox);
  assert.ok(box);
  assert.equal(Math.round(box.min.y), 0);
  assert.ok(box.max.y >= STAND_TOP_UNITS && box.max.y <= STAND_TOP_UNITS + 6);
  assert.ok(geometry.getAttribute('color'));
  geometry.dispose();
});
