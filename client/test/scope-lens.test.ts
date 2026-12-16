import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WEAPON, WEAPONS, weaponDef, type WeaponId } from '@calindra-strike/shared';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';
import { lensDueOnFrame, scopeLensFov } from '../src/game/render/scope-lens.ts';
import { buildWeapon } from '../src/game/render/weapons3d.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';

test('only the high and low tiers draw the scope camera, and performance builds no target', () => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].scopeLens.pixels > 0), ['high', 'low']);
  assert.equal(QUALITY.performance.scopeLens.pixels, 0);
});

test('low draws a smaller picture, and less often, than high', () => {
  assert.ok(QUALITY.low.scopeLens.pixels < QUALITY.high.scopeLens.pixels);
  assert.ok(QUALITY.low.scopeLens.everyFrames > QUALITY.high.scopeLens.everyFrames);
});

test('the lens redraws on every nth frame of its tier and never on performance', () => {
  const frames = (tier: keyof typeof QUALITY) => Array.from({ length: 6 }, (_, f) => lensDueOnFrame(QUALITY[tier].scopeLens, f));
  assert.deepEqual(frames('high'), [true, true, true, true, true, true]);
  assert.deepEqual(frames('low'), [true, false, true, false, true, false]);
  assert.deepEqual(frames('performance'), [false, false, false, false, false, false]);
});

test('a scope narrows the lens view: more zoom, smaller vertical field', () => {
  const awp = weaponDef(WEAPON.SNIPER).zoomFov[0];
  assert.ok(awp > 0);
  assert.ok(scopeLensFov(awp) < scopeLensFov(90));
  assert.ok(scopeLensFov(10) < scopeLensFov(awp));
  // 90 degrees across a 4:3 frame is about 73.7 degrees tall.
  assert.ok(Math.abs(scopeLensFov(90) - 73.74) < 0.01);
});

test('every gun with a scope has a rear lens to carry the picture, the rifle scopes too, and no other gun does', () => {
  for (const def of WEAPONS) {
    const spec = renderSpec(def.id);
    const open = spec.family === 'sniper' || (spec.family === 'rifle' && typeof spec.geometry.optic === 'object' && spec.geometry.optic.kind === 'scope');
    const rig = buildWeapon(def.id).rig;
    assert.equal(rig.scopeLens !== null, open, def.name);
  }
});

test('the rear lens shows its picture upright and unmirrored, as the shooter sees it', () => {
  const lens = buildWeapon(WEAPON.SNIPER).rig.scopeLens;
  assert.ok(lens);
  lens.updateMatrix();
  const position = lens.geometry.getAttribute('position');
  const uv = lens.geometry.getAttribute('uv');
  const point = new THREE.Vector3();
  let radius = 0;
  for (let i = 0; i < position.count; i++) radius = Math.max(radius, Math.abs(position.getX(i)), Math.abs(position.getZ(i)));
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(lens.matrix).sub(lens.position);
    assert.ok(Math.abs(uv.getX(i) - (point.x / (2 * radius) + 0.5)) < 1e-6, 'u follows the gun to the right');
    assert.ok(Math.abs(uv.getY(i) - (point.y / (2 * radius) + 0.5)) < 1e-6, 'v follows the gun up');
  }
});

test('the Vidar AUG and the Odin SG show the live picture in their scopes', () => {
  for (const id of [WEAPON.VIDAR, WEAPON.ODIN]) assert.ok(buildWeapon(id).rig.scopeLens, String(id));
});

test('the rifle scopes tint their picture greener than the clear sniper glass, after their old solid lens', () => {
  const tint = (id: number) => new THREE.Color(buildWeapon(id as WeaponId).rig.scopeTint);
  const rifle = tint(WEAPON.VIDAR);
  const sniper = tint(WEAPON.SNIPER);
  assert.ok(rifle.g > rifle.r && rifle.g > rifle.b, 'the AUG picture leans green');
  assert.ok(rifle.g - rifle.r > sniper.g - sniper.r, 'greener than the sniper glass');
  assert.ok(rifle.g > 0.6, 'still bright enough to see through');
});
