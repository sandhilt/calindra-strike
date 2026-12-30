import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { WEAPON, type LootSpot } from '@calindra-strike/shared';
import { LootView } from '../src/game/render/loot.ts';

const SPOT: LootSpot = { id: 1, x: 0, y: 0, z: 0, w: WEAPON.RIFLE };
const LIME = 'a5fa00';
const BLOOD_RED = 'e0141c';

/** The ring and the strap of the one bag a view shows: the paint the map's accent takes. */
function bagPaint(view: LootView): { ring: string; strap: string } {
  view.sync([SPOT]);
  const [root] = view.group.children as THREE.Group[];
  const [lift, ring] = root.children as [THREE.Group, THREE.Mesh];
  const strap = lift.children[1] as THREE.Mesh;
  return {
    ring: (ring.material as THREE.MeshBasicMaterial).color.getHexString(),
    strap: (strap.material as THREE.MeshStandardMaterial).color.getHexString(),
  };
}

test('a loot bag without an accent keeps the lime ring and strap of the base maps', () => {
  assert.deepEqual(bagPaint(new LootView()), { ring: LIME, strap: LIME });
});

test('a loot bag on a map with an accent paints its ring and strap in the accent', () => {
  assert.deepEqual(bagPaint(new LootView('#' + BLOOD_RED)), { ring: BLOOD_RED, strap: BLOOD_RED });
});
