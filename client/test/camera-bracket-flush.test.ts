import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CAMERA_ARM_UNITS } from '@calindra-strike/shared';
import { buildProps } from '../src/game/render/props.ts';
import { QUALITY } from '../src/game/render/quality.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';

test('a security camera bracket does not share the face of the wall it hangs on', () => {
  // The wall stands with its face at the bracket's arm end, where the plate used to lie flush with it and flicker.
  const view = buildProps([{ kind: 'securityCamera', x: 0, y: 0, z: 0, yaw: 0, sweep: 1 }], () => undefined, QUALITY.high);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(80, 80, 40), new THREE.MeshStandardMaterial({ color: 0xd8d4cc }));
  wall.position.z = CAMERA_ARM_UNITS + 20;
  const scene = new THREE.Group();
  scene.add(view.group, wall);
  scene.updateMatrixWorld(true);
  assert.deepEqual(coplanarFaces(scene).filter((hit) => !hit.pulled), []);
});
