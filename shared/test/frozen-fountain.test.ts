import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CollisionWorld } from '../src/physics.ts';
import { STAND_EYE } from '../src/constants.ts';
import { buildShopping } from '../src/maps/shopping.ts';
import { buildShoppingNatal } from '../src/maps/shopping-natal.ts';
import { waterSurfaceAt } from '../src/maps/water.ts';
import type { Box, MapDef, MapProp } from '../src/maps/types.ts';
import { isPane, surfaceOf } from '../src/surface.ts';

/** Overlaps thinner than this (units) are faces that merely touch. */
const SLACK_UNITS = 0.5;
/** Open ground kept around a plaque's footprint (units), so nobody walks into a sign's board or post. */
const PLAQUE_CLEARANCE_UNITS = 12;
/** A bomb site or another prop this close to a plaque (units) counts as crowding it. */
const PROP_CROWD_UNITS = 60;
const BOMB_SITE_CLEARANCE_UNITS = 60;

type Plaque = Extract<MapProp, { kind: 'plaque' }>;
type Fountain = Extract<MapProp, { kind: 'fountain' }>;

const base = buildShopping();
const plain = buildShopping({ displayCar: false });
const natal = buildShoppingNatal();
const plaques = natal.props.filter((p): p is Plaque => p.kind === 'plaque' && p.text === 'frozen-fountain');
const fountains = (map: MapDef): Fountain[] => map.props.filter((p): p is Fountain => p.kind === 'fountain');

function overlapsBox(box: Box, min: readonly [number, number, number], max: readonly [number, number, number]): boolean {
  const reach = (lo: number, hi: number, lo2: number, hi2: number) => Math.min(hi, hi2) - Math.max(lo, lo2) > SLACK_UNITS;
  return reach(box.min.x, box.max.x, min[0], max[0]) && reach(box.min.y, box.max.y, min[1], max[1]) && reach(box.min.z, box.max.z, min[2], max[2]);
}

function sameBox(a: Box, b: Box): boolean {
  return a.min.x === b.min.x && a.min.y === b.min.y && a.min.z === b.min.z && a.max.x === b.max.x && a.max.y === b.max.y && a.max.z === b.max.z;
}

describe('the Christmas fountain is frozen, the Shopping one still runs', () => {
  it('only the Christmas map freezes its fountain', () => {
    assert.deepEqual(fountains(base).map((f) => f.frozen), [undefined]);
    assert.deepEqual(fountains(natal).map((f) => f.frozen), [true]);
  });

  it('both pools are ice floors on the Christmas map: solid and shot through, from the floor up to the pool top', () => {
    assert.equal(natal.boxes.filter((b) => b.mat === 'water').length, 0);
    const lower = natal.boxes.find((b) => b.mat === 'ice' && b.min.y === 0);
    const upper = natal.boxes.find((b) => b.mat === 'ice' && b.min.y === 106);
    assert.ok(lower && upper, 'a lower and an upper ice floor');
    assert.deepEqual([lower.min.x, lower.max.x, lower.min.z, lower.max.z, lower.max.y], [-136, 136, -136, 136, 28]);
    assert.deepEqual([upper.min.x, upper.max.x, upper.min.z, upper.max.z, upper.max.y], [-76, 76, -76, 76, 108]);
    for (const box of [lower, upper]) {
      assert.equal(box.solid, true, 'a player stands on it');
      assert.equal(box.shootThrough, true, 'bullets pass through it, as through the water it replaces');
      assert.equal(box.visible, true);
    }
    assert.equal(base.boxes.filter((b) => b.mat === 'water').length, 2, 'the base map keeps its running water');
  });

  it('the upper rim hangs icicles and the platform wears snow', () => {
    const icicles = natal.boxes.filter((b) => b.mat === 'ice' && b.max.y === 106 && b.min.y < 100);
    // Two faces of the platform, 17 icicles a face, each mirrored onto the opposite pair of faces.
    assert.equal(icicles.length, 68);
    assert.ok(natal.boxes.some((b) => b.mat === 'white' && b.min.y === 106 && b.max.y > 106), 'snow on the upper platform');
  });

  it('no pool is left, so nothing splashes, ripples or wets a step on the ice', () => {
    assert.equal(waterSurfaceAt(base, 0, 0, 0), 28, 'the running basin is a pool on the base map');
    for (const [x, y, z] of [[0, 0, 0], [100, 0, -90], [-120, 0, 60], [0, 107, 0], [30, 107, -30]] as const) {
      assert.equal(waterSurfaceAt(natal, x, y, z), null, `dry at (${x}, ${y}, ${z})`);
    }
  });

  it('before the rink additions, freezing adds exactly the two ice floors to the solids and changes no other solid box', () => {
    const solids = natal.boxes.slice(0, plain.boxes.length).filter((b) => b.solid);
    assert.equal(solids.filter((b) => b.mat === 'ice').length, 2);
    assert.deepEqual(solids.filter((b) => b.mat !== 'ice'), plain.boxes.filter((b) => b.solid));
  });

  it('the plant discs are the same on both Shopping maps and stay off the frozen fountain', () => {
    assert.deepEqual(natal.defuseSites, base.defuseSites);
    assert.deepEqual(natal.defuseSites, plain.defuseSites);
    const floor = natal.boxes.find((b) => b.mat === 'ice' && b.min.y === 0);
    assert.ok(floor);
    for (const site of natal.defuseSites?.flat() ?? []) {
      assert.equal(site.y, 0, 'on the atrium floor, not on the ice');
      const dx = Math.max(floor.min.x - site.x, 0, site.x - floor.max.x);
      const dz = Math.max(floor.min.z - site.z, 0, site.z - floor.max.z);
      assert.ok(Math.hypot(dx, dz) > site.radius, `site ${site.label} reaches the ice`);
    }
  });

  it('shots pass the ice as they passed the water: same hits, and the pane still rings', () => {
    const plainWorld = new CollisionWorld(plain);
    const natalWorld = new CollisionWorld(natal);
    const rays: [number, number, number, number, number, number][] = [
      [0, 10, 0, 1, 0, 0], [0, 10, 0, 0, 0, 1], [-100, 20, -100, 0, 0, 1], [0, 300, 0, 0, -1, 0], [-100, 300, 0, 0, -1, 0], [0, 150, 0, -1, -0.2, 0],
    ];
    const summary = (hit: { t: number; mat: string } | null) => (hit ? { t: hit.t, mat: hit.mat } : null);
    for (const [ox, oy, oz, dx, dy, dz] of rays) {
      const n = Math.hypot(dx, dy, dz);
      const args = [ox, oy, oz, dx / n, dy / n, dz / n, 2000] as const;
      assert.deepEqual(summary(natalWorld.trace(...args)), summary(plainWorld.trace(...args)), `ray from (${ox}, ${oy}, ${oz})`);
    }
    // Straight down through the upper pool, with nothing else pane-like between: the first pane is the pool top, as water was.
    const down = [0, 140, 0, 0, -1, 0, 400] as const;
    assert.equal(natalWorld.tracePane(...down)?.mat, 'ice');
    assert.equal(plainWorld.tracePane(...down)?.mat, 'water');
    assert.equal(natalWorld.tracePane(...down)?.t, plainWorld.tracePane(...down)?.t);
  });

  it('ice is its own surface and rings like glass rather than splashing like water', () => {
    assert.equal(surfaceOf('ice'), 'ice');
    assert.equal(isPane(surfaceOf('ice')), true);
    assert.equal(surfaceOf('water'), 'water');
  });
});

