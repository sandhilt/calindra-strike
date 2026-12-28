import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { getMaps, type MapProp } from '@calindra-strike/shared';
import { buildProps } from '../src/game/render/props.ts';
import {
  VOLCANO_PUFFS,
  VOLCANO_PUFF_LIFE_SECONDS,
  VOLCANO_PUFF_MAX_ALPHA,
  VOLCANO_PUFF_RISE_UNITS,
  volcanoPuffPose,
  type VolcanoPuffPose,
} from '../src/game/render/prop-motion.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';

import { CHIMNEY_SMOKE_LOOK, PLUME_LIT_SHARE, plumeLitShare } from '../src/game/render/prop-motion.ts';

const CRATER_RADIUS = 24;

function puff(index: number, seconds: number, radius = CRATER_RADIUS): VolcanoPuffPose {
  const out: VolcanoPuffPose = { x: 0, y: 0, z: 0, alpha: 0 };
  volcanoPuffPose(out, index, seconds, radius);
  return out;
}

test('a chimney\'s soot rises lower and lighter than a crater\'s ash', () => {
  const out: VolcanoPuffPose = { x: 0, y: 0, z: 0, alpha: 0 };
  let peakY = 0;
  let peakAlpha = 0;
  for (let i = 0; i < VOLCANO_PUFFS; i++) {
    for (let s = 0; s <= 20; s++) {
      volcanoPuffPose(out, i, (s / 20) * VOLCANO_PUFF_LIFE_SECONDS, 9, CHIMNEY_SMOKE_LOOK);
      peakY = Math.max(peakY, out.y);
      peakAlpha = Math.max(peakAlpha, out.alpha);
    }
  }
  assert.ok(peakY > 0 && peakY <= CHIMNEY_SMOKE_LOOK.rise && peakY < VOLCANO_PUFF_RISE_UNITS);
  assert.ok(peakAlpha > 0 && peakAlpha <= CHIMNEY_SMOKE_LOOK.maxAlpha && peakAlpha < VOLCANO_PUFF_MAX_ALPHA);
});

test('volcano puffs rise, widen, fade in and out, and stay within bounds over a cycle', () => {
  const start = puff(0, 0);
  assert.equal(start.y, 0);
  assert.equal(start.alpha, 0);
  assert.ok(Math.hypot(start.x, start.z) <= CRATER_RADIUS);

  let prevY = start.y;
  let prevR = Math.hypot(start.x, start.z);
  let peakAlpha = 0;
  for (let step = 1; step < 20; step++) {
    const p = puff(0, (step / 20) * VOLCANO_PUFF_LIFE_SECONDS);
    const r = Math.hypot(p.x, p.z);
    assert.ok(p.y > prevY && p.y < VOLCANO_PUFF_RISE_UNITS, `step ${step} rises`);
    assert.ok(r > prevR, `step ${step} widens`);
    assert.ok(p.alpha >= 0 && p.alpha <= VOLCANO_PUFF_MAX_ALPHA, `step ${step} alpha in bounds`);
    if (p.alpha > peakAlpha) peakAlpha = p.alpha;
    prevY = p.y;
    prevR = r;
  }
  assert.ok(Math.abs(peakAlpha - VOLCANO_PUFF_MAX_ALPHA) < 1e-9, 'reaches peak opacity');
  const nearEnd = puff(0, VOLCANO_PUFF_LIFE_SECONDS * 0.99);
  assert.ok(nearEnd.alpha < 0.05 * VOLCANO_PUFF_MAX_ALPHA, 'fades out near the top');
});

test('volcano puff spread scales with crater radius and widens past the rim as it climbs', () => {
  const narrow = puff(1, 0, 12);
  const wide = puff(1, 0, 24);
  assert.ok(Math.abs(Math.hypot(wide.x, wide.z) - 2 * Math.hypot(narrow.x, narrow.z)) < 1e-9);
  assert.equal(narrow.y, wide.y);
  assert.equal(narrow.alpha, wide.alpha);

  const low = puff(1, 0, CRATER_RADIUS);
  const high = puff(1, VOLCANO_PUFF_LIFE_SECONDS * 0.9, CRATER_RADIUS);
  assert.ok(Math.hypot(low.x, low.z) < CRATER_RADIUS);
  assert.ok(Math.hypot(high.x, high.z) > CRATER_RADIUS * 2);
});

