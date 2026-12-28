import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON } from '@calindra-strike/shared';
import { ENGRAVED_RUNE_NAME, buildSingleWeapon, type WeaponSkin } from '../src/game/render/weapons3d.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';

for (const skin of ['standard', 'carrapeta'] as const satisfies readonly WeaponSkin[]) {
  test(`the Azeitadora (${skin}) has no faces of different finishes in one plane, so its muzzle does not flicker`, () => {
    // An engraved rune lies flush on its face by design: its material is pulled toward the eye in depth, so it draws over the host (weapons3d.ts).
    const pairs = coplanarFaces(buildSingleWeapon(WEAPON.MGL, 0, skin).group).filter((p) => p.a.name !== ENGRAVED_RUNE_NAME && p.b.name !== ENGRAVED_RUNE_NAME);
    const named = pairs.map((p) => `${p.a.mesh.geometry.type}@${p.a.mesh.position.toArray().join(',')} / ${p.b.mesh.geometry.type}@${p.b.mesh.position.toArray().join(',')}`);
    assert.deepEqual(named, []);
  });
}
