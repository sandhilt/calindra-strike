import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, getMaps } from '@calindra-strike/shared';
import { NAV_SNAP_UNITS, NavGrid } from '../src/nav.ts';

describe('NavGrid.standTarget on multi-storey Base Militar', () => {
  const base = getMaps().find((m) => m.id === 'base');
  if (!base) throw new Error('base map is not registered');
  const nav = new NavGrid(new CollisionWorld(base), base);

  it('picks the asked storey instead of the storey below when a pillar blocks the closest column', () => {
    // At (0, -200, 0) the S1 pillar blocks the column directly under (0, 0), so plain nearest stops at S2 (-420).
    assert.equal(nav.nearest(0, -200, 0)?.y, -420);

    const s1 = nav.standTarget(0, -200, 0);
    assert.ok(s1?.node, 'resolves a node on S1');
    assert.equal(s1.node.y, -200);
    assert.equal(s1.moved, false);
    assert.equal(s1.requestedInShaft, false);
    assert.ok(Math.hypot(s1.node.x, s1.node.z) <= NAV_SNAP_UNITS);

    assert.equal(nav.standTarget(0, -420, 0)?.node?.y, -420);
    assert.equal(nav.standTarget(0, -640, 0)?.node?.y, -640);
  });

  it('falls back to another floor in range when the asked floor has no node within NAV_SNAP_UNITS', () => {
    const shopping = getMaps().find((m) => m.id === 'shopping');
    if (!shopping) throw new Error('shopping map is not registered');
    const shoppingNav = new NavGrid(new CollisionWorld(shopping), shopping);
    const outside = shoppingNav.standTarget(1518, 192, -1504);
    assert.ok(outside?.node);
    assert.equal(outside.node.y, 0);
  });

  it('keeps single-storey map results identical to nearest', () => {
    const office = getMaps().find((m) => m.id === 'escritorio');
    if (!office) throw new Error('escritorio map is not registered');
    const officeNav = new NavGrid(new CollisionWorld(office), office);
    for (const at of office.flagBases) {
      assert.equal(officeNav.standTarget(at.x, 0, at.z)?.node, officeNav.nearest(at.x, 0, at.z));
    }
  });
});