describe('the frozen fountain plaque', () => {
  it('two plaques stand on a post, one on each side, and face out to the walk round the fountain', () => {
    assert.equal(plaques.length, 2);
    assert.deepEqual(plaques.map((p) => p.text), ['frozen-fountain', 'frozen-fountain']);
    const [a, b] = plaques;
    assert.ok(b.x === -a.x && b.z === -a.z, 'the second plaque is the first one turned about the fountain');
    for (const p of plaques) {
      // The board faces local -z, which is (-sin yaw, -cos yaw) in the plane; away from the fountain is the same way from it.
      const awayFromCentre = -(Math.sin(p.yaw) * p.x + Math.cos(p.yaw) * p.z);
      assert.ok(awayFromCentre > 0, `the board at (${p.x}, ${p.z}) faces the walk, not the basin`);
    }
  });

  it('the board is in view from walking height', () => {
    assert.equal(plaques.length, 2);
    for (const p of plaques) {
      assert.ok(p.y - p.height / 2 <= STAND_EYE && p.y + p.height / 2 >= STAND_EYE, 'the eye line falls on the board');
    }
  });

  it('stands on open floor clear of every box, prop and the bomb site', () => {
    assert.equal(plaques.length, 2);
    const sites = natal.defuseSites?.flat() ?? [];
    assert.equal(sites.length, 4, 'the map has two plant discs for each team');
    for (const p of plaques) {
      const min = [p.x - p.width / 2 - PLAQUE_CLEARANCE_UNITS, 0, p.z - PLAQUE_CLEARANCE_UNITS] as const;
      const max = [p.x + p.width / 2 + PLAQUE_CLEARANCE_UNITS, p.y + p.height / 2 + PLAQUE_CLEARANCE_UNITS, p.z + PLAQUE_CLEARANCE_UNITS] as const;
      const hits = natal.boxes.filter((b) => b.visible && overlapsBox(b, min, max));
      assert.deepEqual(hits.map((b) => b.mat), [], `boxes in the way of (${p.x}, ${p.z})`);
      for (const other of natal.props) {
        if (other === p || !('x' in other) || !('z' in other)) continue;
        assert.ok(Math.hypot(other.x - p.x, other.z - p.z) > PROP_CROWD_UNITS, `${other.kind} crowds (${p.x}, ${p.z})`);
      }
      for (const site of sites) assert.ok(Math.hypot(site.x - p.x, site.z - p.z) > site.radius + BOMB_SITE_CLEARANCE_UNITS, `away from site ${site.label}`);
    }
  });
});
