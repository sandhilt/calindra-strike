import { CollisionWorld, PLAYER_RADIUS, PLANT_HOLD_MARGIN_UNITS, bombPlaces, defuseBases, getMaps, inSiteReach, modeFitsMap } from '@calindra-strike/shared';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NAV_SNAP_UNITS, NavGrid } from '../src/nav.ts';

const [forja, escritorio, shopping] = getMaps();
const navF = new NavGrid(new CollisionWorld(forja), forja);
const navE = new NavGrid(new CollisionWorld(escritorio), escritorio);
const navS = new NavGrid(new CollisionWorld(shopping), shopping);

function route(nav: NavGrid, a: [number, number, number], b: [number, number, number]) {
  const s = nav.nearest(...a);
  const g = nav.nearest(...b);
  assert.ok(s);
  assert.ok(g);
  return nav.findPath(s!, g!);
}

describe('NavGrid.floorsAt', () => {
  it('lists each floor with ground near a point, ascending, and nothing outside the map', () => {
    const floors = navF.floorsAt(0, -160);
    assert.ok(floors.includes(96), 'the anvil platform is a floor there: ' + floors);
    assert.deepEqual(floors, floors.toSorted((a, b) => a - b));
    assert.equal(new Set(floors).size, floors.length);
    assert.deepEqual(navF.floorsAt(1900, 0), []);
  });

  it('lists every level of a stack of floors', () => {
    const floors = navS.floorsAt(543.97, 862.3);
    assert.ok(floors.includes(192) && floors.includes(384), 'food court deck and Mirante: ' + floors);
  });
});

