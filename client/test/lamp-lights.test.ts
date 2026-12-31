import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { BaseLampDef, Box } from '@calindra-strike/shared';
import { LampLights } from '../src/game/render/lamp-lights.ts';
import { computeLampColor, SceneryView, type LampRgb } from '../src/game/render/base-scenery.ts';
import { QUALITY } from '../src/game/render/quality.ts';

function lamp(id: string, x: number, y: number, emergency: BaseLampDef['emergency'] = 'off'): BaseLampDef {
  return { id, area: 'room', fixture: 'tube', x, y, z: 0, width: 50, depth: 8,
    color: 0xd8ecff, flicker: 'steady', emergency, phase: 0 };
}

const wall: Box = {
  min: { x: 40, y: 0, z: -50 }, max: { x: 50, y: 140, z: 50 },
  mat: 'concrete', solid: true, shootThrough: false, visible: true,
};

function lightsOf(view: LampLights | SceneryView): THREE.PointLight[] {
  const found: THREE.PointLight[] = [];
  view.group.traverse((obj) => { if (obj instanceof THREE.PointLight) found.push(obj); });
  return found;
}

function run(view: LampLights, eye: THREE.Vector3, frames = 30): void {
  for (let i = 0; i < frames; i++) view.update(0.05, eye);
}

test('a solid wall and another floor prevent a lamp from lighting the viewer', () => {
  const lamps = [lamp('wall', 100, 100), lamp('floor', 0, 320)];
  const view = new LampLights(lamps, [wall], 2, [{ y: 0 }, { y: 220 }]);
  for (let i = 0; i < lamps.length; i++) view.setState(i, { r: 1, g: 1, b: 1, halo: 1 });
  run(view, new THREE.Vector3(0, 64, 0));
  assert.equal(lightsOf(view).length, 2);
  assert.ok(lightsOf(view).every((light) => light.intensity === 0));
  view.dispose();
});

test('the next lamp down a corridor is lit before the viewer reaches it', () => {
  const lamps = [lamp('overhead', 0, 100), lamp('next', 500, 100)];
  const view = new LampLights(lamps, [], 2, [{ y: 0 }]);
  for (let i = 0; i < lamps.length; i++) view.setState(i, { r: 1, g: 1, b: 1, halo: 1 });
  run(view, new THREE.Vector3(0, 64, 0));
  assert.deepEqual(lightsOf(view).filter((light) => light.intensity > 0).map((light) => light.position.x), [0, 500]);
  view.dispose();
});

test('blackout gives the selected lamp its red emergency colour', () => {
  const source = lamp('emergency', 0, 100, 'red');
  const view = new LampLights([source], [], 1, [{ y: 0 }]);
  const color: LampRgb = { r: 0, g: 0, b: 0, halo: 0 };
  view.setState(0, computeLampColor(source, 0, true, color));
  run(view, new THREE.Vector3(0, 64, 0));
  const light = lightsOf(view)[0];
  assert.ok(light.intensity > 0);
  view.setState(0, computeLampColor(source, 0, false, color));
  run(view, new THREE.Vector3(0, 64, 0));
  assert.ok(light.color.r > light.color.g * 4);
  assert.ok(light.color.r > light.color.b * 4);
  view.dispose();
});

test('moving the camera reuses the fixed light pool and fades its old lamp', () => {
  const lamps = [lamp('left', 0, 100), lamp('right', 500, 100)];
  const view = new LampLights(lamps, [], 1);
  for (let i = 0; i < lamps.length; i++) view.setState(i, { r: 1, g: 1, b: 1, halo: 1 });
  run(view, new THREE.Vector3(0, 64, 0));
  const light = lightsOf(view)[0];
  assert.ok(light.intensity > 0);
  view.update(0.05, new THREE.Vector3(500, 64, 0));
  assert.equal(lightsOf(view)[0], light);
  assert.equal(light.position.x, 0, 'old lamp fades before the slot moves');
  run(view, new THREE.Vector3(500, 64, 0));
  assert.equal(lightsOf(view).length, 1);
  assert.equal(light.position.x, 500);
  assert.ok(light.intensity > 0);
  view.dispose();
});

test('low and performance build no point lights, including after a quality switch', () => {
  const low = new SceneryView({ lamps: [lamp('low', 0, 100)] }, QUALITY.low);
  const performance = new SceneryView({ lamps: [lamp('performance', 0, 100)] }, QUALITY.performance);
  assert.equal(lightsOf(low).length, 0);
  assert.equal(lightsOf(performance).length, 0);
  low.setQuality(QUALITY.high);
  assert.equal(lightsOf(low).length, QUALITY.high.lampLights);
  low.setQuality(QUALITY.low);
  assert.equal(lightsOf(low).length, 0);
  low.dispose();
  performance.dispose();
});
