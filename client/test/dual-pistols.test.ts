import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON, WEAPONS } from '@calindra-strike/shared';
import { firingPistol, pistolPlacement, secondPistolReloadTick, DUAL_RELOAD_LAG_TICKS } from '../src/game/render/dual-pistols.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';
import { buildWeapon } from '../src/game/render/weapons3d.ts';
import { buildWeaponIconModel } from '../src/game/render/weapon-icons.ts';

test('each shot alternates hands, starting on the right', () => {
  assert.deepEqual(Array.from({ length: 6 }, (_, shot) => firingPistol(shot)), [0, 1, 0, 1, 0, 1]);
});

test('only the off-hand pistol is offset and mirrored', () => {
  assert.deepEqual(pistolPlacement(0, [-16, 2, 3]), { offset: [0, 0, 0], mirrorX: 1 });
  assert.deepEqual(pistolPlacement(1, [-16, 2, 3]), { offset: [-16, 2, 3], mirrorX: -1 });
});

test('the second reload lags through the exchange and catches up during the rack', () => {
  assert.equal(secondPistolReloadTick(0, 40, 60), -DUAL_RELOAD_LAG_TICKS);
  assert.equal(secondPistolReloadTick(40, 40, 60), 40 - DUAL_RELOAD_LAG_TICKS);
  assert.equal(secondPistolReloadTick(50, 40, 60), 50 - DUAL_RELOAD_LAG_TICKS / 2);
  assert.equal(secondPistolReloadTick(60, 40, 60), 60);
});

test('Corvos alone specify two pistols with independent rigs in each skin', () => {
  for (const def of WEAPONS) {
    const spec = renderSpec(def.id);
    if (def.id !== WEAPON.CORVOS) {
      assert.equal(Object.hasOwn(spec, 'dual'), false, def.key);
      assert.equal(buildWeapon(def.id).pistols, undefined, def.key);
      continue;
    }
    for (const skin of ['standard', 'carrapeta', 'toy'] as const) {
      const model = buildWeapon(def.id, 0, skin);
      assert.ok(spec.dual && model.pistols);
      const [right, left] = model.pistols;
      assert.deepEqual(model.group.children, [right.group, left.group]);
      assert.deepEqual(left.group.position.toArray(), spec.dual.leftOffset);
      assert.equal(left.group.scale.x, -1);
      assert.notEqual(right.rig.muzzle, left.rig.muzzle);
      assert.notEqual(right.rig.magazine, left.rig.magazine);
      assert.notEqual(right.rig.bolt, left.rig.bolt);
    }
  }
  assert.equal(buildWeaponIconModel(WEAPON.CORVOS).model.pistols, undefined);
});
