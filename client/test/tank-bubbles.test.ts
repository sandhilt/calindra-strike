import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { readRewards } from '../../shared/src/base/rewards-wire.ts';
import { BASE_REWARDS as places } from '../../shared/src/maps/base/rewards.ts';
import { coreFrame, GLASS_RADIUS, tank } from '../src/game/render/base-reward-models.ts';
import { RewardsView, type RewardPicture } from '../src/game/render/base-rewards.ts';
import { QUALITY } from '../src/game/render/quality.ts';
import { bubblePose, TANK_BUBBLE_SPEC, TankBubbles, type BubblePose } from '../src/game/render/tank-bubbles.ts';
import { installFakeDocument } from './fake-document.ts';

installFakeDocument();

function picture(seconds: number): RewardPicture {
  return { ...readRewards({}, places), seconds };
}

function bubbleHeights(mesh: THREE.InstancedMesh): number[] {
  const m = new THREE.Matrix4();
  const heights: number[] = [];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    heights.push(m.elements[13]);
  }
  return heights;
}

test('bubble poses are deterministic, rise with time, wrap inside the column, and stay within radial bounds', () => {
  const a: BubblePose = { x: 0, y: 0, z: 0, r: 0 };
  const b: BubblePose = { x: 0, y: 0, z: 0, r: 0 };
  for (let i = 0; i < TANK_BUBBLE_SPEC.count; i++) {
    bubblePose(i, 1.5, TANK_BUBBLE_SPEC, a);
    bubblePose(i, 1.5, TANK_BUBBLE_SPEC, b);
    assert.deepEqual(a, b);
    for (const seconds of [-3.2, 0, 0.7, 5.1, 42.3]) {
      bubblePose(i, seconds, TANK_BUBBLE_SPEC, a);
      const reach = Math.hypot(a.x, a.z);
      assert.ok(reach >= TANK_BUBBLE_SPEC.radialMin - 1e-6 && reach <= TANK_BUBBLE_SPEC.radialMax + 1e-6);
      assert.ok(a.y >= TANK_BUBBLE_SPEC.bottomY && a.y < TANK_BUBBLE_SPEC.topY);
      assert.ok(a.r >= TANK_BUBBLE_SPEC.minRadius && a.r <= TANK_BUBBLE_SPEC.maxRadius);
    }
  }
  bubblePose(0, 0, TANK_BUBBLE_SPEC, a);
  bubblePose(0, 0.25, TANK_BUBBLE_SPEC, b);
  assert.notEqual(a.y, b.y);
});

test('TankBubbles draws all specimen bubbles in one instanced mesh inside the glass and disposes cleanly', () => {
  const parent = new THREE.Group();
  const bubbles = new TankBubbles(places.tank);
  parent.add(bubbles.mesh);
  assert.equal(bubbles.mesh.name, 'reward-tank-bubbles');
  assert.equal(bubbles.mesh.count, TANK_BUBBLE_SPEC.count);

  const m = new THREE.Matrix4();
  for (let i = 0; i < bubbles.mesh.count; i++) {
    bubbles.mesh.getMatrixAt(i, m);
    const reach = Math.hypot(m.elements[12], m.elements[14]);
    const scale = Math.hypot(m.elements[0], m.elements[1], m.elements[2]);
    assert.ok(reach + scale < GLASS_RADIUS - 0.6, `bubble ${i} clears the inner water wall`);
    assert.ok(m.elements[13] > 30 && m.elements[13] < 126, `bubble ${i} stays between flanges`);
  }

  const startY = bubbleHeights(bubbles.mesh);
  bubbles.update(1.0);
  const laterY = bubbleHeights(bubbles.mesh);
  assert.ok(laterY.some((y, i) => Math.abs(y - startY[i]) > 1));

  let geoDisposed = 0;
  let matDisposed = 0;
  const origGeo = bubbles.mesh.geometry.dispose.bind(bubbles.mesh.geometry);
  const origMat = bubbles.mesh.material.dispose.bind(bubbles.mesh.material);
  bubbles.mesh.geometry.dispose = () => {
    geoDisposed++;
    origGeo();
  };
  bubbles.mesh.material.dispose = () => {
    matDisposed++;
    origMat();
  };
  bubbles.dispose();
  assert.equal(bubbles.mesh.parent, null);
  assert.equal(geoDisposed, 1);
  assert.equal(matDisposed, 1);
});

test('tank geometry carries no static baked bubbles', () => {
  const tankGeo = tank();
  const coreGeo = coreFrame();
  assert.equal(tankGeo.getAttribute('position').count, coreGeo.getAttribute('position').count);
  tankGeo.dispose();
  coreGeo.dispose();
});

test('RewardsView builds rising tank bubbles on high and low only, animates them near the tank, and drops them on performance', () => {
  const near = { x: places.tank.x, y: places.tank.y + 60, z: places.tank.z + 180 };
  const far = { x: places.tank.x + 3000, y: places.tank.y + 60, z: places.tank.z };

  for (const tier of ['high', 'low'] as const) {
    const view = new RewardsView(places, QUALITY[tier]);
    const found = view.group.getObjectByName('reward-tank-bubbles');
    assert.ok(found instanceof THREE.InstancedMesh, `${tier} builds tank bubbles`);
    view.update(picture(0), 0, near);
    assert.equal(found.visible, true);
    const y0 = bubbleHeights(found);
    view.update(picture(1.2), 1.2, near);
    const y1 = bubbleHeights(found);
    assert.ok(y1.some((y, i) => Math.abs(y - y0[i]) > 1), `${tier} animates tank bubbles`);
    view.update(picture(2.0), 0.8, far);
    assert.equal(found.visible, false);
    view.setQuality(QUALITY.performance);
    assert.equal(view.group.getObjectByName('reward-tank-bubbles'), undefined);
    view.dispose();
  }

  const perf = new RewardsView(places, QUALITY.performance);
  assert.equal(perf.group.getObjectByName('reward-tank-bubbles'), undefined);
  perf.setQuality(QUALITY.high);
  assert.ok(perf.group.getObjectByName('reward-tank-bubbles') instanceof THREE.InstancedMesh);
  perf.dispose();
});
