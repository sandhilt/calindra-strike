import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON, WEAPONS, weaponDef } from '@calindra-strike/shared';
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

test('every open-tube sniper has a rear lens to carry the picture, and no other gun does', () => {
  for (const def of WEAPONS) {
    const spec = renderSpec(def.id);
    const open = spec.family === 'sniper' && spec.geometry.glass !== 'coated';
    const rig = buildWeapon(def.id).rig;
    assert.equal(rig.scopeLens !== null, open, def.name);
  }
});
