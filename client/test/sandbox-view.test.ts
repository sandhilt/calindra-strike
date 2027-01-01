import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BASE_SANDBOX } from '../../shared/src/maps/base/sandbox.ts';
import type { SandboxState } from '@calindra-strike/shared';
import { QUALITY } from '../src/game/render/quality.ts';
import { SandboxView, type SandboxPicture } from '../src/game/render/sandbox-view.ts';
import { installFakeDocument } from './fake-document.ts';

installFakeDocument();

const NEAR = { x: -1240, y: BASE_SANDBOX.room.y + 60, z: 0 };
const FAR = { x: 0, y: 0, z: 0 };
const ASLEEP: SandboxState = { kind: 'asleep' };

function picture(specimen: number, sandbox: SandboxState, seconds: number): SandboxPicture {
  return { specimen, sandbox, seconds };
}

function count(root: THREE.Object3D, name: string): number {
  let n = 0;
  root.traverse((object) => {
    if (object.name === name) n++;
  });
  return n;
}

/** Stands near the sleeping room until every creature that is coming has been built. */
function settle(view: SandboxView, specimen: number): void {
  for (let step = 0; step < 2 * BASE_SANDBOX.tubes.length; step++) view.update(picture(specimen, ASLEEP, step / 10), 0.1, NEAR);
}

test('the room is hidden and builds nothing while the eye is far away', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  view.update(picture(3, ASLEEP, 0), 1 / 60, FAR);
  assert.equal(view.group.visible, false);
  assert.equal(count(view.group, 'sandbox-creature-body'), 0);
  view.dispose();
});

test('a near eye builds one creature every tenth of a second, so no two long frames touch', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  view.update(picture(3, ASLEEP, 0), 1 / 60, NEAR);
  assert.equal(view.group.visible, true);
  assert.equal(count(view.group, 'sandbox-creature-body'), 1);
  for (let frame = 1; frame <= 6; frame++) view.update(picture(3, ASLEEP, frame / 60), 1 / 60, NEAR);
  assert.equal(count(view.group, 'sandbox-creature-body'), 1);
  for (let frame = 7; frame <= 8; frame++) view.update(picture(3, ASLEEP, frame / 60), 1 / 60, NEAR);
  assert.equal(count(view.group, 'sandbox-creature-body'), 2);
  view.update(picture(3, ASLEEP, 1), 0.12, NEAR);
  assert.equal(count(view.group, 'sandbox-creature-body'), 2, 'a slow machine still rests after a build');
  view.update(picture(3, ASLEEP, 1.2), 0.12, NEAR);
  assert.equal(count(view.group, 'sandbox-creature-body'), 3);
  view.dispose();
});

test('every tube gets its creature within three seconds, the specimen of the reactor excluded', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  for (let frame = 0; frame < 180; frame++) view.update(picture(3, ASLEEP, frame / 60), 1 / 60, NEAR);
  assert.equal(count(view.group, 'sandbox-creature-body'), BASE_SANDBOX.tubes.length);
  view.dispose();
});

test('a far eye releases the creatures after 30 seconds, and a near one builds them again', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  view.update(picture(3, ASLEEP, 0), 1 / 60, NEAR);
  view.update(picture(3, ASLEEP, 0), 31, FAR);
  assert.equal(count(view.group, 'sandbox-creature-body'), 0);
  view.update(picture(3, ASLEEP, 40), 1 / 60, NEAR);
  assert.equal(count(view.group, 'sandbox-creature-body'), 1);
  view.dispose();
});

test('the mist is built on the high and low tiers only, and removed when the tier turns it off', () => {
  const high = new SandboxView(BASE_SANDBOX, QUALITY.high);
  assert.ok(count(high.group, 'sandbox-mist') > 0);
  high.setQuality(QUALITY.performance);
  assert.equal(count(high.group, 'sandbox-mist'), 0);
  high.dispose();
  const performance = new SandboxView(BASE_SANDBOX, QUALITY.performance);
  assert.equal(count(performance.group, 'sandbox-mist'), 0);
  performance.dispose();
});

test('dispose takes the room off the scene and drops its creatures', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  view.update(picture(3, ASLEEP, 0), 1 / 60, NEAR);
  const creature = view.group.getObjectByName('sandbox-creature');
  assert.ok(creature instanceof THREE.SkinnedMesh);
  let skeletonDisposals = 0;
  const disposeSkeleton = creature.skeleton.dispose.bind(creature.skeleton);
  creature.skeleton.dispose = () => { skeletonDisposals++; disposeSkeleton(); };
  view.dispose();
  assert.equal(view.group.parent, null);
  assert.equal(count(view.group, 'sandbox-creature-body'), 0);
  assert.equal(skeletonDisposals, 1);
});

test('a stirring creature keeps its tube lamp lit: only the lamp tube shows its ring', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  const state: SandboxState = { kind: 'game', player: 1, lamp: 4, stirring: 4, hits: 0, misses: 0 };
  view.update(picture(3, state, 0), 1 / 60, NEAR);
  const rings: boolean[] = [];
  view.group.traverse((object) => {
    if (object.name === 'sandbox-lamp-ring') rings.push(object.visible);
  });
  assert.equal(rings.filter(Boolean).length, 1);
  assert.equal(rings[4], true);
  view.dispose();
});