describe('NavGrid', () => {
  it('keeps a grounded walker on the floor it stands on, not the food court 192 units below', () => {
    // Mirante deck over the food court, next to the ad board at the south end of the top floor's north-east bay: the
    // column under the walker has nodes on the food court floor, and the Mirante node is one column away.
    const n = navS.nearest(543.97, 384, 862.3, 384 - 20);
    assert.ok(n);
    assert.equal(n.y, 384);
  });

  it('builds a reasonably sized graph', () => {
    assert.ok(navF.nodes.length > 3000, "Expected navF.nodes.length > 3000");
    assert.ok(navE.nodes.length > 2000, "Expected navE.nodes.length > 2000");
  });

  it('climbs the anvil stairs to the top of the center platform', () => {
    const p = route(navF, [900, 0, 300], [0, 96, -150]);
    assert.notEqual(p, null);
    assert.equal(p!.at(-1)!.y, 96);
    // no single edge rises more than a jump
    for (let i = 1; i < p!.length; i++) assert.ok(p![i].y - p![i - 1].y <= 40, "Expected p![i].y - p![i - 1].y <= 40");
  });

  it('walks through a warehouse door to the inside', () => {
    const p = route(navF, [500, 0, -600], [960, 0, -1100]);
    assert.notEqual(p, null);
    assert.equal(p!.every((n) => n.y < 1), true);
  });

  it('uses the crate jump chain to get on top of the container', () => {
    const p = route(navF, [700, 0, -300], [1040, 104, -512]);
    assert.notEqual(p, null);
    assert.equal(p!.at(-1)!.y, 104);
    assert.equal(p!.some((n) => n.y === 40 || n.y === 72), true);
  });

  it('gets down from a skydive-only perch', () => {
    const p = route(navF, [288, 232, -1312], [0, 0, -600]);
    assert.notEqual(p, null);
  });

  it('reaches the office mezzanine via its stairs', () => {
    const p = route(navE, [-200, 0, -300], [-900, 128, -940]);
    assert.notEqual(p, null);
    assert.equal(p!.at(-1)!.y, 128);
  });

  it('rides an escalator from the mall atrium up to each food court', () => {
    for (const side of [-1, 1]) {
      // the up escalator of each half is the east one in the north and the west one in the south
      const p = route(navS, [-side * 528, 0, side * 300], [-side * 528, 192, side * 860]);
      assert.notEqual(p, null);
      assert.equal(p!.at(-1)!.y, 192);
      assert.ok(p!.some((n) => n.y > 0 && n.y < 192), 'passes the escalator steps');
      for (let i = 1; i < p!.length; i++) assert.ok(p![i].y - p![i - 1].y <= 40, 'no edge rises more than a jump');
    }
  });

  it('comes back down from each food court counter by an escalator, never through the floor', () => {
    for (const r of shopping.restaurants) {
      assert.equal(navS.nearest(r.x, r.y, r.z)?.y, r.y, "the counter has a walkable node on the food court");
      for (const base of shopping.flagBases) {
        const p = route(navS, [r.x, r.y, r.z], [base.x, 0, base.z]);
        assert.notEqual(p, null);
        assert.equal(p!.at(-1)!.y, 0);
        assert.ok(p!.some((n) => n.y > 0 && n.y < 192), 'passes the escalator steps');
      }
    }
  });

  it('climbs from the food court to the Mirante and back by the stair bays, one escalator step at a time', () => {
    for (const side of [-1, 1]) {
      const up = route(navS, [-side * 1120, 192, side * 744], [-side * 1120, 384, side * 744]);
      assert.notEqual(up, null);
      assert.equal(up!.at(-1)!.y >= 384, true);
      for (let i = 1; i < up!.length; i++) assert.ok(up![i].y - up![i - 1].y <= 40, 'no edge rises more than a jump');
      assert.ok(up!.some((n) => n.y > 192 && n.y < 384), 'passes the bay escalator steps');
      const down = route(navS, [side * 1120, 384, side * 744], [side * 1120, 192, side * 744]);
      assert.notEqual(down, null);
      assert.equal(down!.at(-1)!.y, 192);
    }
  });

  it('reaches the Mirante from the base of each team without leaving the walkable floors', () => {
    for (const base of shopping.flagBases) {
      for (const side of [-1, 1]) {
        const p = route(navS, [base.x, 0, base.z], [0, 384, side * 880]);
        assert.notEqual(p, null);
        assert.equal(p!.some((n) => n.y >= 384), true);
      }
    }
  });

  it('connects both ground bases and every plant disc to each Mirante laptop home', () => {
    assert.ok(shopping.defuseBases);
    const groundStart = navS.nearest(shopping.flagBases[0].x, 0, shopping.flagBases[0].z);
    assert.ok(groundStart);
    const reachable = navS.reachableFrom(groundStart);
    const sites = shopping.defuseSites?.flat() ?? [];
    assert.equal(sites.length, 4);
    for (const site of sites) {
      const holdRadius = site.radius - PLANT_HOLD_MARGIN_UNITS;
      assert.ok(reachable.some(node => inSiteReach(site, holdRadius, node)), `the ${site.label} disc at (${site.x}, ${site.z}) has reachable walking nodes inside the bot hold radius`);
    }
    for (const base of shopping.defuseBases) {
      for (const ground of shopping.flagBases) {
        const path = route(navS, [ground.x, 0, ground.z], [base.x, base.y, base.z]);
        assert.equal(path?.at(-1)?.y, base.y);
        assert.ok(path?.some(node => node.y > 192 && node.y < 384), 'route uses a Mirante escalator');
      }
      const viaLift = route(navS, [0, 384, Math.sign(base.z) * 760], [base.x, base.y, base.z]);
      assert.equal(viaLift?.at(-1)?.y, base.y);
      assert.ok(viaLift?.every(node => node.y >= base.y), 'base is walkable directly from the top lift exit');
    }
    for (const site of sites) {
      const spot: [number, number, number] = [site.x, site.y, site.z];
      for (const home of shopping.defuseBases) {
        const base: [number, number, number] = [home.x, home.y, home.z];
        assert.equal(route(navS, base, spot)?.at(-1)?.y, site.y);
        assert.equal(route(navS, spot, base)?.at(-1)?.y, home.y);
      }
    }
  });

  it('walks from each ground base and from the other team backpack up to each Mirante backpack, ending on the Mirante', () => {
    for (const map of [shopping, getMaps().find(m => m.id === 'shopping-natal')!]) {
      assert.ok(map.ctfBases);
      const nav = map.id === shopping.id ? navS : new NavGrid(new CollisionWorld(map), map);
      map.ctfBases.forEach((target, i) => {
        const sources: [number, number, number][] = [
          ...map.flagBases.map(b => [b.x, 0, b.z] as [number, number, number]),
          [map.ctfBases![1 - i].x, map.ctfBases![1 - i].y, map.ctfBases![1 - i].z],
        ];
        for (const from of sources) {
          const path = route(nav, from, [target.x, target.y, target.z]);
          assert.notEqual(path, null, `${map.id}: no walk from ${from} to backpack ${i}`);
          assert.equal(path!.at(-1)!.y, target.y, `${map.id}: backpack ${i} is not reached on its floor`);
        }
      });
    }
  });

  it('rides the glass lift between the atrium and the Mirante, in both directions, with one lift edge each way', () => {
    for (const side of [-1, 1]) {
      for (const [from, to] of [
        [[0, 0, side * 520], [0, 384, side * 800]],
        [[0, 384, side * 760], [0, 0, side * 450]],
      ] as const) {
        const start = navS.nearest(from[0], from[1], from[2]);
        assert.ok(start);
        const p = route(navS, [...from], [...to]);
        assert.ok(p);
        const edges = p.map((n, i) => navS.edgeBetween(i === 0 ? start : p[i - 1], n));
        assert.equal(edges.filter((e) => e?.lift).length, 1, 'one ride');
      }
    }
  });

  it('never lets a walker jump or drop into or out of a shaft between floors', () => {
    const [lift] = shopping.lifts;
    for (const n of navS.nodes) {
      const inside = (x: number, z: number) => x > lift.minX && x < lift.maxX && z > lift.minZ && z < lift.maxZ;
      for (const e of n.edges) {
        const m = navS.nodes[e.to];
        if (e.lift || (!inside(n.x, n.z) && !inside(m.x, m.z))) continue;
        assert.ok(Math.abs(m.y - n.y) <= 18, 'edge ' + [n.x, n.y, n.z] + ' to ' + [m.x, m.y, m.z] + ' climbs or falls in the shaft');
      }
    }
  });

  it('walks down the candy aisle of the Américas store', () => {
    const landmark = shopping.features.find((f) => f.kind === 'landmark' && f.name === 'Américas');
    assert.ok(landmark);
    const north = landmark.z < 0;
    // The aisle runs along room x 232 at depth 216 on the bot grid; the south half is the north one turned 180 degrees.
    const aisle: [number, number, number] = north ? [landmark.x + 232, 0, shopping.bounds.minZ + 216] : [landmark.x - 232, 0, shopping.bounds.maxZ - 216];
    const p = route(navS, [0, 0, north ? -450 : 450], aisle);
    assert.notEqual(p, null);
    const end = p!.at(-1)!;
    assert.ok(Math.hypot(end.x - aisle[0], end.z - aisle[2]) < 30, 'ends in the aisle');
    assert.equal(p!.every((n) => n.y < 1), true);
  });

  it('walks into a mall store through its door', () => {
    const p = route(navS, [0, 0, -450], [-384, 0, shopping.bounds.minZ + 152]);
    assert.notEqual(p, null);
    assert.equal(p!.every((n) => n.y < 1), true);
  });
});

