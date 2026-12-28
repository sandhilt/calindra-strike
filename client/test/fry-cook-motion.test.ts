import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { FRY_COOK_STANDOFF_UNITS, getMaps, type MapProp } from '@calindra-strike/shared';
import { buildProps } from '../src/game/render/props.ts';
import { armMatrix } from '../src/game/render/prop-models.ts';
import {
  BASKET_GRIP_HEIGHT_UNITS,
  BASKET_GRIP_REACH_UNITS,
  FRY_CYCLE_SECONDS,
  FRYER_BASKET_LOWERED_UNITS,
  FRYER_BASKET_RAISED_UNITS,
  SHOULDER_X_UNITS,
  SHOULDER_Y_UNITS,
  fistOffset,
  fryBasketAt,
  fryCookFrame,
  fryHandSeed,
  newFryCookFrame,
  type FryBasketPose,
  type FryCookFrame,
} from '../src/game/render/prop-motion.ts';
import { QUALITY } from '../src/game/render/quality.ts';

/*
 * A fry cook's hand and the basket it holds are one position: the hand's fist (the point of the hand that closes on the grip)
 * is checked against the grip of the basket it works, on every map, in the mirrored halves too, at every sampled moment in
 * which the basket moves. The arm is drawn by `armMatrix` (the same matrix the renderer uses), so the test reads the drawn hand.
 */

/** The fist as the arm model draws it: the point of the hand that closes on the grip, in the arm's own frame (units). */
const FIST_LOCAL = new THREE.Vector3(1.4, -20, 0);
/** How close a hand must be to its grip while the basket moves (units). */
const GRIP_TOLERANCE_UNITS = 1;
/** Sampling step of one cycle (seconds). */
const STEP_SECONDS = 0.05;
const TWO_CYCLES = 2 * FRY_CYCLE_SECONDS;

const UP = new THREE.Vector3(0, 1, 0);

/** Where a basket's grip is in the world, from its fryer's place and turn and the basket's pose. */
function gripWorld(fryer: Extract<MapProp, { kind: 'fryer' }>, basket: FryBasketPose): THREE.Vector3 {
  return new THREE.Vector3(basket.x, basket.lift + BASKET_GRIP_HEIGHT_UNITS, basket.z + BASKET_GRIP_REACH_UNITS)
    .applyAxisAngle(UP, fryer.yaw)
    .add(new THREE.Vector3(fryer.x, fryer.y, fryer.z));
}

/** The fist of a staff member's arm, in the world, for the hand pose of one frame. */
type Placed = { x: number; y: number; z: number; yaw: number };

function fistWorld(cook: Placed, side: 1 | -1, frame: FryCookFrame): THREE.Vector3 {
  const matrix = armMatrix(new THREE.Matrix4(), cook, side, frame.hand);
  return FIST_LOCAL.clone().applyMatrix4(matrix);
}

test('the arm model draws the fist where the pure arm math puts it', () => {
  for (const side of [1, -1] as const) {
    for (const pitch of [-0.4, 0, 0.3, 1.2, 2.2]) {
      for (const roll of [-0.5, 0, 0.7]) {
        const world = fistWorld({ x: 0, y: 0, z: 0, yaw: 0 }, side, { hand: { pitch, roll }, basket: { pitch, roll }, lift: 0 });
        const offset = fistOffset({ x: 0, y: 0, z: 0 }, side, pitch, roll);
        assert.ok(Math.abs(world.x - (side * SHOULDER_X_UNITS + offset.x)) < 1e-6, `x ${side} ${pitch} ${roll}`);
        assert.ok(Math.abs(world.y - (SHOULDER_Y_UNITS + offset.y)) < 1e-6, `y ${side} ${pitch} ${roll}`);
        assert.ok(Math.abs(world.z - offset.z) < 1e-6, `z ${side} ${pitch} ${roll}`);
      }
    }
  }
});

test('the basket rests on the grate and hangs on the hook at the heights the kitchen gives it', () => {
  for (const side of [1, -1] as const) {
    const frame = newFryCookFrame();
    const seed = fryHandSeed(side);
    const basket: FryBasketPose = { x: 0, lift: 0, z: 0 };
    let low = Infinity;
    let high = -Infinity;
    for (let t = 0; t <= TWO_CYCLES; t += STEP_SECONDS) {
      fryCookFrame(frame, side, t, seed);
      fryBasketAt(basket, side, frame.basket);
      low = Math.min(low, basket.lift);
      high = Math.max(high, basket.lift);
    }
    assert.ok(Math.abs(low - FRYER_BASKET_LOWERED_UNITS) < 0.01, `lowest ${low}`);
    // The shake rolls the hand by a few hundredths of a radian, so the top is a fraction of a unit above the hook's height.
    assert.ok(Math.abs(high - FRYER_BASKET_RAISED_UNITS) < 0.1, `highest ${high}`);
  }
});

test('a cook holds the basket where it is lowered at the middle of the fryer, one pitch away from the other hand', () => {
  for (const side of [1, -1] as const) {
    const frame = newFryCookFrame();
    fryCookFrame(frame, side, 0, fryHandSeed(side));
    const basket: FryBasketPose = { x: 0, lift: 0, z: 0 };
    fryBasketAt(basket, side, frame.basket);
    assert.ok(Math.abs(basket.x) < 0.01 && Math.abs(basket.z) < 0.01, `basket on the vat centre, ${basket.x}, ${basket.z}`);
  }
});

