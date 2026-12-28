import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { MapProp } from '@calindra-strike/shared';
import { buildProps } from '../src/game/render/props.ts';
import {
  FRYER_BASKET_LOWERED_UNITS,
  FRYER_BASKET_RAISED_UNITS,
  FRYER_BUBBLES,
  FRYER_BUBBLE_LIFE_SECONDS,
  FRYER_BUBBLE_MAX_ALPHA,
  FRYER_BUBBLE_RISE_UNITS,
  FRYER_CYCLE_SECONDS,
  FRYER_OIL_HALF_X_UNITS,
  FRYER_OIL_HALF_Z_UNITS,
  FRYER_SHAKE_UNITS,
  fryerBasketPose,
  fryerBubblePose,
  fryerFriesBrowning,
  fryerFriesScale,
  FRYER_FRIES_GROW_SECONDS,
  FRYER_FRIES_SHRINK_SECONDS,
  type FryerBasketPose,
  type FryerBubblePose,
} from '../src/game/render/prop-motion.ts';
import { QUALITY } from '../src/game/render/quality.ts';
import { MapBuilder, type Box } from '@calindra-strike/shared';
import { buildKitchen } from '../../shared/src/maps/shopping-kitchens.ts';
import { Room } from '../../shared/src/maps/room.ts';

/**
 * The grate's height above the vat top, read from the built kitchen: the bars are the 1 by 14 boxes over the first vat
 * (a 24 by 32 box). Nothing here is the motion's own constant, so the lowered basket is checked against the geometry.
 */
function grateAboveVat(): number {
  const b = new MapBuilder();
  buildKitchen(new Room(b, 0, 0, 0), 'kfg');
  const size = (box: Box) => [box.max.x - box.min.x, box.max.z - box.min.z] as const;
  const centreX = (box: Box) => (box.min.x + box.max.x) / 2;
  const vat = b.boxes.find((box) => { const [w, d] = size(box); return w === 24 && d === 32; });
  assert.ok(vat, 'the kitchen builds a fryer vat');
  const bars = b.boxes.filter((box) => { const [w, d] = size(box); return w === 1 && d === 14 && Math.abs(centreX(box) - centreX(vat)) < 12; });
  assert.equal(bars.length, 3, 'three grate bars over the vat');
  return Math.max(...bars.map((bar) => bar.max.y)) - vat.max.y;
}
const GRATE_ABOVE_VAT_UNITS = grateAboveVat();

/** The fryer's soft bubble texture is drawn on a canvas, which the node test runner does not have. */
function withCanvasStub<T>(run: () => T): T {
  const document = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const context = new Proxy({} as Record<string, unknown>, { get: () => () => ({ addColorStop() {} }) });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => ({ getContext: () => context }) } });
  try {
    return run();
  } finally {
    if (document) Object.defineProperty(globalThis, 'document', document);
    else Reflect.deleteProperty(globalThis, 'document');
  }
}

const basketAt = (seconds: number, seed = 0): FryerBasketPose => {
  const out: FryerBasketPose = { lift: 0, shakeX: 0, shakeZ: 0 };
  fryerBasketPose(out, seconds, seed);
  return out;
};

const bubbleAt = (index: number, seconds: number, seed = 0): FryerBubblePose => {
  const out: FryerBubblePose = { dx: 0, dz: 0, rise: 0, alpha: 0 };
  fryerBubblePose(out, index, seconds, seed);
  return out;
};

/** Seconds into a fryer's cycle at share `p` of it, for a seed of 0. */
const at = (p: number) => p * FRYER_CYCLE_SECONDS;

