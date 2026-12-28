import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { MapProp } from '@calindra-strike/shared';
import { buildProps } from '../src/game/render/props.ts';
import {
  BASKET_GRIP_HEIGHT_UNITS,
  FRYER_BASKET_LOWERED_UNITS,
  FRYER_BASKET_RAISED_UNITS,
  FRYER_BUBBLES,
  FRYER_BUBBLE_LIFE_SECONDS,
  FRYER_BUBBLE_MAX_ALPHA,
  FRYER_BUBBLE_RISE_UNITS,
  FRYER_OIL_HALF_X_UNITS,
  FRYER_OIL_HALF_Z_UNITS,
  FRY_CYCLE_SECONDS,
  fryerBubblePose,
  fryerFriesBrowning,
  fryerFriesScale,
  type FryerBubblePose,
} from '../src/game/render/prop-motion.ts';
import { QUALITY } from '../src/game/render/quality.ts';
import { MapBuilder, type Box } from '@calindra-strike/shared';
import { buildKitchen } from '../../shared/src/maps/shopping-kitchens.ts';
import { Room } from '../../shared/src/maps/room.ts';

/** The oil's surface and the rim's top above the vat top, read from the built kitchen, not from the motion's own constants. */
function vatHeights(): { oil: number; rim: number } {
  const b = new MapBuilder();
  buildKitchen(new Room(b, 0, 0, 0), 'kfg');
  const size = (box: Box) => [box.max.x - box.min.x, box.max.z - box.min.z] as const;
  const vat = b.boxes.find((box) => { const [w, d] = size(box); return w === 24 && d === 32; });
  assert.ok(vat, 'the kitchen builds a fryer vat');
  const inside = b.boxes.filter((box) => box.min.y >= vat.max.y && box.min.x >= vat.min.x && box.max.x <= vat.max.x && box.max.z <= vat.max.z && box.min.z >= vat.min.z);
  const oil = inside.find((box) => { const [w, d] = size(box); return w === 20 && d === 26; });
  const rims = inside.filter((box) => Math.abs(box.max.y - box.min.y - 4) < 1e-6);
  assert.ok(oil, 'the vat has oil');
  assert.equal(rims.length, 4, 'the vat has a rim on each side');
  return { oil: oil.max.y - vat.max.y, rim: Math.max(...rims.map((r) => r.max.y)) - vat.max.y };
}

test('the lowered basket dips under the oil, its handle clears the rim, and raised it hangs clear of both', () => {
  const { oil, rim } = vatHeights();
  assert.ok(FRYER_BASKET_LOWERED_UNITS < oil - 3, 'the bottom of the basket is well under the oil');
  assert.ok(FRYER_BASKET_LOWERED_UNITS + BASKET_GRIP_HEIGHT_UNITS - 1 > rim, 'the handle passes over the rim');
  assert.ok(FRYER_BASKET_RAISED_UNITS > rim, 'the raised basket drains over the rim');
});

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

const bubbleAt = (index: number, seconds: number): FryerBubblePose => {
  const out: FryerBubblePose = { dx: 0, dz: 0, rise: 0, alpha: 0 };
  fryerBubblePose(out, index, seconds, 0);
  return out;
};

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
});

test('the fries shrink as the basket is tipped out and grow back raw before it drops, browning as they fry', () => {
  for (const seed of [0, 0.5]) {
    let previousBrowning = 0;
    let previousScale = 1;
    const steps = 4000;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * FRY_CYCLE_SECONDS;
      const scale = fryerFriesScale(t, seed);
      const browning = fryerFriesBrowning(t, seed);
      assert.ok(scale >= 0 && scale <= 1 && browning >= 0 && browning <= 1, `sample ${i} in range`);
      assert.ok(Math.abs(scale - previousScale) < 0.05, `sample ${i} does not jump in size`);
      if (scale > 0 && previousScale > 0) assert.ok(browning >= previousBrowning - 1e-9 || browning === 0, `sample ${i} does not un-cook`);
      previousBrowning = browning;
      previousScale = scale;
    }
    assert.equal(fryerFriesScale(0, seed), fryerFriesScale(FRY_CYCLE_SECONDS, seed), 'the fries loop');
  }
});

