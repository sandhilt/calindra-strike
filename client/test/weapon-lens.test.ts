import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON, type WeaponId } from '@calindra-strike/shared';
import * as THREE from 'three';
import { buildWeapon } from '../src/game/render/weapons3d.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';

/** The tint of every see-through lens a gun carries, in build order. */
function lensColours(id: WeaponId): string[] {
  const glass: string[] = [];
  buildWeapon(id).group.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshPhysicalMaterial) glass.push(o.material.color.getHexString());
  });
  return glass;
}

const DEEP_GREEN = '1f7a40';
const RINGED_GREEN = '2f9a55';

test('each precision gun names its scope glass, alternating deep and ringed after the AWP', () => {
  const glass = [WEAPON.SNIPER, WEAPON.ULLR, WEAPON.FENRIR, WEAPON.SURTR].map((id) => {
    const spec = renderSpec(id);
    assert.ok(spec.family === 'sniper');
    return spec.geometry.glass;
  });
  assert.deepEqual(glass, ['green', 'green-ringed', 'green', 'green-ringed']);
});

test('both lenses of a precision scope are its green glass', () => {
  assert.deepEqual(lensColours(WEAPON.SNIPER), [DEEP_GREEN, DEEP_GREEN]);
  assert.deepEqual(lensColours(WEAPON.ULLR), [RINGED_GREEN, RINGED_GREEN]);
  assert.deepEqual(lensColours(WEAPON.FENRIR), [DEEP_GREEN, DEEP_GREEN]);
  assert.deepEqual(lensColours(WEAPON.SURTR), [RINGED_GREEN, RINGED_GREEN]);
});

test('the rifles with a scope keep the dark blue-green coated glass', () => {
  for (const id of [WEAPON.VIDAR, WEAPON.ODIN]) assert.deepEqual(lensColours(id), ['1d3a46', '1d3a46']);
});

test('a green scope is an open tube: nothing opaque closes the bore', () => {
  const group = buildWeapon(WEAPON.SNIPER).group;
  group.updateMatrixWorld(true);
  const spec = renderSpec(WEAPON.SNIPER);
  assert.ok(spec.family === 'sniper');
  const [, length, y, z] = spec.geometry.optic;
  const opaque: THREE.Mesh[] = [];
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshPhysicalMaterial)) opaque.push(o);
  });
  // A ray down the axis of the scope, from behind it, hits nothing opaque between the two collars.
  const ray = new THREE.Raycaster(new THREE.Vector3(0, y, z + length), new THREE.Vector3(0, 0, -1));
  const inBore = ray.intersectObjects(opaque, false).filter((hit) => Math.abs(hit.point.z - z) <= length / 2 + 1);
  assert.deepEqual(inBore.map((hit) => hit.point.z), []);
});