for (const map of getMaps()) {
  const fryers = map.props.filter((p): p is Extract<MapProp, { kind: 'fryer' }> => p.kind === 'fryer');
  const cooks = map.props.filter((p): p is Extract<MapProp, { kind: 'staff' }> => p.kind === 'staff' && p.role === 'fryCook');
  if (fryers.length === 0) continue;

  test(`${map.id}: each worked basket moves only in its fry cook's hand, and the hand holds the grip while it moves`, () => {
    const worked = fryers.filter((f) => f.hand !== undefined);
    assert.ok(worked.length > 0, 'the map has baskets a cook works');
    const problems: string[] = [];
    for (const fryer of worked) {
      const side = fryer.hand === 'right' ? 1 : -1;
      const cook = cooks
        .filter((c) => c.fryHands?.includes(fryer.hand as 'left' | 'right'))
        .sort((a, b) => Math.hypot(a.x - fryer.x, a.z - fryer.z) - Math.hypot(b.x - fryer.x, b.z - fryer.z))[0];
      if (!cook) { problems.push(`no fry cook for the ${fryer.hand} hand at ${fryer.x}, ${fryer.z}`); continue; }
      const seed = fryHandSeed(side);
      const frame = newFryCookFrame();
      const before: FryBasketPose = { x: 0, lift: 0, z: 0 };
      const after: FryBasketPose = { x: 0, lift: 0, z: 0 };
      for (let t = 0; t <= TWO_CYCLES; t += STEP_SECONDS) {
        fryCookFrame(frame, side, t, seed);
        fryBasketAt(before, side, frame.basket);
        fryCookFrame(frame, side, t + STEP_SECONDS, seed);
        fryBasketAt(after, side, frame.basket);
        fryCookFrame(frame, side, t, seed);
        const moves = Math.abs(after.lift - before.lift) > 1e-9 || Math.abs(after.x - before.x) > 1e-9 || Math.abs(after.z - before.z) > 1e-9;
        const raised = frame.lift > 1e-9;
        if (!moves && !raised) continue;
        const grip = gripWorld(fryer, before);
        const hand = fistWorld(cook, side, frame);
        const gap = grip.distanceTo(hand);
        if (gap >= GRIP_TOLERANCE_UNITS) problems.push(`${map.id} fryer ${fryer.x},${fryer.z} t=${t.toFixed(2)} gap ${gap.toFixed(2)}`);
      }
    }
    assert.deepEqual(problems.slice(0, 20), []);
  });

  test(`${map.id}: a fry cook has a hand for each basket it works, and a basket it does not work has no hand`, () => {
    for (const cook of cooks) {
      assert.ok(cook.fryHands && cook.fryHands.length > 0, 'every fry cook works a basket');
      for (const hand of cook.fryHands ?? []) {
        const fryer = fryers.find((f) => f.hand === hand && Math.hypot(f.x - cook.x, f.z - cook.z) < 40);
        assert.ok(fryer, `${hand} hand of the cook at ${cook.x}, ${cook.z} works a fryer`);
      }
    }
    for (const fryer of fryers.filter((f) => f.hand !== undefined)) {
      const cook = cooks.find((c) => c.fryHands?.includes(fryer.hand as 'left' | 'right') && Math.hypot(c.x - fryer.x, c.z - fryer.z) < 40);
      assert.ok(cook, `the ${fryer.hand} basket at ${fryer.x}, ${fryer.z} has its cook`);
    }
  });
}

/** A fry cook and the two baskets it works, in the fryer's own frame. */
const cookAndFryers: MapProp[] = [
  { kind: 'staff', x: 0, y: 0, z: FRY_COOK_STANDOFF_UNITS + 17, yaw: 0, role: 'fryCook', uniform: 'kfg', fryHands: ['left', 'right'] },
  { kind: 'fryer', x: -14, y: 34, z: 17, yaw: 0, hand: 'left' },
  { kind: 'fryer', x: 14, y: 34, z: 17, yaw: 0, hand: 'right' },
  { kind: 'fryer', x: 42, y: 34, z: 17, yaw: 0 },
];

function sleevesOf(root: THREE.Object3D): THREE.InstancedMesh {
  // Three fryers, so the basket and the fries have three instances and the arms are the only two.
  const [sleeves] = (root.getObjectsByProperty('isInstancedMesh', true) as THREE.InstancedMesh[]).filter((m) => m.count === 2);
  assert.ok(sleeves, 'the cook has two arms');
  return sleeves;
}

function withCanvas<T>(run: () => T): T {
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

test('on the high tier the cook\'s working hand moves with the basket', () => withCanvas(() => {
  const view = buildProps(cookAndFryers, () => undefined, QUALITY.high);
  const sleeves = sleevesOf(view.group);
  const before = Array.from(sleeves.instanceMatrix.array);
  view.update(2.5, 0);
  assert.notDeepEqual(Array.from(sleeves.instanceMatrix.array), before, 'the arms move on high');
}));

test('on the low and performance tiers the cook holds the grip on the grate and nothing moves', () => withCanvas(() => {
  for (const profile of [QUALITY.low, QUALITY.performance]) {
    const view = buildProps(cookAndFryers, () => undefined, profile);
    const sleeves = sleevesOf(view.group);
    const before = Array.from(sleeves.instanceMatrix.array);
    view.update(2.5, 0);
    assert.deepEqual(Array.from(sleeves.instanceMatrix.array), before, 'the arms rest on the grip');
  }
}));

test('the basket is lifted at least 12 units off the grate, so the lift reads from the customer side', () => {
  assert.ok(FRYER_BASKET_RAISED_UNITS - FRYER_BASKET_LOWERED_UNITS >= 12);
});