test('the basket starts raised, drops onto the grate and comes back up within one cycle', () => {
  assert.equal(basketAt(0).lift, FRYER_BASKET_RAISED_UNITS);
  assert.equal(basketAt(at(0.4)).lift, FRYER_BASKET_LOWERED_UNITS);
  assert.equal(basketAt(at(0.9)).lift, FRYER_BASKET_RAISED_UNITS);
  assert.equal(FRYER_BASKET_LOWERED_UNITS, GRATE_ABOVE_VAT_UNITS, 'the lowered basket rests on the built grate');
  assert.ok(FRYER_BASKET_RAISED_UNITS > 0, 'the raised basket clears the rim');

  let previous = basketAt(0).lift;
  for (let step = 1; step <= 300; step++) {
    const lift = basketAt(at((step / 300) * 0.3)).lift;
    assert.ok(lift <= previous + 1e-9, `step ${step} goes down`);
    previous = lift;
  }
  for (let step = 1; step <= 300; step++) {
    const lift = basketAt(at(0.5 + (step / 300) * 0.3)).lift;
    assert.ok(lift >= previous - 1e-9, `step ${step} comes up`);
    previous = lift;
  }
});

test('the basket moves smoothly: no step between samples jumps, and it covers its whole range', () => {
  const samples = 6000;
  let previous = basketAt(0).lift;
  let low = Infinity;
  let high = -Infinity;
  for (let i = 1; i <= samples; i++) {
    const lift = basketAt((i / samples) * FRYER_CYCLE_SECONDS).lift;
    assert.ok(Math.abs(lift - previous) < 0.01, `sample ${i} jumps by ${Math.abs(lift - previous)}`);
    previous = lift;
    low = Math.min(low, lift);
    high = Math.max(high, lift);
  }
  assert.ok(Math.abs(low - GRATE_ABOVE_VAT_UNITS) < 1e-6, 'the lowest basket sits on the grate in the map, not through it');
  assert.ok(Math.abs(high - FRYER_BASKET_RAISED_UNITS) < 1e-6);
});

test('the shake is small and only happens while the basket rests on the grate, fading in and out so it never jumps', () => {
  let peak = 0;
  for (let i = 0; i <= 1200; i++) {
    const pose = basketAt((i / 1200) * FRYER_CYCLE_SECONDS, 0.25);
    peak = Math.max(peak, Math.hypot(pose.shakeX, pose.shakeZ));
    assert.ok(Math.hypot(pose.shakeX, pose.shakeZ) <= FRYER_SHAKE_UNITS + 1e-9);
  }
  assert.ok(peak > FRYER_SHAKE_UNITS * 0.5, 'the shake is there while the basket dwells');

  for (const p of [0, 0.1, 0.55, 0.9]) {
    const pose = basketAt(at(p));
    assert.ok(Math.abs(pose.shakeX) < 1e-12, `no shake at share ${p}`);
    assert.ok(Math.abs(pose.shakeZ) < 1e-12, `no shake at share ${p}`);
  }
  const edges = [basketAt(at(0.3)), basketAt(at(0.5))];
  for (const pose of edges) assert.ok(Math.hypot(pose.shakeX, pose.shakeZ) < 1e-6, 'the shake starts and ends at rest');
});

test('the fries go in raw, brown in the oil, darken as they come out, and loop with no jump', () => {
  const browning = (seconds: number, seed = 0) => fryerFriesBrowning(seconds, seed);
  assert.equal(browning(0), 0, 'raw as the basket goes in');
  assert.ok(Math.abs(browning(at(0.5)) - 0.5) < 1e-9, 'golden when the dwell ends');
  assert.ok(browning(at(0.7)) > 0.5 && browning(at(0.7)) < 1, 'darkening as it comes out');
  let previous = browning(0);
  for (let i = 1; i <= 6000; i++) {
    const value = browning((i / 6000) * FRYER_CYCLE_SECONDS);
    assert.ok(value >= 0 && value <= 1, `sample ${i} stays in range`);
    assert.ok(Math.abs(value - previous) < 0.01 || value === 0 || previous === 0, `sample ${i} does not jump`);
    previous = value;
  }
  for (const seed of [0, 0.37]) assert.ok(Math.abs(browning(1.3, seed) - browning(1.3 + FRYER_CYCLE_SECONDS * 2, seed)) < 1e-9, 'loops');
});

