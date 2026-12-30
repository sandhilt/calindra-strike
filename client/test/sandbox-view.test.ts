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

test('the room is hidden and builds nothing while the eye is far away', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  view.update(picture(3, ASLEEP, 0), 1 / 60, FAR);
  assert.equal(view.group.visible, false);
  assert.equal(count(view.group, 'sandbox-creature-body'), 0);
  view.dispose();
});

test('a near eye builds one creature per frame, so the room appears one tube at a time', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  view.update(picture(3, ASLEEP, 0), 1 / 60, NEAR);
  assert.equal(view.group.visible, true);
  assert.equal(count(view.group, 'sandbox-creature-body'), 1);
  view.update(picture(3, ASLEEP, 0.02), 1 / 60, NEAR);
  assert.equal(count(view.group, 'sandbox-creature-body'), 2);
  view.dispose();
});

test('every tube gets its creature within seventeen frames, the specimen of the reactor excluded', () => {
  const view = new SandboxView(BASE_SANDBOX, QUALITY.high);
  for (let frame = 0; frame < BASE_SANDBOX.tubes.length; frame++) view.update(picture(3, ASLEEP, frame / 60), 1 / 60, NEAR);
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
  view.dispose();
  assert.equal(view.group.parent, null);
  assert.equal(count(view.group, 'sandbox-creature-body'), 0);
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