/** Names of the meshes the room shows. */
function drawn(view: SandboxView): Set<string> {
  const names = new Set<string>();
  view.group.traverse((object) => names.add(object.name));
  return names;
}

test('a round with nobody dead shows a clean room: no puddle, no trail, no broken glass and no scratch', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  const mess = ['sandbox-puddle', 'sandbox-slime', 'sandbox-slime-trail', 'sandbox-broken-glass', 'sandbox-scratch'];
  view.update(picture(3, ASLEEP, 0), 1 / 60, NEAR);
  for (const name of mess) assert.ok(drawn(view).has(name), name);
  view.update(picture(2, ASLEEP, 0), 1 / 60, FAR);
  assert.ok(drawn(view).has('sandbox-puddle'), 'nothing is built while nobody is near');
  view.update(picture(2, ASLEEP, 0), 1 / 60, NEAR);
  for (const name of mess) assert.ok(!drawn(view).has(name), name);
  view.update(picture(3, ASLEEP, 0), 1 / 60, NEAR);
  for (const name of mess) assert.ok(drawn(view).has(name), `${name} is back`);
  view.dispose();
});

test('in a clean round every creature floats and wakes', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  settle(view, 2);
  const rest = BASE_SANDBOX.tubes.map((_, tube) => bodyBox(view, tube));
  for (let frame = 0; frame < 90; frame++) view.update(picture(2, { kind: 'awake', left: 100 }, frame / 30), 1 / 30, NEAR);
  BASE_SANDBOX.tubes.forEach((_, tube) => {
    const box = bodyBox(view, tube);
    assert.ok(box.min.y > BASE_SANDBOX.room.y + 6, `tube ${tube} touches the bottom`);
    assert.notDeepEqual(box, rest[tube], `tube ${tube} moves`);
  });
  view.dispose();
});

test('sleeping creatures advance at the same quarter speed when a tier skips their pose', () => {
  const high = new SandboxView(BASE_SANDBOX, QUALITY.high);
  const performance = new SandboxView(BASE_SANDBOX, QUALITY.performance);
  for (let frame = 0; frame < 90; frame++) {
    const seconds = frame / 30;
    high.update(picture(3, ASLEEP, seconds), 1 / 30, NEAR);
    performance.update(picture(3, ASLEEP, seconds), 1 / 30, NEAR);
  }
  for (let tube = 0; tube < 13; tube++) {
    const readPhase = (view: SandboxView) => {
      const room = (view as unknown as { room: { sleepers: ({ phase: number; idle: number } | null)[] } }).room;
      const sleeper = room.sleepers[tube];
      assert.ok(sleeper);
      return sleeper.phase + sleeper.idle * 0.25;
    };
    assert.ok(Math.abs(readPhase(high) - readPhase(performance)) < 1e-8, `tube ${tube}`);
  }
  high.dispose();
  performance.dispose();
});

test('a new reactor specimen resets the room wake to the new round state', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  for (let frame = 0; frame < 30; frame++) view.update(picture(3, { kind: 'awake', left: 100 }, frame / 60), 1 / 60, NEAR);
  const room = (view as unknown as { room: { wake: number[] } }).room;
  assert.ok(room.wake.some((wake) => wake > 0.9));
  view.update(picture(4, ASLEEP, 0.5), 1 / 60, NEAR);
  assert.ok(room.wake.every((wake) => wake === 0));
  view.dispose();
});

/** The box a creature fills in the room as it is posed now. */
function bodyBox(view: SandboxView, tube: number): THREE.Box3 {
  view.group.updateMatrixWorld(true);
  const body = view.group.getObjectByName(`sandbox-tube-${tube}`);
  assert.ok(body);
  const mesh = body.getObjectByName('sandbox-creature');
  assert.ok(mesh instanceof THREE.SkinnedMesh);
  mesh.skeleton.update();
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = 0; i < mesh.geometry.getAttribute('position').count; i += 3) box.expandByPoint(mesh.localToWorld(mesh.getVertexPosition(i, v)));
  return box;
}

test('the living float in their liquid off the bottom, and the dead lie still on the low side of a tube on the floor', () => {
  const { room, tubes } = BASE_SANDBOX;
  for (const drawn of [0, 9]) {
    const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
    const states: SandboxState[] = [ASLEEP, { kind: 'awake', left: 100 }];
    settle(view, drawn);
    const rest = tubes.map((_, tube) => bodyBox(view, tube));
    for (const state of states) for (let frame = 0; frame < 90; frame++) view.update(picture(drawn, state, frame / 30), 1 / 30, NEAR);
    tubes.forEach((tube, index) => {
      const box = bodyBox(view, index);
      if (!tube.lying) return assert.ok(box.min.y > room.y + 6, `tube ${index} touches the bottom: ${box.min.y - room.y}`);
      assert.deepEqual(box, rest[index], 'a dead one never moves');
      assert.ok(box.min.y - room.y < 14, `tube ${index} hovers: ${box.min.y - room.y}`);
    });
    view.dispose();
  }
});
