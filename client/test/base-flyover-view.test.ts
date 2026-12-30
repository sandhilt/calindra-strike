import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FlyoverView } from '../src/game/render/base-helicopter.ts';

test('each flying aircraft sits on its path and heads along it; a pass that is not flying hides', () => {
  const view = new FlyoverView();
  const jet = view.group.getObjectByName('flyover-jet');
  const heli = view.group.getObjectByName('flyover-heli');
  assert.ok(jet && heli);
  assert.equal(jet.visible, false);
  view.update({ jet: { u: 1000, height: 960, yaw: 0 }, heli: null }, 0.1);
  assert.equal(jet.visible, true);
  assert.equal(heli.visible, false);
  assert.ok(Math.abs(jet.position.x - 1000) < 1e-9 && Math.abs(jet.position.z) < 1e-9);
  assert.equal(jet.position.y, 960);
  view.update({ jet: null, heli: { u: -500, height: 660, yaw: Math.PI / 2 } }, 0.1);
  assert.equal(jet.visible, false);
  assert.equal(heli.visible, true);
  assert.ok(Math.abs(heli.position.x) < 1e-9 && Math.abs(heli.position.z + 500) < 1e-9, 'a helicopter at yaw a quarter turn flies along -z');
  view.dispose();
  view.dispose();
  assert.equal(view.group.parent, null);
});
