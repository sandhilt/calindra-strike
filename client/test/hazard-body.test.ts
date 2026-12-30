import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { BodyHazard } from '@calindra-strike/shared';
import { HazardBodyLook } from '../src/game/render/hazard-body.ts';

const body = (over: Partial<BodyHazard>): BodyHazard => ({ id: 1, dose: 0, cold: 0, air: 0, ice: 0, stun: 0, slow: 0, ...over });

const iceShown = (root: THREE.Object3D): boolean => root.children.some((c) => c instanceof THREE.Mesh && c.visible);

test('a frozen zombie is boxed in ice, and the ice melts when the freeze is over', () => {
  const root = new THREE.Group();
  const look = new HazardBodyLook(root);
  look.update(body({ ice: 40 }), 1, 0);
  assert.equal(iceShown(root), true);
  look.update(body({ ice: 0 }), 1.1, 0);
  assert.equal(iceShown(root), false);
  look.update(undefined, 1.2, 0);
  assert.equal(iceShown(root), false);
  look.dispose();
});

test('a shocked zombie or soldier trembles, and a figure with no shock stands still', () => {
  const root = new THREE.Group();
  const look = new HazardBodyLook(root);
  let trembled = false;
  for (let i = 0; i < 20; i++) {
    look.update(body({ stun: 30 }), i * 0.01, 0.5);
    if (root.rotation.z !== 0) trembled = true;
  }
  assert.equal(trembled, true);
  look.update(body({ slow: 20 }), 0.2, 0.5);
  assert.notEqual(root.rotation.z, 0);
  look.update(body({}), 0.3, 0.5);
  assert.equal(root.rotation.z, 0);
  look.dispose();
});
