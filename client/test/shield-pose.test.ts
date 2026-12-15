import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON } from '@calindra-strike/shared';
import { Euler, PerspectiveCamera, Vector3 } from 'three';
import { raisedShieldPose, SHIELD_WINDOW_CENTRE } from '../src/game/render/shield-pose.ts';
import { placementFor } from '../src/game/render/weapon-placement.ts';

test('the raised shield window projects onto the crosshair', () => {
  const pose = raisedShieldPose(placementFor(WEAPON.SHIELD));
  const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 100);
  const window = new Vector3(...SHIELD_WINDOW_CENTRE)
    .multiplyScalar(pose.scale)
    .applyEuler(new Euler(...pose.rotation))
    .add(new Vector3(...pose.position))
    .project(camera);
  assert.ok(Math.hypot(window.x, window.y) < 0.001);
  assert.ok(Math.abs(window.z) < 1, 'pane lies inside the camera frustum');
});