test('the cooked fries leave the basket at the top, the basket stays empty, and a raw portion grows in before it drops', () => {
  const scale = (seconds: number, seed = 0) => fryerFriesScale(seconds, seed);
  const tip = at(0.8);
  const grow = FRYER_CYCLE_SECONDS - FRYER_FRIES_GROW_SECONDS;
  assert.equal(scale(at(0.5)), 1, 'a full portion while it dwells in the oil');
  assert.ok(Math.abs(scale(tip + FRYER_FRIES_SHRINK_SECONDS)) < 1e-9, 'gone once the shrink ends');
  assert.ok(scale(tip + FRYER_FRIES_SHRINK_SECONDS / 2) > 0 && scale(tip + FRYER_FRIES_SHRINK_SECONDS / 2) < 1, 'shrinking in between');
  assert.equal(scale(at(0.9)), 0, 'the basket is empty before the raw portion arrives');
  assert.ok(Math.abs(scale(grow)) < 1e-9, 'the raw portion starts to grow in');
  assert.ok(Math.abs(scale(FRYER_CYCLE_SECONDS) - 1) < 1e-9, 'and is whole when the basket drops');
  assert.ok(FRYER_FRIES_SHRINK_SECONDS <= 0.4 + 1e-9 && FRYER_FRIES_GROW_SECONDS <= 0.4 + 1e-9, 'both take 0.4 seconds at most');

  // One portion's life, from the moment it grows in to the end of its shrink in the next cycle, never un-cooks and never jumps.
  const gone = FRYER_CYCLE_SECONDS + tip + FRYER_FRIES_SHRINK_SECONDS;
  const steps = 6000;
  let previousBrowning = 0;
  let previousScale = 0;
  for (let i = 0; i <= steps; i++) {
    const t = grow + ((gone - grow) * i) / steps;
    const s = scale(t);
    const b = fryerFriesBrowning(t, 0);
    if (s > 0) {
      assert.ok(b >= previousBrowning - 1e-9, `sample ${i} does not un-cook`);
      previousBrowning = b;
    }
    assert.ok(Math.abs(s - previousScale) < 0.02, `sample ${i} does not jump in size`);
    previousScale = s;
  }
});

test('the basket motion loops exactly, and neighbouring fryers do not dip in step', () => {
  for (const seed of [0, 0.37, 0.9]) {
    for (const t of [0.37, 4.2, -1.5]) {
      const a = basketAt(t, seed);
      const b = basketAt(t + FRYER_CYCLE_SECONDS * 3, seed);
      assert.ok(Math.abs(a.lift - b.lift) < 1e-9);
      assert.ok(Math.abs(a.shakeX - b.shakeX) < 1e-9);
      assert.ok(Math.abs(a.shakeZ - b.shakeZ) < 1e-9);
    }
  }
  assert.notEqual(basketAt(1, 0).lift, basketAt(1, 0.5).lift);
});

