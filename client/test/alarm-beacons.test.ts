import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildAlarmBeacons } from '../src/game/render/alarm-beacons.ts';
import { Parts } from '../src/game/render/prop-parts.ts';
import { QUALITY } from '../src/game/render/quality.ts';

const beacons = [{ kind: 'alarmBeacon', x: 0, y: 0, z: 0 }, { kind: 'alarmBeacon', x: 100, y: -86, z: 305, yaw: Math.PI }] as const;

function rotorsOf(object: THREE.Object3D): THREE.InstancedMesh {
  const rotors = object.getObjectByName('beacon-rotors');
  assert.ok(rotors instanceof THREE.InstancedMesh);
  return rotors;
}
const poseOf = (mesh: THREE.InstancedMesh, i: number): THREE.Matrix4 => {
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(i, m);
  return m;
};

test('the beacons stand still in the calm and turn for as long as the alert lasts', () => {
  const view = buildAlarmBeacons(beacons, new Parts(), QUALITY.high);
  assert.ok(view?.setAlert);
  const rotors = rotorsOf(view.object);
  const beams = view.object.getObjectByName('beacon-beams');
  assert.ok(beams);
  const rest = poseOf(rotors, 0);
  view.update(1, 0);
  assert.deepEqual(poseOf(rotors, 0), rest);
  assert.equal(beams.visible, false);

  view.setAlert(true);
  view.update(0.2, 0);
  assert.notDeepEqual(poseOf(rotors, 0), rest);
  assert.equal(beams.visible, true);
  view.update(60, 0);
  assert.equal(beams.visible, true, 'no time limit: the danger ends it');

  view.setAlert(false);
  const stopped = poseOf(rotors, 0);
  view.update(1, 0);
  assert.deepEqual(poseOf(rotors, 0), stopped);
  assert.equal(beams.visible, false);
});

test('a bracketed beacon turns round its own lens, out from the wall, and never in step with its neighbour', () => {
  const view = buildAlarmBeacons(beacons, new Parts(), QUALITY.performance);
  assert.ok(view);
  const at = new THREE.Vector3().setFromMatrixPosition(poseOf(rotorsOf(view.object), 1));
  assert.ok(at.distanceTo(new THREE.Vector3(100, -86, 287)) < 1e-4);
  const yaw = (i: number) => new THREE.Euler().setFromRotationMatrix(poseOf(rotorsOf(view.object), i)).y;
  assert.ok(Math.abs(yaw(0) - yaw(1)) > 0.5);
});

test('the performance tier turns the reflectors without the beams, and a tier change in the alert keeps them right', () => {
  const view = buildAlarmBeacons(beacons, new Parts(), QUALITY.performance);
  assert.ok(view?.setAlert);
  view.setAlert(true);
  assert.equal(view.object.getObjectByName('beacon-beams'), undefined);
  view.setQuality(QUALITY.low);
  assert.equal(view.object.getObjectByName('beacon-beams')?.visible, true);
  view.setQuality(QUALITY.performance);
  assert.equal(view.object.getObjectByName('beacon-beams'), undefined);
});
