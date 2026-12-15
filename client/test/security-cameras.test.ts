import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CAMERA_LIGHT_HOLD_SECONDS, TICK_RATE, cameraHeading, type MapProp } from '@calindra-strike/shared';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';
import { buildProps } from '../src/game/render/props.ts';

type Camera = Extract<MapProp, { kind: 'securityCamera' }>;

/** Looking along +z from (0, 150, 0), sweeping a full radian either side. */
const camera: Camera = { kind: 'securityCamera', x: 0, y: 150, z: 0, yaw: Math.PI, sweep: 1 };
const OPEN = () => true;
const WALLED = () => false;
/** A person 300 units ahead of the camera's resting heading. */
const ahead = [{ x: 0, y: 0, z: 300 }];
const TICKS_PER_SECOND = TICK_RATE;

function build(tier: keyof typeof QUALITY) {
  const view = buildProps([camera], () => undefined, QUALITY[tier]);
  const meshes: THREE.InstancedMesh[] = [];
  view.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) meshes.push(o); });
  const [bodies, light] = meshes;
  assert.ok(bodies && light, 'a body mesh and a light mesh');
  const lit = () => {
    const c = new THREE.Color();
    light.getColorAt(0, c);
    return c.r > 0.5;
  };
  const yawOf = () => {
    const m = new THREE.Matrix4();
    bodies.getMatrixAt(0, m);
    return new THREE.Euler().setFromRotationMatrix(m, 'YXZ').y;
  };
  return { view, lit, yawOf, meshes };
}

test('a camera is two instanced meshes: housings and lights', () => {
  assert.equal(build('high').meshes.length, 2);
});

test('the light is dark until a person stands in view with no wall between', () => {
  const { view, lit } = build('high');
  view.update(0.016, 0);
  assert.equal(lit(), false);
  // aim the sweep where the person stands: the resting heading is +z, so find a tick near it
  const seconds = [...Array(1600).keys()].map((i) => i / 100).find((t) => Math.abs(cameraHeading(camera, t) - camera.yaw) < 0.05) ?? 0;
  const at = Math.round(seconds * TICKS_PER_SECOND);
  view.update(0.016, at);
  view.watch(ahead, WALLED);
  view.update(0.016, at);
  assert.equal(lit(), false, 'a wall in the way keeps it dark');
  view.watch(ahead, OPEN);
  view.update(0.016, at);
  assert.equal(lit(), true);
});

test('the light comes on in the frame it is seen, with no second update', () => {
  const { view, lit } = build('high');
  const seconds = [...Array(1600).keys()].map((i) => i / 100).find((t) => Math.abs(cameraHeading(camera, t) - camera.yaw) < 0.05) ?? 0;
  const at = Math.round(seconds * TICKS_PER_SECOND);
  view.update(0.016, at);
  view.watch(ahead, OPEN);
  assert.equal(lit(), true);
});

test('only the tiers that move the cameras ask to be fed people', () => {
  const watching = QUALITY_TIERS.filter((tier) => build(tier).view.watching());
  assert.deepEqual(watching, QUALITY_TIERS.filter((tier) => QUALITY[tier].ambientMotion));
  assert.equal(buildProps([], () => undefined, QUALITY.high).watching(), false, 'a map with no cameras asks for nothing');
});

test('the light holds for a moment after the person leaves, then goes dark', () => {
  const { view, lit } = build('high');
  const seconds = [...Array(1600).keys()].map((i) => i / 100).find((t) => Math.abs(cameraHeading(camera, t) - camera.yaw) < 0.05) ?? 0;
  const at = Math.round(seconds * TICKS_PER_SECOND);
  view.update(0.016, at);
  view.watch(ahead, OPEN);
  view.update(0.016, at);
  assert.equal(lit(), true);
  view.update(CAMERA_LIGHT_HOLD_SECONDS / 2, at);
  assert.equal(lit(), true);
  view.update(CAMERA_LIGHT_HOLD_SECONDS, at);
  assert.equal(lit(), false);
});

test('the housing sweeps with the server clock', () => {
  const high = build('high');
  high.view.update(0.016, 0);
  const a = high.yawOf();
  high.view.update(0.016, 4 * TICKS_PER_SECOND);
  const b = high.yawOf();
  assert.notEqual(Math.round(a * 100), Math.round(b * 100));
  assert.ok(Math.abs(a - cameraHeading(camera, 0)) < 1e-4);
});

test('only the tiers with ambient motion sweep or light the camera; performance keeps it still and dark', () => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].ambientMotion), ['high', 'low']);
  const { view, lit, yawOf } = build('performance');
  view.update(0.016, 0);
  const rest = yawOf();
  view.update(0.016, 5 * TICKS_PER_SECOND);
  view.watch(ahead, OPEN);
  view.update(0.016, 5 * TICKS_PER_SECOND);
  assert.equal(yawOf(), rest);
  assert.equal(Math.round(rest * 1000), Math.round(camera.yaw * 1000));
  assert.equal(lit(), false);
});

test('a tier change mid-match stills the camera and puts the light out', () => {
  const { view, lit, yawOf } = build('high');
  const seconds = [...Array(1600).keys()].map((i) => i / 100).find((t) => Math.abs(cameraHeading(camera, t) - camera.yaw) < 0.05) ?? 0;
  const at = Math.round(seconds * TICKS_PER_SECOND);
  view.update(0.016, at);
  view.watch(ahead, OPEN);
  view.update(0.016, at);
  assert.equal(lit(), true);
  view.setQuality(QUALITY.performance);
  assert.equal(lit(), false);
  assert.equal(Math.round(yawOf() * 1000), Math.round(camera.yaw * 1000));
});