test('bubbles form on the oil, rise a little and break, fading in and out over their life', () => {
  const spots = new Set<string>();
  for (let index = 0; index < FRYER_BUBBLES; index++) {
    // Each bubble starts its life at its own offset, so it is invisible at the moment its life begins.
    const start = bubbleAt(index, FRYER_BUBBLE_LIFE_SECONDS * (1 - index / FRYER_BUBBLES));
    assert.ok(Math.abs(start.alpha) < 1e-12, `bubble ${index} starts invisible`);
    spots.add(`${start.dx.toFixed(4)},${start.dz.toFixed(4)}`);
    let peak = 0;
    for (let i = 0; i <= 200; i++) {
      const pose = bubbleAt(index, (i / 200) * FRYER_BUBBLE_LIFE_SECONDS);
      assert.ok(pose.alpha >= 0 && pose.alpha <= FRYER_BUBBLE_MAX_ALPHA + 1e-9);
      assert.ok(pose.rise >= 0 && pose.rise <= FRYER_BUBBLE_RISE_UNITS + 1e-9);
      assert.ok(Math.abs(pose.dx) <= FRYER_OIL_HALF_X_UNITS && Math.abs(pose.dz) <= FRYER_OIL_HALF_Z_UNITS, 'a bubble stays inside the rim');
      peak = Math.max(peak, pose.alpha);
    }
    assert.ok(Math.abs(peak - FRYER_BUBBLE_MAX_ALPHA) < 1e-6, `bubble ${index} reaches full strength`);
  }
  assert.equal(spots.size, FRYER_BUBBLES, 'bubbles scatter over the oil, none on the same spot');
  for (const t of [0.37, 2.2]) {
    const a = bubbleAt(3, t);
    const b = bubbleAt(3, t + FRYER_BUBBLE_LIFE_SECONDS * 4);
    assert.ok(Math.abs(a.rise - b.rise) < 1e-9 && Math.abs(a.alpha - b.alpha) < 1e-9, 'bubbles loop');
  }
});

const fryers: MapProp[] = [
  { kind: 'fryer', x: 0, y: 34, z: 0 },
  { kind: 'fryer', x: 28, y: 34, z: 0 },
];

test('buildProps builds the basket and the bubbles only on high, and disposes them when the tier turns off', () => withCanvasStub(() => {
  const instanced = (root: THREE.Object3D) => root.getObjectsByProperty('isInstancedMesh', true) as THREE.InstancedMesh[];
  const points = (root: THREE.Object3D) => root.getObjectsByProperty('isPoints', true) as THREE.Points[];

  const view = buildProps(fryers, () => undefined, QUALITY.performance);
  assert.equal(instanced(view.group).length, 1, 'performance keeps one static handle per fryer');
  assert.equal(instanced(view.group)[0].count, fryers.length);
  assert.equal(points(view.group).length, 0);
  view.update(0.5, 0);
  assert.equal(instanced(view.group).length, 1, 'performance builds no motion');

  let disposedHandles = 0;
  const [handle] = instanced(view.group);
  handle.geometry.addEventListener('dispose', () => { disposedHandles++; });
  (handle.material as THREE.Material).addEventListener('dispose', () => { disposedHandles++; });
  view.setQuality(QUALITY.high);
  assert.equal(disposedHandles, 2, 'the static handles free their geometry and material');
  const [basket] = instanced(view.group);
  assert.ok(basket, 'high builds one instanced basket for the fryers');
  assert.equal(basket.count, fryers.length);
  assert.equal(points(view.group).length, 2, 'bubbles and steam');
  const bubbles = points(view.group).find((p) => p.geometry.getAttribute('position').count === fryers.length * FRYER_BUBBLES);
  assert.ok(bubbles, 'one bubble per slot of each fryer');

  basket.geometry.computeBoundingBox();
  assert.ok((basket.geometry.boundingBox?.max.z ?? 0) > 10, 'the handle is part of the basket geometry on high');
  const before = Array.from(basket.instanceMatrix.array);
  view.update(1.5, 0);
  assert.notDeepEqual(Array.from(basket.instanceMatrix.array), before, 'the basket moves on high');

  let disposedBasket = 0;
  basket.geometry.addEventListener('dispose', () => { disposedBasket++; });
  view.setQuality(QUALITY.low);
  assert.equal(instanced(view.group).length, 1, 'low drops the basket and keeps the static handle');
  assert.equal(points(view.group).length, 0);
  assert.equal(disposedBasket, 1);

  view.setQuality(QUALITY.high);
  assert.equal(instanced(view.group).length, 2, 'high rebuilds the basket and the fries on the switch back');

  assert.equal(instanced(buildProps([], () => undefined, QUALITY.high).group).length, 0, 'no fryers, nothing built');
}));