for (const map of getMaps().filter(map => !map.id.startsWith('shopping') && modeFitsMap('defuse', map))) {
  it('routes from each laptop home to both defending sites on ' + map.id, () => {
    const world = new CollisionWorld(map);
    const nav = map === forja ? navF : map === escritorio ? navE : new NavGrid(world, map);
    const bases = defuseBases(map, (x, z) => world.groundBelow(x, map.dropHeight, z, PLAYER_RADIUS));
    for (const attackers of [0, 1]) {
      const { home, sites } = bombPlaces(map, bases, attackers);
      assert.equal(sites.length, 2);
      const start = nav.nearest(home.x, home.y, home.z);
      assert.ok(start);
      for (const site of sites) {
        const goal = nav.nearest(site.x, site.y, site.z);
        assert.ok(goal);
        assert.ok(inSiteReach(site, site.radius - PLANT_HOLD_MARGIN_UNITS, goal));
        assert.ok(nav.findPath(start, goal), `team ${attackers} cannot walk to site ${site.label}`);
      }
    }
  });
}

describe('NavGrid.nearestOnFloor', () => {
  it('answers the floor the point stands on, not the storey above or below it', () => {
    // The Mirante deck and the food court under it, at the same column (see the walker test above).
    assert.equal(navS.nearestOnFloor(543.97, 384, 862.3)?.y, 384);
    assert.equal(navS.nearestOnFloor(543.97, 192, 862.3)?.y, 192);
  });

  it('falls back to the nearest node of any floor when the point floor has none near', () => {
    assert.deepEqual(navS.nearestOnFloor(543.97, 1000, 862.3), navS.nearest(543.97, 1000, 862.3));
  });

  it('is null where no node lies near', () => {
    assert.equal(navS.nearestOnFloor(1e6, 0, 1e6), null);
  });
});

