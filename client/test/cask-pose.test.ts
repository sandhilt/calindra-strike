import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CASK_DRUMS, DRUM_SOLID, BASE_FURNITURE, type FurniturePlace } from '../../shared/src/maps/base/furniture.ts';
import { STANDING_FURNITURE } from '../src/game/render/base-furniture.ts';
import { caskPose } from '../src/game/render/cask-pose.ts';

const [RADIUS, HEIGHT] = DRUM_SOLID;
const drum: FurniturePlace = { kind: 'rad', x: 120, y: -640, z: -35, yaw: 0.7, seed: 0 };

/** Points on the rim at the base and at the top of the body, moved by the pose. */
function bodyPoints(pose: { position: THREE.Vector3; quaternion: THREE.Quaternion }): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  const steps = 720;
  for (let k = 0; k < steps; k++) {
    const angle = (k / steps) * Math.PI * 2;
    for (const y of [0, HEIGHT]) {
      points.push(new THREE.Vector3(RADIUS * Math.cos(angle), y, RADIUS * Math.sin(angle))
        .applyQuaternion(pose.quaternion).add(pose.position));
    }
  }
  return points;
}

test('an upright cask stands on its own spot with the drum yaw', () => {
  const pose = caskPose(drum, 2.4, 0);
  assert.ok(pose.position.distanceTo(new THREE.Vector3(drum.x, drum.y, drum.z)) < 1e-9);
  const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), drum.yaw);
  assert.ok(pose.quaternion.angleTo(yaw) < 1e-9);
});

test('a tipped cask lies on the floor over its own spot, whichever way it falls', () => {
  for (const fallAngle of [0, 1.1, 2.4, 4]) {
    const pose = caskPose(drum, fallAngle, 1);
    const lowest = Math.min(...bodyPoints(pose).map((point) => point.y));
    assert.ok(Math.abs(lowest - drum.y) < 1e-3, 'lowest rim on the floor, fall ' + fallAngle);
    const centre = new THREE.Vector3(0, HEIGHT / 2, 0).applyQuaternion(pose.quaternion).add(pose.position);
    assert.ok(Math.hypot(centre.x - drum.x, centre.z - drum.z) < 1e-6, 'centre over the spot, fall ' + fallAngle);
    assert.ok(Math.abs(centre.y - (drum.y + RADIUS)) < 1e-6, 'centre one radius up, fall ' + fallAngle);
    const axis = new THREE.Vector3(0, HEIGHT, 0).applyQuaternion(pose.quaternion);
    assert.ok(Math.abs(axis.y) < 1e-6, 'the body lies flat, fall ' + fallAngle);
  }
});

test('the furniture view leaves out every cask drum and keeps the other drums', () => {
  const standing = new Set(STANDING_FURNITURE);
  for (const cask of CASK_DRUMS) assert.ok(!standing.has(cask), 'cask drum not drawn standing');
  assert.equal(STANDING_FURNITURE.length, BASE_FURNITURE.length - CASK_DRUMS.length);
});
