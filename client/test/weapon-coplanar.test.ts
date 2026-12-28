import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON, type WeaponId } from '@calindra-strike/shared';
import { buildSingleWeapon, type WeaponSkin } from '../src/game/render/weapons3d.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';

/**
 * Guns whose flush parts were moved apart (the Mjölnir stock, the Corvos frame, the Faísca slide stripe and frame, the Skadi
 * stock and magazine strip, the Valquíria magazine strip, the Fenrir handguard, the Svalinn shield rims). Each showed
 * flicker in the golden skin or on the standard one. Runes and gauges pulled toward the eye (`pulled`) draw over their host, so
 * they are not flicker. The other guns still have flush faces that do not fight (Heimdall, Hel, Vidar, Draupnir: see FORK_CHANGES.md).
 */
const FIXED: readonly [string, WeaponId][] = [
  ['Mjölnir (AWP)', WEAPON.SNIPER],
  ['Corvos', WEAPON.CORVOS],
  ['Faísca P9', WEAPON.PISTOL],
  ['Skadi P90', WEAPON.SKADI],
  ['Valquíria U45', WEAPON.VALQUIRIA],
  ['Fenrir G3', WEAPON.FENRIR],
  ['Svalinn Firewall', WEAPON.SHIELD],
];

for (const skin of ['standard', 'carrapeta'] as const satisfies readonly WeaponSkin[]) {
  for (const [name, id] of FIXED) {
    test(`the ${name} (${skin}) has no flush faces of different finishes that z-fight`, () => {
      const flicker = coplanarFaces(buildSingleWeapon(id, 0, skin).group)
        .filter((hit) => !hit.pulled)
        .map((hit) => `${hit.a.name} ${hit.a.material} / ${hit.b.name} ${hit.b.material} at ${hit.at.map((v) => v.toFixed(2)).join(',')}`);
      assert.deepEqual(flicker, []);
    });
  }
}
