import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CarrapetaSnapshot } from '@calindra-strike/shared';
import * as THREE from 'three';
import {
  CARRAPETA_TOP_HOVER_MAX_UNITS,
  CARRAPETA_TOP_HOVER_MIN_UNITS,
  CARRAPETA_TOP_PROFILE,
  CARRAPETA_TOP_SPIN_TURNS_PER_SECOND,
  CARRAPETA_TOP_STRIPE_SHADE,
  CARRAPETA_TOP_TILT_RADIANS,
  carrapetaTopPose,
  carrapetaTopShade,
} from '../src/game/render/carrapeta-top.ts';
import { CarrapetaView } from '../src/game/render/carrapeta.ts';

const dropped: CarrapetaSnapshot = { kind: 'dropped', x: 10, y: 4, z: -20, rerollAtMs: 0, frenzyUntilMs: 0 };
const held: CarrapetaSnapshot = { kind: 'held', holder: 3, sinceMs: 0, frenzyUntilMs: 0 };
const none: CarrapetaSnapshot = { kind: 'none', frenzyUntilMs: 0 };

function sweep(seconds: number, step: number): number[] {
  return Array.from({ length: Math.round(seconds / step) + 1 }, (_, i) => i * step);
}

test('the top profile starts at the tip on the axis and rises to the handle', () => {
  const [tip] = CARRAPETA_TOP_PROFILE;
  assert.deepEqual(tip, [0, 0]);
  const last = CARRAPETA_TOP_PROFILE[CARRAPETA_TOP_PROFILE.length - 1];
  assert.equal(last[0], 0, 'the handle top closes on the axis');
  assert.ok(last[1] >= 24 && last[1] <= 28, `height ${last[1]}`);
});

test('the top profile never goes down as it goes up', () => {
  for (let i = 1; i < CARRAPETA_TOP_PROFILE.length; i++) {
    assert.ok(CARRAPETA_TOP_PROFILE[i][1] >= CARRAPETA_TOP_PROFILE[i - 1][1], `point ${i}`);
  }
});

test('the body is widest about 13 units out, and the handle is much narrower than the body', () => {
  const widest = Math.max(...CARRAPETA_TOP_PROFILE.map(([radius]) => radius));
  assert.ok(widest >= 12 && widest <= 14, `widest ${widest}`);
  const handle = CARRAPETA_TOP_PROFILE.filter(([, height]) => height >= 21.5);
  assert.ok(handle.length > 0);
  for (const [radius] of handle) assert.ok(radius < widest / 4, `handle radius ${radius}`);
});

test('the hover stays between its bounds and always clears the floor', () => {
  for (const t of sweep(600, 0.01)) {
    const { lift } = carrapetaTopPose(t);
    assert.ok(lift >= CARRAPETA_TOP_HOVER_MIN_UNITS - 1e-9 && lift <= CARRAPETA_TOP_HOVER_MAX_UNITS + 1e-9, `lift ${lift} at ${t}`);
    assert.ok(lift > 0, 'the tip never touches the floor');
  }
});

test('the hover reaches both of its bounds over a bob', () => {
  const lifts = sweep(10, 0.01).map((t) => carrapetaTopPose(t).lift);
  assert.ok(Math.max(...lifts) > CARRAPETA_TOP_HOVER_MAX_UNITS - 0.05);
  assert.ok(Math.min(...lifts) < CARRAPETA_TOP_HOVER_MIN_UNITS + 0.05);
});

test('the spin keeps increasing and turns at its stated rate', () => {
  const spins = sweep(20, 0.05).map((t) => carrapetaTopPose(t).spin);
  for (let i = 1; i < spins.length; i++) assert.ok(spins[i] > spins[i - 1], `spin falls at step ${i}`);
  const oneSecond = carrapetaTopPose(1).spin - carrapetaTopPose(0).spin;
  assert.ok(Math.abs(oneSecond - CARRAPETA_TOP_SPIN_TURNS_PER_SECOND * Math.PI * 2) < 1e-9, `turned ${oneSecond} rad in a second`);
});

test('the tilt is a small constant angle', () => {
  for (const t of sweep(30, 0.5)) assert.equal(carrapetaTopPose(t).tilt, CARRAPETA_TOP_TILT_RADIANS);
  assert.ok(CARRAPETA_TOP_TILT_RADIANS > 0 && CARRAPETA_TOP_TILT_RADIANS < 0.3);
});

