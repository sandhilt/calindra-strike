import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON, WEAPONS, ZOOM_SENSITIVITY_RATIO, weaponDef } from '@calindra-strike/shared';
import { csToVertical, verticalToCs } from '../src/game/render/ads-view.ts';
import { adsView, flyAim, flyShieldUp } from '../src/debug/scenario-ads.ts';

/** The explorer's own field of view, the vertical twin of the 90° CS default. */
const BASE = csToVertical(90);

test('the field of view conversions are each other\'s way back', () => {
  for (const cs of [60, 90, 110]) assert.ok(Math.abs(verticalToCs(csToVertical(cs)) - cs) < 1e-9);
  assert.ok(Math.abs(csToVertical(90) - 73.74) < 0.01);
});

test('a hip-fired gun keeps the explorer\'s own view, with no overlay and the gun on show', () => {
  const view = adsView(weaponDef(WEAPON.RIFLE), { zoom: 0, aiming: false, blend: 0 }, BASE);
  assert.equal(view.fov, BASE);
  assert.equal(view.overlay, 'none');
  assert.equal(view.sensitivity, 1);
  assert.equal(view.hidden, false);
});

test('an aimed gun narrows the view to its own ADS field and slows the mouse by the same share', () => {
  const def = weaponDef(WEAPON.RIFLE);
  const view = adsView(def, { zoom: 0, aiming: true, blend: 1 }, BASE);
  assert.ok(def.ads);
  assert.ok(Math.abs(view.fov - csToVertical(def.ads.fov)) < 1e-9);
  assert.ok(view.fov < BASE);
  assert.ok(Math.abs(view.sensitivity - Math.min(1, (def.ads.fov / 90) * ZOOM_SENSITIVITY_RATIO)) < 1e-9);
  assert.equal(view.overlay, 'none');
  assert.equal(view.hidden, false);
});

test('a weapon never widens the view: a narrow explorer field of view stays', () => {
  const narrow = csToVertical(30);
  assert.equal(adsView(weaponDef(WEAPON.RIFLE), { zoom: 0, aiming: true, blend: 1 }, narrow).fov, narrow);
});

test('a raised scope takes its zoom level, draws the scope and hides the gun behind it', () => {
  const def = weaponDef(WEAPON.SNIPER);
  const first = adsView(def, { zoom: 1, aiming: false, blend: 0 }, BASE);
  assert.ok(Math.abs(first.fov - csToVertical(def.zoomFov[0])) < 1e-9);
  assert.equal(first.overlay, 'awp');
  assert.equal(first.hidden, true);
  assert.ok(Math.abs(first.sensitivity - (def.zoomFov[0] / 90) * ZOOM_SENSITIVITY_RATIO) < 1e-9);
  const second = adsView(def, { zoom: 2, aiming: false, blend: 0 }, BASE);
  assert.ok(second.fov < first.fov);
  assert.ok(second.sensitivity < first.sensitivity);
});

test('flying, the aim button alone aims, and a scoped gun opens its first level only', () => {
  const rifle = weaponDef(WEAPON.RIFLE);
  assert.deepEqual(flyAim(rifle, true, 0.5), { zoom: 0, aiming: true, blend: 0.5 });
  assert.deepEqual(flyAim(rifle, false, 0), { zoom: 0, aiming: false, blend: 0 });
  const sniper = weaponDef(WEAPON.SNIPER);
  assert.deepEqual(flyAim(sniper, true, 1), { zoom: 1, aiming: false, blend: 1 });
  assert.deepEqual(flyAim(sniper, false, 0), { zoom: 0, aiming: false, blend: 0 });
});

test('flying, a gun with no sights ignores the button and the shield goes up with it', () => {
  const hammer = weaponDef(WEAPON.HAMMER);
  assert.deepEqual(flyAim(hammer, true, 0), { zoom: 0, aiming: false, blend: 0 });
  assert.equal(flyShieldUp(hammer, true), false);
  const shield = weaponDef(WEAPON.SHIELD);
  assert.equal(flyAim(shield, true, 0).aiming, false);
  assert.equal(flyShieldUp(shield, true), true);
  assert.equal(flyShieldUp(shield, false), false);
});

test('every weapon answers the aim button with a view it can hold, at the narrowest and widest hip view', () => {
  for (const base of [BASE, csToVertical(40), csToVertical(110)]) for (const def of WEAPONS) for (let zoom = 0; zoom <= def.zoomFov.length; zoom++) {
    const view = adsView(def, { zoom, aiming: zoom === 0 && def.ads !== undefined, blend: 1 }, base);
    assert.ok(view.fov > 0 && view.fov <= base + 1e-9, `${def.tag} field of view`);
    assert.equal(view.hidden, view.overlay !== 'none', `${def.tag} gun behind the scope`);
    assert.ok(view.sensitivity > 0 && view.sensitivity <= 1, `${def.tag} mouse scale`);
  }
});
