import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON } from '@calindra-strike/shared';
import { Box3, BoxGeometry, Mesh, Object3D, Quaternion, type Group } from 'three';
import { ENGRAVED_RUNE_NAME, buildSingleWeapon, type WeaponSkin } from '../src/game/render/weapons3d.ts';

const FACE_TOLERANCE_UNITS = 0.02;

const inside = (node: Object3D, ancestor: Object3D): boolean => {
  for (let up: Object3D | null = node; up; up = up.parent) if (up === ancestor) return true;
  return false;
};

/** The rune is flush on a face only if that face is flat and axis aligned, and the part does not move: the drum is round and turns with every shot. */
for (const skin of ['standard', 'carrapeta'] as const satisfies readonly WeaponSkin[]) {
  test(`the Azeitadora (${skin}) rune lies on a flat, fixed face and not on the turning drum`, () => {
    const { group, rig } = buildSingleWeapon(WEAPON.MGL, 0, skin);
    assert.ok(rig.drum);
    group.updateMatrixWorld(true);
    const meshes: Mesh[] = [];
    group.traverse((node) => { if ((node as Mesh).isMesh) meshes.push(node as Mesh); });
    const runes = meshes.filter((m) => m.name === ENGRAVED_RUNE_NAME);
    assert.ok(runes.length >= 2);
    for (const rune of runes) {
      const box = new Box3().setFromObject(rune, true);
      const side = Math.sign(box.min.x + box.max.x);
      const outer = side === 1 ? box.max.x : box.min.x;
      const hosts = meshes.filter((m) => {
        if (m === rune || m.name === ENGRAVED_RUNE_NAME || !(m.geometry instanceof BoxGeometry)) return false;
        const host = new Box3().setFromObject(m, true);
        const face = side === 1 ? host.max.x : host.min.x;
        return Math.abs(face - outer) <= FACE_TOLERANCE_UNITS
          && box.min.y >= host.min.y && box.max.y <= host.max.y
          && box.min.z >= host.min.z && box.max.z <= host.max.z;
      });
      assert.ok(hosts.length > 0, 'no box face carries the whole rune');
      for (const host of hosts) {
        assert.equal(inside(host, rig.drum.group), false, 'the rune sits on a part of the turning drum');
        const turn = host.getWorldQuaternion(new Quaternion());
        assert.ok(Math.abs(Math.abs(turn.w) - 1) < 1e-6, 'the face it sits on is tilted');
      }
    }
  });
}