describe('NavGrid.standTarget on the floor it is asked for', () => {
  // A Mirante boutique can stand over the food court: its ground is the 192 node under it, the 384 deck is 20-30 units off.
  for (const id of ['shopping', 'shopping-natal']) {
    const map = getMaps().find((m) => m.id === id)!;
    const nav = new NavGrid(new CollisionWorld(map), map);
    const landmarks = map.features.flatMap((f) => (f.kind === 'landmark' && f.name.endsWith('(Mirante)') ? [f] : []));

    it(`resolves every Mirante landmark of ${id} to the deck at y=384`, () => {
      assert.ok(landmarks.length > 0);
      for (const f of landmarks) assert.equal(nav.standTarget(f.x, 384, f.z)?.node?.y, 384, f.name);
    });

    it(`still answers the lower floor when that floor is asked for, on ${id}`, () => {
      for (const f of landmarks) assert.equal(nav.standTarget(f.x, 192, f.z)?.node?.y, 192, f.name);
    });
  }

  it('answers the floor below when no node of the asked floor is within reach', () => {
    // 1518,-1504 is outside the shopping walls; the nearest ground is the ground floor and no deck is within 72 units
    assert.equal(navS.standTarget(1518, 192, -1504)?.node?.y, 0);
  });
});

describe('NavGrid.goalNode and the cutoff of the asked floor', () => {
  const shoppingMap = getMaps().find((m) => m.id === 'shopping')!;
  const shoppingNav = new NavGrid(new CollisionWorld(shoppingMap), shoppingMap);
  const vulcaoMap = getMaps().find((m) => m.id === 'forja-vulcao')!;
  const vulcaoNav = new NavGrid(new CollisionWorld(vulcaoMap), vulcaoMap);

  it('a Forja Vulcão stand at y=96 answers the reachable y=72 node 69.9 units away, not the ground under it', () => {
    // the y=104 node 75.2 units away is picked first by the grid search and then cut off, so the search fell back to y=0
    const node = vulcaoNav.standTarget(-856, 96, 620)?.node;
    assert.equal(node?.y, 72);
    assert.ok(Math.hypot(node.x + 856, node.z - 620) <= NAV_SNAP_UNITS);
  });

  it('a bot goal (+4 on y) on a Mirante landmark of Shopping resolves to the deck at y=384', () => {
    const landmarks = shoppingMap.features.flatMap((f) => (f.kind === 'landmark' && f.name.endsWith('(Mirante)') ? [f] : []));
    assert.ok(landmarks.length > 0);
    for (const f of landmarks) assert.equal(shoppingNav.goalNode(f.x, 388, f.z)?.y, 384, f.name);
  });

  it('a goal at y=196 on Shopping resolves to the deck at y=192, not the ground 68 units nearer in the grid', () => {
    assert.equal(shoppingNav.goalNode(-600, 196, -600)?.y, 192);
  });

  it('a goal with no node of its floor in reach resolves to the nearest node of any floor', () => {
    assert.equal(shoppingNav.goalNode(1518, 196, -1504)?.y, 0);
  });
});
