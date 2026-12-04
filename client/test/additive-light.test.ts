import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildProps } from '../src/game/render/props.ts';
import { QUALITY } from '../src/game/render/quality.ts';

const NEON = { kind: 'neonWash' as const, x: 0, y: 0, z: -100, yaw: Math.PI, width: 200, color: 0xa5fa00 };

function additiveMaterials(group: THREE.Object3D): THREE.MeshBasicMaterial[] {
  const found: THREE.MeshBasicMaterial[] = [];
  group.traverse((o) => {
    const mat = (o as THREE.Mesh).material;
    if (mat instanceof THREE.MeshBasicMaterial && mat.blending === THREE.AdditiveBlending) found.push(mat);
  });
  return found;
}

test('setLight dims the neon wash to nothing and back, so a dense fog can take its glow away', () => {
  const view = buildProps([NEON], () => undefined, QUALITY.high);
  const [wash] = additiveMaterials(view.group);
  assert.ok(wash, 'the neon wash is built on the high tier');
  assert.equal(wash.opacity, 1);
  view.setLight(0);
  assert.equal(wash.opacity, 0);
  view.setLight(1);
  assert.equal(wash.opacity, 1);
});

test('the light level holds across a tier change, so a wash built later is dimmed too', () => {
  const view = buildProps([NEON], () => undefined, QUALITY.performance);
  assert.equal(additiveMaterials(view.group).length, 0, 'performance builds no wash');
  view.setLight(0.25);
  view.setQuality(QUALITY.high);
  const [wash] = additiveMaterials(view.group);
  assert.ok(wash);
  assert.equal(wash.opacity, 0.25);
});
