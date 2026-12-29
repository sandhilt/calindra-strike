import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { CTF_RETURN_TICKS, TICK_MS, teamPair } from '@calindra-strike/shared';
import { FlagsView, STAND_TOP_UNITS, paintsSides } from '../src/game/render/flags.ts';

const SIDES = teamPair([8, 0]);

test('the CTF backpack rests on its stand, follows the torso, and returns to the drop point', () => {
  const base = { x: 10, y: 20, z: 30, team: 0 };
  const view = new FlagsView([base], SIDES);
  const [backpack, marker, countdown] = view.group.children;
  assert.ok(backpack instanceof THREE.Group);
  assert.ok(countdown instanceof THREE.Mesh);
  assert.equal(backpack.children.length, 3);
  const [shell] = backpack.children;
  assert.ok(shell instanceof THREE.Mesh && shell.material instanceof THREE.MeshStandardMaterial);
  assert.equal(shell.material.color.getHexString(), new THREE.Color(SIDES[0].color).getHexString());

  const back = new THREE.Group();
  back.position.set(100, 30, -50);
  back.rotation.set(-0.4, Math.PI / 2, 0);
  const carrierBack = (id: number) => id === 7 ? back : undefined;
  view.update([{ ...base, state: 'home' }], 0, carrierBack);
  assert.equal(new THREE.Box3().setFromObject(backpack).min.y, base.y + STAND_TOP_UNITS);
  assert.equal(countdown.visible, false);

  const carried = { ...base, state: 'carried', carrier: 7 } as const;
  view.update([carried], 0, carrierBack);
  assert.equal(backpack.parent, back);
  assert.ok(backpack.position.z > 0);
  assert.deepEqual(view.position(0)?.toArray(), back.localToWorld(backpack.position.clone()).toArray());
  assert.equal(marker.visible, true);

  view.update([carried], 0, () => undefined);
  assert.equal(backpack.visible, false);

  const drop = { ...base, x: 70, y: 40, z: 90, state: 'dropped', returnAt: CTF_RETURN_TICKS * TICK_MS } as const;
  view.update([drop], drop.returnAt / 2, carrierBack);
  assert.equal(backpack.parent, view.group);
  assert.equal(backpack.visible, true);
  assert.deepEqual(view.position(0)?.toArray(), [70, 40, 90]);
  assert.equal(countdown.visible, true);
  assert.equal(countdown.scale.x, 0.5);

  view.update([carried], 0, carrierBack);
  let disposed = false;
  shell.geometry.addEventListener('dispose', () => { disposed = true; });
  view.dispose();
  assert.equal(back.children.length, 0);
  assert.equal(disposed, true);
});

test('the chest harness follows the live carrier and detaches on drop', () => {
  const base = { x: 0, y: 0, z: 0, team: 0 };
  const view = new FlagsView([base], SIDES);
  const back = new THREE.Group();
  const carrierBack = () => back;
  view.update([{ ...base, state: 'home' }], 0, carrierBack);
  assert.equal(back.children.length, 0);

  const carried = { ...base, state: 'carried', carrier: 7 } as const;
  view.update([carried], 0, carrierBack);
  const harness = back.getObjectByName('backpack-harness');
  assert.ok(harness instanceof THREE.Mesh);
  assert.equal(harness.parent, back);
  assert.equal(harness.visible, true);
  assert.equal(back.clone().getObjectByName(harness.name)?.visible, false);

  view.update([carried], 0, () => undefined);
  assert.equal(harness.parent, null);
  view.update([carried], 0, carrierBack);
  view.update([{ ...base, state: 'dropped', returnAt: TICK_MS }], 0, carrierBack);
  assert.equal(harness.parent, null);

  let disposed = false;
  harness.geometry.addEventListener('dispose', () => { disposed = true; });
  view.dispose();
  assert.equal(disposed, true);
});

test('a new match with other realms repaints the backpacks, and the old view is stale', () => {
  const base = { x: 10, y: 20, z: 30, team: 0 };
  const next = teamPair([2, 6]);
  const view = new FlagsView([base, { ...base, team: 1 }], SIDES);
  assert.equal(paintsSides(view.colors, SIDES), true);
  assert.equal(paintsSides(view.colors, next), false);
  const rebuilt = new FlagsView([base, { ...base, team: 1 }], next);
  assert.deepEqual([...rebuilt.colors], [next[0].color, next[1].color]);
  assert.equal(paintsSides(rebuilt.colors, next), true);
});
