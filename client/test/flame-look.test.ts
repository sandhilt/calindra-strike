import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FLAME_CORE_BRIGHTNESS,
  FLAME_CORE_HEIGHT_UNITS,
  FLAME_CORE_TOP_RADIUS_UNITS,
  FLAME_GOLD_LAYER,
  FLAME_LEAN,
  FLAME_RED_LAYER,
  FLAME_RING_RADIUS_UNITS,
  FLAME_RISE_RATE,
  FLAME_RISE_SWING,
  FLAME_SPIN_SWING,
  FLAME_SWAY_SWING,
  FLAME_SWIRL,
  FLAME_TONGUE_COUNT,
  FLAME_TONGUE_HEIGHT_UNITS,
  flameMesh,
  flameMotion,
  flameTongues,
} from '../src/game/render/flame-look.ts';

function sweep(seconds: number, step: number): number[] {
  return Array.from({ length: Math.round(seconds / step) + 1 }, (_, i) => i * step);
}

/** Vertices as [x, y, z, shade] rows, three per triangle. */
function rows(): number[][] {
  const { positions, shades } = flameMesh();
  return shades.map((shade, i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2], shade]);
}

test('the tongues stand evenly round the body, the tallest at the full height', () => {
  const tongues = flameTongues();
  assert.equal(tongues.length, FLAME_TONGUE_COUNT);
  tongues.forEach((tongue, i) => {
    assert.ok(Math.abs(tongue.angle - (i / FLAME_TONGUE_COUNT) * Math.PI * 2) < 1e-9, `angle ${i}`);
    assert.ok(tongue.height > 0 && tongue.height <= FLAME_TONGUE_HEIGHT_UNITS, `height ${tongue.height}`);
  });
  assert.equal(Math.max(...tongues.map((tongue) => tongue.height)), FLAME_TONGUE_HEIGHT_UNITS);
});

test('the tongue swirl alternates its sign, so the ring curls both ways', () => {
  const swirls = flameTongues().map((tongue) => Math.sign(tongue.swirl));
  assert.ok(swirls.includes(1) && swirls.includes(-1));
  for (let i = 1; i < swirls.length; i++) assert.notEqual(swirls[i], swirls[i - 1], `neighbours ${i - 1} and ${i} turn apart`);
});

test('the mesh is whole triangles: three vertices of three coordinates, one shade per vertex', () => {
  const { positions, shades } = flameMesh();
  assert.equal(positions.length % 9, 0, 'nine numbers per triangle');
  assert.equal(positions.length / 3, shades.length, 'one shade per vertex');
  for (const shade of shades) assert.ok(shade >= 0 && shade <= 1, `shade ${shade}`);
});

test('the flame is bright at the feet and black above them, so additive blending fades it into the air', () => {
  const all = rows();
  const feet = all.filter(([, y]) => y === 0).map(([, , , shade]) => shade);
  const above = all.filter(([, y]) => y > 0).map(([, , , shade]) => shade);
  assert.ok(feet.every((shade) => shade === 1 || shade === FLAME_CORE_BRIGHTNESS), 'the feet are lit');
  assert.ok(feet.includes(1), 'tongue bases are full bright');
  assert.ok(feet.includes(FLAME_CORE_BRIGHTNESS), 'the core is dimmer than the tongues');
  assert.ok(above.every((shade) => shade === 0), 'every point above the feet is a dark tip or core top');
});

test('nothing rises above the tallest tongue or the core, and nothing reaches past the ring with its curl', () => {
  const reach = FLAME_RING_RADIUS_UNITS + FLAME_TONGUE_HEIGHT_UNITS * (FLAME_LEAN + Math.abs(FLAME_SWIRL));
  for (const [x, y, z] of rows()) {
    assert.ok(y >= 0 && y <= Math.max(FLAME_TONGUE_HEIGHT_UNITS, FLAME_CORE_HEIGHT_UNITS), `height ${y}`);
    assert.ok(Math.hypot(x, z) <= reach + 1e-9, `reach ${Math.hypot(x, z)}`);
  }
});

test('the core narrows toward the head', () => {
  const coreTop = rows().filter(([, y]) => y === FLAME_CORE_HEIGHT_UNITS).map(([x, , z]) => Math.hypot(x, z));
  assert.ok(coreTop.length > 0);
  for (const radius of coreTop) assert.ok(Math.abs(radius - FLAME_CORE_TOP_RADIUS_UNITS) < 1e-9, `top radius ${radius}`);
});

test('the mesh is the same every time it is built, so holders and layers can share it', () => {
  assert.deepEqual(flameMesh(), flameMesh());
});

test('a steady tier reads the same flame every frame: the rest scale and no turn', () => {
  assert.deepEqual(flameMotion(0), { rise: 1, sway: 1, spin: 0 });
  assert.deepEqual(flameMotion(0, FLAME_RED_LAYER), flameMotion(0, FLAME_RED_LAYER));
});

test('the flicker stays inside its swings around the layer rest size', () => {
  for (const layer of [FLAME_GOLD_LAYER, FLAME_RED_LAYER]) {
    for (const t of sweep(30, 0.01)) {
      const motion = flameMotion(t, layer);
      assert.ok(Math.abs(motion.rise - layer.rise) <= layer.rise * FLAME_RISE_SWING + 1e-12, `rise at ${t}`);
      assert.ok(Math.abs(motion.sway - layer.sway) <= layer.sway * FLAME_SWAY_SWING + 1e-12, `sway at ${t}`);
      assert.ok(Math.abs(motion.spin) <= FLAME_SPIN_SWING + 1e-12, `spin at ${t}`);
    }
  }
});

test('the red layer rests larger than the gold one and clears its whole swing', () => {
  assert.ok(FLAME_RED_LAYER.rise > 1 + FLAME_RISE_SWING, 'taller than the gold swing');
  assert.ok(FLAME_RED_LAYER.sway > 1 + FLAME_SWAY_SWING, 'wider than the gold swing');
});

test('the red layer flickers half a turn out of phase with the gold one', () => {
  for (const t of sweep(4, 0.05)) {
    const gold = flameMotion(t, FLAME_GOLD_LAYER);
    const red = flameMotion(t, { ...FLAME_GOLD_LAYER, phase: Math.PI });
    assert.ok(Math.abs(gold.rise - 1 + (red.rise - 1)) < 1e-9, `opposite swings at ${t}`);
  }
  const peak = Math.PI / (2 * FLAME_RISE_RATE);
  assert.ok(flameMotion(peak, FLAME_GOLD_LAYER).rise > flameMotion(peak, { ...FLAME_GOLD_LAYER, phase: Math.PI }).rise, 'the gold peaks while the red dips');
});
