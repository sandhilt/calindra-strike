import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { getMaps } from '@calindra-strike/shared';
import { buildProps } from '../src/game/render/props.ts';
import {
  DENSE_MAX_ALPHA,
  DENSE_NEAR_FADE_UNITS,
  DENSE_PUFFS,
  DENSE_SHADE_DARK,
  DENSE_SHADE_LIT,
  DENSE_SIZE_CAP_UNITS,
  denseNearFade,
  densePuffPose,
  denseRiseUnits,
  denseSizeUnits,
  type DensePuffPose,
} from '../src/game/render/dense-smoke.ts';
import { CHIMNEY_SMOKE_LOOK, VOLCANO_PUFF_MAX_ALPHA, VOLCANO_PUFF_RISE_UNITS, VOLCANO_SMOKE_LOOK, VOLCANO_PUFFS } from '../src/game/render/prop-motion.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';
import { explorerSmokeShare, explorerEruption } from '../src/debug/scenario-eruption.ts';

const FAR_EYE = { x: 1e6, y: 1e6, z: 1e6 };
const CRATER_RADIUS = 24;

function pose(index: number, seconds: number, share: number, radius = CRATER_RADIUS, look = VOLCANO_SMOKE_LOOK): DensePuffPose {
  const out: DensePuffPose = { x: 0, y: 0, z: 0, alpha: 0, shade: 0, size: 0, lit: 0 };
  densePuffPose(out, index, seconds, radius, look, share);
  return out;
}

test('at share 0 the column draws nothing, and its size and height are the wisp\'s', () => {
  for (let i = 0; i < DENSE_PUFFS; i++) {
    for (const seconds of [0, 1.7, 9]) assert.equal(pose(i, seconds, 0).alpha, 0);
  }
  assert.equal(denseSizeUnits(128, 0), 128);
  assert.equal(denseRiseUnits(VOLCANO_SMOKE_LOOK, 0), VOLCANO_SMOKE_LOOK.rise);
});

test('the column grows with the share without a jump', () => {
  let worstAlpha = 0;
  let worstRise = 0;
  for (let share = 0; share < 1; share += 0.01) {
    for (let i = 0; i < DENSE_PUFFS; i++) {
      for (const seconds of [0.5, 3.2, 6.9]) {
        const a = pose(i, seconds, share);
        const b = pose(i, seconds, share + 0.01);
        worstAlpha = Math.max(worstAlpha, Math.abs(b.alpha - a.alpha));
        worstRise = Math.max(worstRise, Math.abs(b.y - a.y));
      }
    }
  }
  assert.ok(worstAlpha < 0.02, `opacity jumps ${worstAlpha} in 0.01 of share`);
  assert.ok(worstRise < 5, `height jumps ${worstRise} units in 0.01 of share`);
});

test('at full density the column is thicker, taller and bigger than the wisp', () => {
  let peakAlpha = 0;
  let peakY = 0;
  for (let i = 0; i < DENSE_PUFFS; i++) {
    for (let s = 0; s < 7; s += 0.1) {
      const p = pose(i, s, 1);
      peakAlpha = Math.max(peakAlpha, p.alpha);
      peakY = Math.max(peakY, p.y);
    }
  }
  assert.ok(peakAlpha <= DENSE_MAX_ALPHA + 1e-9);
  assert.ok(peakAlpha > VOLCANO_PUFF_MAX_ALPHA, 'darker than the wisp at its densest');
  assert.ok(peakY > VOLCANO_PUFF_RISE_UNITS, 'taller than the wisp');
  assert.ok(denseSizeUnits(128, 1) > 128 && denseSizeUnits(128, 1) <= DENSE_SIZE_CAP_UNITS);
});

