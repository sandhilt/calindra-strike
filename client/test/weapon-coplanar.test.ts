import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { WEAPON, type WeaponId } from '@calindra-strike/shared';
import { buildSingleWeapon, type WeaponSkin } from '../src/game/render/weapons3d.ts';
import { coplanarFaces, type CoplanarHit } from '../src/debug/coplanar-faces.ts';

/**
 * Planes closer than this (units) are ordered by the depth buffer at the viewmodel's distance (near 0.5, a gun 40 units away:
 * about 0.0002 per step). Faces that lie closer than this, or exactly on one plane, fight; a gap of 0.01 or more does not.
 */
const DEPTH_RESOLUTION_UNITS = 0.001;

/** Whether a face of `hit` can be seen: its outward probe point is not inside another part of the gun. */
function exposed(hit: CoplanarHit, parts: readonly { mesh: THREE.Mesh; box: THREE.Box3 }[]): boolean {
  const a = parts.find((p) => p.mesh === hit.a.mesh)!;
  const b = parts.find((p) => p.mesh === hit.b.mesh)!;
  // The shared face: the axis where both parts end on the same side of the contact point.
  const axes = (['x', 'y', 'z'] as const).map((k, i) => ({ k, i, side: 0 as 1 | -1 | 0 }));
  for (const axis of axes) {
    if (Math.abs(a.box.max[axis.k] - b.box.max[axis.k]) < 1e-3 && Math.abs(a.box.max[axis.k] - hit.at[axis.i]) < 0.5) axis.side = 1;
    if (Math.abs(a.box.min[axis.k] - b.box.min[axis.k]) < 1e-3 && Math.abs(a.box.min[axis.k] - hit.at[axis.i]) < 0.5) axis.side = -1;
  }
  const face = axes.find((axis) => axis.side !== 0);
  if (!face) return true;
  const probe = new THREE.Vector3(...hit.at);
  probe[face.k] += face.side * 0.02;
  return !parts.some((p) => p !== a && p !== b && p.box.containsPoint(probe));
}

/** The flush faces of a gun that fight and can be seen. */
function visibleFlush(id: WeaponId, skin: WeaponSkin): string[] {
  const group = buildSingleWeapon(id, 0, skin).group;
  group.updateMatrixWorld(true);
  const parts: { mesh: THREE.Mesh; box: THREE.Box3 }[] = [];
  group.traverse((o) => { if (o instanceof THREE.Mesh) parts.push({ mesh: o, box: new THREE.Box3().setFromObject(o) }); });
  return coplanarFaces(group)
    .filter((hit) => !hit.pulled && hit.distance < DEPTH_RESOLUTION_UNITS && exposed(hit, parts))
    .map((hit) => `${hit.a.name} ${hit.a.material} / ${hit.b.name} ${hit.b.material} at ${hit.at.map((v) => v.toFixed(2)).join(',')}`);
}

/**
 * Guns whose flush parts were moved apart, or whose hidden flush faces need no move: the Mjölnir, Corvos, Faísca, Skadi,
 * Valquíria, Fenrir, Svalinn, Hel, Vidar, Heimdall (its flat top meets the receiver inside it) and Draupnir (its drum rims stand
 * clear of the bore caps). Runes and gauges pulled toward the eye (`pulled`) draw over their host, so they are not flicker.
 * The Draupnir's other near-coplanar pairs lie 0.01 to 0.02 apart, beyond the depth resolution above.
 */
const FIXED: readonly [string, WeaponId][] = [
  ['Mjölnir (AWP)', WEAPON.SNIPER],
  ['Corvos', WEAPON.CORVOS],
  ['Faísca P9', WEAPON.PISTOL],
  ['Skadi P90', WEAPON.SKADI],
  ['Valquíria U45', WEAPON.VALQUIRIA],
  ['Fenrir G3', WEAPON.FENRIR],
  ['Svalinn Firewall', WEAPON.SHIELD],
  ['Hel TMP', WEAPON.HEL],
  ['Vidar AUG', WEAPON.VIDAR],
  ['Heimdall M4', WEAPON.HEIMDALL],
  ['Sleipnir 12', WEAPON.SLEIPNIR],
  ['Draupnir .44', WEAPON.DRAUPNIR],
];

for (const skin of ['standard', 'carrapeta'] as const satisfies readonly WeaponSkin[]) {
  for (const [name, id] of FIXED) {
    test(`the ${name} (${skin}) has no visible flush faces of different finishes that z-fight`, () => {
      assert.deepEqual(visibleFlush(id, skin), []);
    });
  }
}