const fryers: MapProp[] = [
  { kind: 'fryer', x: 0, y: 34, z: 0, yaw: 0, hand: 'right' },
  { kind: 'fryer', x: 28, y: 34, z: 0, yaw: 0 },
];

function instancedWithCount(root: THREE.Object3D, count: number): THREE.InstancedMesh[] {
  return (root.getObjectsByProperty('isInstancedMesh', true) as THREE.InstancedMesh[]).filter((m) => m.count === count);
}

test('buildProps builds the basket and the bubbles only on high, and disposes them when the tier turns off', () => withCanvasStub(() => {
  const instanced = (root: THREE.Object3D) => root.getObjectsByProperty('isInstancedMesh', true) as THREE.InstancedMesh[];
  const points = (root: THREE.Object3D) => root.getObjectsByProperty('isPoints', true) as THREE.Points[];

  const view = buildProps(fryers, () => undefined, QUALITY.performance);
  assert.equal(instanced(view.group).length, 1, 'performance keeps one still basket per fryer');
  assert.equal(instanced(view.group)[0].count, fryers.length);
  assert.equal(points(view.group).length, 0);
  view.update(0.5, 0);
  assert.equal(instanced(view.group).length, 1, 'performance builds no motion');

  let disposedHandles = 0;
  const [handle] = instanced(view.group);
  handle.geometry.addEventListener('dispose', () => { disposedHandles++; });
  (handle.material as THREE.Material).addEventListener('dispose', () => { disposedHandles++; });
  view.setQuality(QUALITY.high);
  assert.equal(disposedHandles, 2, 'the still baskets free their geometry and material');
  const [basket] = instanced(view.group);
  assert.ok(basket, 'high builds one instanced basket for the fryers');
  assert.equal(basket.count, fryers.length);
  assert.equal(points(view.group).length, 2, 'bubbles and steam');
  const bubbles = points(view.group).find((p) => p.geometry.getAttribute('position').count === fryers.length * FRYER_BUBBLES);
  assert.ok(bubbles, 'one bubble per slot of each fryer');

  basket.geometry.computeBoundingBox();
  assert.ok((basket.geometry.boundingBox?.max.z ?? 0) > 10, 'the handle is part of the basket geometry on high');
  const before = Array.from(basket.instanceMatrix.array);
  // The right hand lifts its basket from the cycle's 7.0 s to 8.2 s, so 7.5 s is mid-lift.
  view.update(7.5, 0);
  assert.notDeepEqual(Array.from(basket.instanceMatrix.array), before, 'the basket moves on high');

  let disposedBasket = 0;
  basket.geometry.addEventListener('dispose', () => { disposedBasket++; });
  view.setQuality(QUALITY.low);
  assert.equal(instanced(view.group).length, 1, 'low drops the basket and keeps the still one');
  assert.equal(points(view.group).length, 0);
  assert.equal(disposedBasket, 1);

  view.setQuality(QUALITY.high);
  assert.equal(instanced(view.group).length, 2, 'high rebuilds the basket and the fries on the switch back');

  assert.equal(instanced(buildProps([], () => undefined, QUALITY.high).group).length, 0, 'no fryers, nothing built');
}));

test('a fryer no fry cook holds keeps its basket still on the high tier', () => withCanvasStub(() => {
  const view = buildProps(fryers, () => undefined, QUALITY.high);
  const basket = instancedWithCount(view.group, fryers.length)[0];
  const idle = 1; // the second fryer has no hand
  const snapshot = (): number[] => Array.from(basket.instanceMatrix.array.slice(idle * 16, idle * 16 + 16));
  const first = snapshot();
  for (const dt of [0.3, 1.7, 2.9]) view.update(dt, 0);
  assert.deepEqual(snapshot(), first, 'the unworked basket rests in the oil');
}));
