import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, MeshBasicMaterial, Scene, Vector3 } from 'three';
import { markFlickerFaces } from '../src/debug/flicker-marker.ts';

const box = (color: number, x: number, y = 0) => {
  const mesh = new Mesh(new BoxGeometry(10, 10, 10), new MeshBasicMaterial({ color }));
  mesh.position.set(x, y, 0);
  return mesh;
};

test('two boxes sharing a face plane get one mark where they meet, and switching off removes it', () => {
  const scene = new Scene();
  scene.add(box(0xff0000, 0), box(0x00ff00, 5));
  const before = scene.children.length;
  const { count, unmark } = markFlickerFaces(scene);
  assert.equal(count, 1);
  const marks = scene.getObjectByName('flicker-marks');
  assert.equal(marks?.children.length, 1);
  const at = marks!.children[0].getWorldPosition(new Vector3());
  assert.ok(at.x > 0 && at.x < 5, 'inside the overlap');
  unmark();
  assert.equal(scene.children.length, before);
});

test('boxes that do not share a plane get no mark', () => {
  const scene = new Scene();
  const far = box(0x00ff00, 40, 3);
  scene.add(box(0xff0000, 0), far);
  assert.equal(markFlickerFaces(scene).count, 0);
  assert.equal(scene.getObjectByName('flicker-marks')?.children.length, 0);
});