test('volcano puff motion loops seamlessly and staggers puffs across the plume', () => {
  for (const index of [0, 7, 19, VOLCANO_PUFFS - 1]) {
    for (const t of [0.37, 4.2, -1.5]) {
      const a = puff(index, t);
      const b = puff(index, t + VOLCANO_PUFF_LIFE_SECONDS * 3);
      assert.ok(Math.abs(a.x - b.x) < 1e-9);
      assert.ok(Math.abs(a.y - b.y) < 1e-9);
      assert.ok(Math.abs(a.z - b.z) < 1e-9);
      assert.ok(Math.abs(a.alpha - b.alpha) < 1e-9);
    }
  }
  const heights = Array.from({ length: VOLCANO_PUFFS }, (_, i) => puff(i, 0).y);
  assert.equal(new Set(heights.map((y) => y.toFixed(4))).size, VOLCANO_PUFFS);
});

test('only high and low enable ventSmoke (volcano crater smoke)', () => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].ventSmoke), ['high', 'low']);
});

test('buildProps builds volcanoSmoke Points only where ventSmoke is on and disposes on tier switch', () => {
  const vulcao = getMaps().find(({ id }) => id === 'forja-vulcao');
  assert.ok(vulcao);
  const smokeProps = vulcao.props.filter((prop) => prop.kind === 'volcanoSmoke');
  assert.equal(smokeProps.length, 1);

  const pointsIn = (group: THREE.Group) => group.getObjectsByProperty('isPoints', true);

  const perfView = buildProps(smokeProps, () => undefined, QUALITY.performance);
  assert.equal(pointsIn(perfView.group).length, 0);
  perfView.update(0.5, 30);
  assert.equal(pointsIn(perfView.group).length, 0);

  perfView.setQuality(QUALITY.high);
  const built = pointsIn(perfView.group);
  assert.equal(built.length, 1);
  const points = built[0];
  assert.ok(points instanceof THREE.Points);
  assert.ok(points.material instanceof THREE.PointsMaterial && points.material.map);
  assert.equal(points.material.vertexColors, true);
  assert.equal(points.material.transparent, true);
  const positions = points.geometry.getAttribute('position');
  assert.equal(positions.count, VOLCANO_PUFFS);

  const arrayRef = positions.array;
  const before = Array.from(arrayRef);
  perfView.update(1, 60);
  assert.equal(positions.array, arrayRef, 'updates buffer in place without reallocation');
  assert.notDeepEqual(Array.from(positions.array), before, 'advances puffs on update');

  let disposedTexture = 0;
  let disposedGeometry = 0;
  points.material.map.addEventListener('dispose', () => { disposedTexture++; });
  points.geometry.addEventListener('dispose', () => { disposedGeometry++; });

  // Switching between high and low keeps the existing Points alive.
  perfView.setQuality(QUALITY.low);
  assert.equal(pointsIn(perfView.group).length, 1);
  assert.equal(pointsIn(perfView.group)[0], points);
  assert.equal(disposedTexture, 0);

  // Switching to performance disposes geometry and texture and removes Points.
  perfView.setQuality(QUALITY.performance);
  assert.equal(pointsIn(perfView.group).length, 0);
  assert.equal(disposedTexture, 1);
  assert.equal(disposedGeometry, 1);

  // Switching back to high rebuilds one Points cleanly.
  perfView.setQuality(QUALITY.high);
  assert.equal(pointsIn(perfView.group).length, 1);

  // Direct high-tier build and empty-props guard.
  const highView = buildProps(smokeProps, () => undefined, QUALITY.high);
  assert.equal(pointsIn(highView.group).length, 1);
  assert.equal(buildProps([], () => undefined, QUALITY.high).group.getObjectsByProperty('isPoints', true).length, 0);
});

test('forja-vulcao speakers merge into the static scenery mesh with the same case as forja', () => {
  const vulcao = getMaps().find(({ id }) => id === 'forja-vulcao');
  assert.ok(vulcao);
  const speakers: MapProp[] = vulcao.props.filter((prop) => prop.kind === 'speaker');
  assert.ok(speakers.length >= 2);
  const view = buildProps(speakers, () => undefined, QUALITY.performance);
  assert.equal(view.group.getObjectsByProperty('isMesh', true).length, 1);
});

test('a plume takes the crater\'s light at its base and goes dark up the column', () => {
  assert.equal(plumeLitShare(0), PLUME_LIT_SHARE);
  assert.equal(plumeLitShare(1), 0);
  assert.ok(plumeLitShare(0.5) < plumeLitShare(0.2));
  assert.equal(plumeLitShare(-1), PLUME_LIT_SHARE);
});