test('point size and height are capped, so a close camera does not cover the screen', () => {
  assert.equal(denseSizeUnits(10_000, 1), DENSE_SIZE_CAP_UNITS);
  assert.equal(denseSizeUnits(128, 7), denseSizeUnits(128, 1), 'share is clamped');
  assert.ok(denseRiseUnits(VOLCANO_SMOKE_LOOK, 1) < VOLCANO_SMOKE_LOOK.rise * 3);
  assert.ok(denseRiseUnits(CHIMNEY_SMOKE_LOOK, 1) > CHIMNEY_SMOKE_LOOK.rise);
});

test('the sun-facing side of the column is lit grey and the far side stays near black', () => {
  const shades = Array.from({ length: DENSE_PUFFS }, (_, i) => pose(i, 2, 1).shade);
  for (const shade of shades) assert.ok(shade >= DENSE_SHADE_DARK - 1e-9 && shade <= DENSE_SHADE_LIT + 1e-9);
  assert.ok(Math.max(...shades) - Math.min(...shades) > 0.1, 'the puffs differ in light, so the column has volume');
});

test('a puff near the eye fades out, so the column never blinds someone under it', () => {
  assert.equal(denseNearFade(0), 0);
  assert.equal(denseNearFade(DENSE_NEAR_FADE_UNITS), 1);
  assert.equal(denseNearFade(DENSE_NEAR_FADE_UNITS * 5), 1);
  let last = 0;
  for (let d = 0; d <= DENSE_NEAR_FADE_UNITS; d += 5) {
    const f = denseNearFade(d);
    assert.ok(f >= last - 1e-12 && f >= 0 && f <= 1);
    last = f;
  }
});

test('the count is a fixed puff budget per source, under the wisp\'s', () => {
  assert.ok(DENSE_PUFFS < VOLCANO_PUFFS);
});

test('the explorer\'s erupção row raises the same soot: full in the flood, none on quiet', () => {
  assert.equal(explorerSmokeShare(null), 0);
  assert.equal(explorerSmokeShare(explorerEruption('flood', 0, 6)), 1);
  assert.equal(explorerSmokeShare(explorerEruption('none', 0)), 0);
  assert.equal(explorerSmokeShare(explorerEruption('drain', 0)), 1, 'the soot stands while the lava runs down the grates');
});

test('only high builds the dense column', () => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].denseSmoke), ['high']);
});

test('buildProps builds the dense column on high only while an eruption raises it, and drops it after', () => {
  const vulcao = getMaps().find(({ id }) => id === 'forja-vulcao');
  assert.ok(vulcao);
  const pointsIn = (group: THREE.Group) => group.getObjectsByProperty('isPoints', true) as THREE.Points[];

  const high = buildProps(vulcao.props, () => undefined, QUALITY.high);
  const quietPoints = new Set(pointsIn(high.group));
  const quiet = quietPoints.size;
  high.setEruptionSmoke(0, FAR_EYE);
  assert.equal(pointsIn(high.group).length, quiet, 'nothing extra at share 0');

  high.setEruptionSmoke(0.5, FAR_EYE);
  high.update(0.5, 10);
  const dense = pointsIn(high.group).filter((p) => !quietPoints.has(p));
  assert.equal(dense.length, 2, 'one column over the crater and one over the smokestacks');
  const counts = dense.map((p) => p.geometry.getAttribute('position').count).sort((a, b) => a - b);
  assert.deepEqual(counts, [DENSE_PUFFS, 4 * DENSE_PUFFS], 'a fixed puff budget per source: the crater, and the four smokestacks');

  high.setEruptionSmoke(0, FAR_EYE);
  assert.equal(pointsIn(high.group).length, quiet, 'dropped again when the soot is back to zero');

  const low = buildProps(vulcao.props, () => undefined, QUALITY.low);
  const lowQuiet = pointsIn(low.group).length;
  low.setEruptionSmoke(1, FAR_EYE);
  low.update(0.5, 10);
  assert.equal(pointsIn(low.group).length, lowQuiet, 'low keeps the wisp and builds nothing extra');

  const perf = buildProps(vulcao.props, () => undefined, QUALITY.performance);
  perf.setEruptionSmoke(1, FAR_EYE);
  assert.equal(pointsIn(perf.group).length, 0);
});
