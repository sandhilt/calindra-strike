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

  it('reaches a lower-ice node inside the bot plant hold radius from the ground and rim', () => {
    const site = natal.defuseSite;
    assert.ok(site);
    assert.equal(site.y, LOWER_ICE);
    assert.ok(natal.defuseSiteRadius);
    const holdRadius = natal.defuseSiteRadius - PLANT_HOLD_MARGIN_UNITS;
    const fromGround = route([0, 0, -480], [site.x, site.y, site.z]);
    const plantNode = fromGround?.at(-1);
    assert.ok(plantNode);
    assert.equal(plantNode.y, LOWER_ICE);
    assert.ok(inSiteReach(site, holdRadius, plantNode));
    const fromRing = route([-148, 36, 0], [site.x, site.y, site.z]);
    assert.equal(fromRing?.at(-1)?.y, LOWER_ICE);
  });
});
