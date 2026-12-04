import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON, WEAPONS, weaponDef } from '@calindra-strike/shared';
import { Box3, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { AMMO_PIP_FILL_SHARE, AMMO_PIP_WIDTH_UNITS, ammoPipCount, ammoPipSpan, litAmmoPips } from '../src/game/render/ammo-pips.ts';
import { ammoPipsOf, hasAmmoPips, renderSpec } from '../src/game/render/weapon-render-spec.ts';
import { AMMO_PIPS_NAME, AMMO_TRACK_NAME, RED_DOT_MATERIAL, RETICLE_MATERIAL, buildSingleWeapon, showAmmoPips, type WeaponSkin } from '../src/game/render/weapons3d.ts';

/** Bounds are compared with this slack (model units). */
const BOUNDS_TOLERANCE_UNITS = 0.01;
/** How far above a pip's top face the coverage probe stands (model units). */
const PROBE_LIFT_UNITS = 0.02;
/** The lime of the standard finish; a gilded pip is never this colour. */
const LIME_HEX = 'a5fa00';
/** Indices of one box (BoxGeometry has 36). */
const BOX_INDICES = 36;

interface Part { mesh: Mesh; box: Box3; indicator: boolean }

/** Every visible mesh of a built gun, with its bounds. Sight reticles and the lit red dot are not part of the picture. */
function parts(root: Object3D): Part[] {
  root.updateMatrixWorld(true);
  const found: Part[] = [];
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || mesh.material === RETICLE_MATERIAL || mesh.material === RED_DOT_MATERIAL) return;
    for (let up: Object3D | null = mesh; up; up = up.parent) if (!up.visible) return;
    const indicator = mesh.name === AMMO_PIPS_NAME || mesh.name === AMMO_TRACK_NAME;
    found.push({ mesh, box: new Box3().setFromObject(mesh, true), indicator });
  });
  return found;
}

function buildWith(id: (typeof WEAPONS)[number]['id'], skin: WeaponSkin = 'standard') {
  const model = buildSingleWeapon(id, 0, skin);
  return { model, drawn: parts(model.group) };
}

for (const def of WEAPONS) {
  const expected = hasAmmoPips(def.id);

  test(`${def.tag} ${expected ? 'shows' : 'has no'} ammo indicator on its rig`, () => {
    const { model } = buildWith(def.id);
    assert.equal(model.rig.ammo !== null, expected);
  });

  if (!expected) continue;

  test(`${def.tag}'s indicator is one lit mesh, one pip per round up to the maximum`, () => {
    const { model, drawn } = buildWith(def.id);
    const ammo = model.rig.ammo;
    assert.ok(ammo);
    const lit = drawn.filter(({ mesh }) => mesh.name === AMMO_PIPS_NAME);
    assert.equal(lit.length, 1, 'the lit pips are one merged mesh');
    assert.equal(ammo.mesh, lit[0].mesh);
    assert.equal(ammo.count, ammoPipCount(weaponDef(def.id).mag));
    assert.equal(ammo.mesh.geometry.getIndex()?.count, ammo.count * ammo.indicesPerPip);
    assert.equal(ammo.indicesPerPip, BOX_INDICES);
    assert.equal(drawn.filter(({ mesh }) => mesh.name === AMMO_TRACK_NAME).length, 1, 'one dark track under them');
  });

  test(`${def.tag}'s indicator lies inside the gun's bounds, so it does not grow them`, () => {
    const { drawn } = buildWith(def.id);
    const bounds = new Box3();
    for (const { box, indicator } of drawn) if (!indicator) bounds.union(box);
    for (const { box, indicator } of drawn) {
      if (!indicator) continue;
      assert.ok(box.min.x >= bounds.min.x - BOUNDS_TOLERANCE_UNITS && box.max.x <= bounds.max.x + BOUNDS_TOLERANCE_UNITS, `${def.tag}: indicator outside the bounds in x`);
      assert.ok(box.min.y >= bounds.min.y - BOUNDS_TOLERANCE_UNITS && box.max.y <= bounds.max.y + BOUNDS_TOLERANCE_UNITS, `${def.tag}: indicator outside the bounds in y`);
      assert.ok(box.min.z >= bounds.min.z - BOUNDS_TOLERANCE_UNITS && box.max.z <= bounds.max.z + BOUNDS_TOLERANCE_UNITS, `${def.tag}: indicator outside the bounds in z`);
    }
  });

  test(`${def.tag}'s pips are not covered by another part on their top face`, () => {
    const { model, drawn } = buildWith(def.id);
    const mount = ammoPipsOf(renderSpec(def.id));
    assert.ok(mount);
    const hosts = drawn.filter(({ indicator }) => !indicator);
    const count = model.rig.ammo?.count ?? 0;
    const litWidth = AMMO_PIP_WIDTH_UNITS * AMMO_PIP_FILL_SHARE;
    for (let index = 0; index < count; index++) {
      const span = ammoPipSpan(index, count, mount.length);
      const top = mount.y + PROBE_LIFT_UNITS;
      for (const dx of [-0.4, 0, 0.4]) for (const dz of [-0.4, 0, 0.4]) {
        const probe = new Vector3(mount.x + dx * litWidth, top, mount.z + span.centre + dz * span.size);
        const cover = hosts.find(({ box }) => box.containsPoint(probe));
        assert.ok(!cover, `${def.tag}: pip ${index} at z ${probe.z.toFixed(2)} is covered by a part at y[${cover?.box.min.y.toFixed(2)},${cover?.box.max.y.toFixed(2)}] z[${cover?.box.min.z.toFixed(2)},${cover?.box.max.z.toFixed(2)}]`);
      }
    }
  });

  test(`${def.tag}'s indicator shows the rounds left, one pip per share of the magazine`, () => {
    const { model } = buildWith(def.id);
    const ammo = model.rig.ammo;
    assert.ok(ammo);
    const capacity = weaponDef(def.id).mag;
    for (let mag = 0; mag <= capacity; mag++) {
      showAmmoPips(ammo, { mag, capacity });
      const lit = litAmmoPips(mag, capacity, ammo.count);
      assert.equal(ammo.lit, lit);
      assert.equal(ammo.mesh.geometry.drawRange.count, lit * ammo.indicesPerPip, `${def.tag} at ${mag} rounds`);
    }
    showAmmoPips(ammo, { mag: capacity, capacity });
    assert.equal(ammo.mesh.geometry.drawRange.count, ammo.count * ammo.indicesPerPip, 'a full magazine lights all pips again');
  });

  test(`${def.tag}'s indicator is gold on the Carrapeta skin, not lime`, () => {
    const { model } = buildWith(def.id, 'carrapeta');
    const material = model.rig.ammo?.mesh.material as MeshStandardMaterial;
    assert.notEqual(material.color.getHexString(), LIME_HEX);
  });
}

test('the indicator is on the top face and the left edge, the side the shooter sees first', () => {
  for (const def of WEAPONS.filter((d) => hasAmmoPips(d.id))) {
    const mount = ammoPipsOf(renderSpec(def.id));
    assert.ok(mount, def.tag);
    assert.ok(mount.x < 0, `${def.tag}: indicator on the right of the gun`);
    assert.ok(mount.length > 0, def.tag);
  }
});

test('the Azeitadora, the hammer, the shield and the Draupnir keep their own rounds display', () => {
  for (const id of [WEAPON.MGL, WEAPON.HAMMER, WEAPON.SHIELD, WEAPON.DRAUPNIR]) assert.equal(hasAmmoPips(id), false, String(id));
});
