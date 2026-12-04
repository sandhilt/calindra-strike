import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON } from '@calindra-strike/shared';
import { buildSingleWeapon, type WeaponSkin } from '../src/game/render/weapons3d.ts';
import { coplanarFaces } from './coplanar-faces.ts';

for (const skin of ['standard', 'carrapeta'] as const satisfies readonly WeaponSkin[]) {
  test(`the Azeitadora (${skin}) has no faces of different finishes in one plane, so its muzzle does not flicker`, () => {
    const pairs = coplanarFaces(buildSingleWeapon(WEAPON.MGL, 0, skin).group);
    const named = pairs.map((p) => `${p.a.geometry.type}@${p.a.position.toArray().join(',')} / ${p.b.geometry.type}@${p.b.position.toArray().join(',')}`);
    assert.deepEqual(named, []);
  });
}
