import * as THREE from 'three';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LavaSplashes } from '../src/game/render/lava-splash-view.ts';
import { SPLASH_GLOW_SECONDS } from '../src/game/lava-splash.ts';

function points(view: LavaSplashes): { drops: THREE.Points; glows: THREE.Points } {
  const [drops, glows] = view.root.children as THREE.Points[];
  return { drops, glows };
}

/** How many glows still shine: a dark one has all three channels at zero. */
function shining(glows: THREE.Points): number {
  const rgb = glows.geometry.getAttribute('color').array;
  let n = 0;
  for (let i = 0; i < rgb.length; i += 3) if (rgb[i] + rgb[i + 1] + rgb[i + 2] > 0) n++;
  return n;
}

/** The drops in the air: a landed one is parked far under the map. */
function lit(drops: THREE.Points): number {
  const at = drops.geometry.getAttribute('position');
  let n = 0;
  for (let i = 0; i < at.count; i++) if (at.getY(i) > -1000) n++;
  return n;
}

test('a full splash throws its drops, which land and go out of sight after their arcs', () => {
  const view = new LavaSplashes(1, () => 0.5);
  const { drops } = points(view);
  view.splash({ x: 0, y: 0, z: 0 });
  assert.equal(lit(drops), 14);
  view.update(0.1);
  assert.equal(lit(drops), 14, 'still in the air');
  view.update(1);
  assert.equal(lit(drops), 0, 'all landed');
  view.dispose();
});

test('the low tier throws half the drops', () => {
  const view = new LavaSplashes(0.5, () => 0.5);
  view.splash({ x: 0, y: 0, z: 0 });
  assert.equal(lit(points(view).drops), 7);
  view.dispose();
});

test('the pools are fixed: many splashes overwrite the oldest slots and never grow the buffers', () => {
  const view = new LavaSplashes(1, Math.random);
  const { drops, glows } = points(view);
  const before = [drops.geometry.getAttribute('position').count, glows.geometry.getAttribute('position').count];
  for (let i = 0; i < 200; i++) view.splash({ x: i, y: 0, z: 0 });
  view.update(0.05);
  assert.deepEqual([drops.geometry.getAttribute('position').count, glows.geometry.getAttribute('position').count], before);
  assert.ok(shining(glows) <= before[1]);
  view.dispose();
});

test('the glow lights where the round went in and is gone after its short life', () => {
  const view = new LavaSplashes(1, () => 0.5);
  const { glows } = points(view);
  view.splash({ x: 0, y: 0, z: 0 });
  assert.equal(shining(glows), 1);
  view.update(SPLASH_GLOW_SECONDS / 2);
  assert.equal(shining(glows), 1);
  view.update(SPLASH_GLOW_SECONDS);
  assert.equal(shining(glows), 0);
  view.dispose();
});

test('dispose takes the splash out of its scene', () => {
  const scene = new THREE.Scene();
  const view = new LavaSplashes(1);
  scene.add(view.root);
  view.dispose();
  assert.equal(scene.children.length, 0);
});

test('switching timelines clears drops and glows without disabling the next splash', () => {
  const view = new LavaSplashes(1, () => 0.5);
  const { drops, glows } = points(view);
  view.splash({ x: 0, y: 0, z: 0 });
  view.clear();
  view.update(0.01);
  assert.equal(lit(drops), 0);
  assert.equal(shining(glows), 0);
  view.splash({ x: 1, y: 2, z: 3 });
  assert.equal(lit(drops), 14);
  assert.equal(shining(glows), 1);
  view.dispose();
});
