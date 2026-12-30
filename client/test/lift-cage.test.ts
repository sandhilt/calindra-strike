import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { cageBarsGeometry } from '../src/game/render/lift-cage.ts';

const WIDTH = 129;
const DEPTH = 129;

test('the cab cage is bars inside its own frame, on the two open sides only', () => {
  const geometry = cageBarsGeometry(WIDTH, DEPTH);
  assert.ok(geometry);
  const at = geometry.getAttribute('position');
  const points = Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i));
  assert.ok(points.every((p) => Math.abs(p.x) > WIDTH / 2 - 9 && Math.abs(p.z) < DEPTH / 2));
  assert.ok(points.some((p) => p.x > 0) && points.some((p) => p.x < 0));
});

test('no bar of the cage touches another face of the cab', () => {
  const geometry = cageBarsGeometry(WIDTH, DEPTH);
  assert.ok(geometry);
  assert.deepEqual(coplanarFaces(new THREE.Mesh(geometry)).map(({ a, b, at }) => [a.name, b.name, at]), []);
});
