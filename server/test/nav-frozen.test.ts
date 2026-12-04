import { CollisionWorld, getMaps, inSiteReach, PLANT_HOLD_MARGIN_UNITS, type MapDef } from '@calindra-strike/shared';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NavGrid } from '../src/nav.ts';

const natal = getMaps().find((m: MapDef) => m.id === 'shopping-natal') as MapDef;
const nav = new NavGrid(new CollisionWorld(natal), natal);
const LOWER_ICE = 28;

function route(a: [number, number, number], b: [number, number, number]) {
  const s = nav.nearest(...a);
  const g = nav.nearest(...b);
  assert.ok(s && g);
  return nav.findPath(s!, g!);
}

describe('NavGrid on the frozen fountain', () => {
  it('puts walking nodes on the lower ice, at its top', () => {
    const onIce = nav.nodes.filter((n) => Math.abs(n.x) <= 120 && Math.abs(n.z) <= 120 && n.y === LOWER_ICE);
    assert.ok(onIce.length >= 16, `got ${onIce.length} nodes on the ice`);
  });

  it('never routes a bot through the ice: no node under its top', () => {
    const under = nav.nodes.filter((n) => Math.abs(n.x) <= 120 && Math.abs(n.z) <= 120 && n.y < LOWER_ICE);
    assert.deepEqual(under, []);
  });

  it('reaches the lower ice from the ground and from the rim', () => {
    const fromGround = route([0, 0, -480], [0, LOWER_ICE, 0]);
    assert.equal(fromGround?.at(-1)?.y, LOWER_ICE);
    const fromRing = route([-148, 36, 0], [0, LOWER_ICE, 0]);
    assert.equal(fromRing?.at(-1)?.y, LOWER_ICE);
  });

  it('walks from each ground base to a node inside the bot hold radius of every plant disc', () => {
    const sites = natal.defuseSites?.flat() ?? [];
    assert.equal(sites.length, 4);
    for (const base of natal.flagBases) {
      const start = nav.nearest(base.x, 0, base.z);
      assert.ok(start);
      const reachable = nav.reachableFrom(start);
      for (const site of sites) {
        assert.ok(reachable.some((node) => inSiteReach(site, site.radius - PLANT_HOLD_MARGIN_UNITS, node)), `disc ${site.label} at (${site.x}, ${site.z}) is out of reach`);
      }
    }
  });
});