test('the painted meridians are darker than the gold and repeat every third of a turn', () => {
  assert.equal(carrapetaTopShade(0), CARRAPETA_TOP_STRIPE_SHADE);
  assert.equal(carrapetaTopShade(Math.PI / 3), 1);
  assert.equal(carrapetaTopShade(Math.PI * 2 / 3), CARRAPETA_TOP_STRIPE_SHADE);
  for (const angle of sweep(Math.PI * 2, 0.01)) {
    const shade = carrapetaTopShade(angle);
    assert.ok(shade === 1 || shade === CARRAPETA_TOP_STRIPE_SHADE, `shade ${shade} at ${angle}`);
    assert.ok(Math.abs(carrapetaTopShade(angle + Math.PI * 2 / 3) - shade) < 1e-12, `not periodic at ${angle}`);
  }
});

function drawn(scene: THREE.Scene): string[] {
  return scene.children.filter((child): child is THREE.Mesh => child instanceof THREE.Mesh && child.visible).map((mesh) => mesh.geometry.type);
}

test('a dropped Carrapeta shows the top on every tier, and the beam only when the tier has the aura', () => {
  const scene = new THREE.Scene();
  const view = new CarrapetaView(scene);
  view.update(dropped, undefined, 1, false);
  assert.deepEqual(drawn(scene), ['LatheGeometry'], 'performance draws the top alone');

  view.update(dropped, undefined, 1, true);
  assert.deepEqual(drawn(scene).sort(), ['CylinderGeometry', 'LatheGeometry']);

  view.update(dropped, undefined, 1, false);
  assert.deepEqual(drawn(scene), ['LatheGeometry'], 'leaving a tier with the aura removes the beam');
  view.dispose();
});

test('the top sits above the floor point by the hover, and only while dropped', () => {
  const scene = new THREE.Scene();
  const view = new CarrapetaView(scene);
  const top = scene.children.find((child): child is THREE.Mesh => child instanceof THREE.Mesh && child.geometry.type === 'LatheGeometry');
  assert.ok(top);
  view.update(dropped, undefined, 2.5, false);
  assert.equal(top.position.x, dropped.x);
  assert.equal(top.position.z, dropped.z);
  assert.equal(top.position.y, dropped.y + carrapetaTopPose(2.5).lift);
  assert.ok(top.visible);

  view.update(held, undefined, 2.5, true);
  assert.equal(top.visible, false, 'a held Carrapeta has no dropped top');
  view.update(none, undefined, 2.5, true);
  assert.equal(top.visible, false);
  view.dispose();
  assert.equal(scene.children.length, 0, 'dispose takes the top out of the scene');
});

function topOf(scene: THREE.Scene): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const top = scene.children.find((child): child is THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> => child instanceof THREE.Mesh && child.geometry.type === 'LatheGeometry');
  assert.ok(top);
  return top;
}

test('the top turns about its own tilted axis with the pose of the moment', () => {
  const scene = new THREE.Scene();
  const view = new CarrapetaView(scene);
  view.update(dropped, undefined, 1.25, false);
  const pose = carrapetaTopPose(1.25);
  const top = topOf(scene);
  assert.equal(top.rotation.order, 'XYZ');
  assert.equal(top.rotation.x, pose.tilt);
  assert.equal(top.rotation.y, pose.spin);
  assert.equal(top.rotation.z, 0);
  view.dispose();
});

test('the top paints its meridians as vertex colours, one per vertex', () => {
  const scene = new THREE.Scene();
  const view = new CarrapetaView(scene);
  const top = topOf(scene);
  const colors = top.geometry.getAttribute('color');
  assert.equal(colors.count, top.geometry.getAttribute('position').count);
  assert.ok(top.material.vertexColors);
  const shades = new Set(Array.from({ length: colors.count }, (_, i) => Math.round(colors.getX(i) * 1000) / 1000));
  assert.deepEqual([...shades].sort(), [CARRAPETA_TOP_STRIPE_SHADE, 1]);
  view.dispose();
});

test('the holder aura follows the holder only while held and the tier has it, and a tier without it builds none', () => {
  const scene = new THREE.Scene();
  const view = new CarrapetaView(scene);
  const holder = new THREE.Group();

  view.update(held, holder, 1, false);
  assert.equal(holder.children.length, 0, 'performance never attaches an aura');
  assert.equal(scene.children.length, 1, 'performance keeps the top alone in the scene');

  view.update(held, holder, 1, true);
  assert.equal(holder.children.length, 1);
  view.update(dropped, holder, 1, true);
  assert.equal(holder.children.length, 0, 'a dropped Carrapeta takes the aura off the holder');
  view.update(held, holder, 1, true);
  view.update(held, holder, 1, false);
  assert.equal(holder.children.length, 0, 'leaving a tier with the aura takes it off');
  view.dispose();
});
