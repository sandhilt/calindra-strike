import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AURA_PULSE_RATE,
  BATATA_PULSE_RATE,
  GLOW_GOLD_OPACITY,
  GLOW_GOLD_SWING,
  GLOW_RED_OPACITY,
  GLOW_RED_SWING,
  carrapetaAuraLook,
} from '../src/game/render/carrapeta-aura-look.ts';

function sweep(seconds: number, step: number): number[] {
  return Array.from({ length: Math.round(seconds / step) + 1 }, (_, i) => i * step);
}

/** The calm floor ring as the game has always drawn it, so calm changes nothing. */
function calmRing(elapsed: number): { opacity: number; scale: number } {
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5);
  return { opacity: 0.6 + 0.4 * pulse, scale: 1 + 0.2 * pulse };
}

test('calm is the gold floor ring exactly as before, with no red', () => {
  for (const t of sweep(4, 0.05)) {
    const look = carrapetaAuraLook(false, t);
    assert.deepEqual(look.gold, calmRing(t), `gold at ${t}`);
    assert.equal(look.red, null, `no red floor ring at ${t}`);
    assert.equal(look.glow.red, null, `no red haze at ${t}`);
  }
});

test('the gold layer is the same in calm and during Batata Quente', () => {
  for (const t of sweep(4, 0.05)) {
    assert.deepEqual(carrapetaAuraLook(true, t).gold, carrapetaAuraLook(false, t).gold, `gold at ${t}`);
    assert.equal(carrapetaAuraLook(true, t).glow.gold, carrapetaAuraLook(false, t).glow.gold, `gold haze at ${t}`);
  }
});

test('Batata Quente adds a red floor ring and a red haze that stay visible', () => {
  for (const t of sweep(4, 0.05)) {
    const look = carrapetaAuraLook(true, t);
    assert.ok(look.red, `red floor ring at ${t}`);
    assert.ok(look.red.opacity > 0 && look.red.opacity <= 1, `red opacity ${look.red.opacity} at ${t}`);
    assert.ok(look.red.scale > 0, `red scale at ${t}`);
    assert.ok(look.glow.red !== null && look.glow.red > 0 && look.glow.red <= 1, `red haze ${look.glow.red} at ${t}`);
  }
});

test('the red layers pulse out of phase with the gold: red is low when gold peaks and high when it dims', () => {
  const goldPeak = Math.PI / (2 * AURA_PULSE_RATE);
  const goldTrough = (3 * Math.PI) / (2 * AURA_PULSE_RATE);
  const peak = carrapetaAuraLook(true, goldPeak);
  const trough = carrapetaAuraLook(true, goldTrough);
  assert.ok(peak.gold.opacity > trough.gold.opacity, 'gold is brightest at its peak time');
  assert.ok(peak.red && trough.red && peak.red.opacity < trough.red.opacity, 'floor ring');
  assert.ok(peak.glow.red !== null && trough.glow.red !== null && peak.glow.red < trough.glow.red, 'haze');
});

test('the red pulse is a little faster than the gold one', () => {
  assert.ok(BATATA_PULSE_RATE > AURA_PULSE_RATE);
  assert.ok(BATATA_PULSE_RATE < AURA_PULSE_RATE * 1.5);
});

test('every value stays in its bounds over a long stretch', () => {
  for (const frenzy of [false, true]) {
    for (const t of sweep(60, 0.01)) {
      const look = carrapetaAuraLook(frenzy, t);
      assert.ok(look.gold.opacity >= 0 && look.gold.opacity <= 1, `gold opacity at ${t}`);
      assert.ok(Math.abs(look.glow.gold - GLOW_GOLD_OPACITY) <= GLOW_GOLD_SWING + 1e-12, `gold haze ${look.glow.gold} at ${t}`);
      if (look.glow.red !== null) assert.ok(Math.abs(look.glow.red - GLOW_RED_OPACITY) <= GLOW_RED_SWING + 1e-12, `red haze at ${t}`);
    }
  }
});

test('time 0 is the steady look performance holds: the mid values of each pulse', () => {
  const steady = carrapetaAuraLook(true, 0);
  assert.deepEqual(steady.gold, { opacity: 0.8, scale: 1.1 });
  assert.ok(steady.red !== null);
  assert.ok(Math.abs(steady.red.opacity - 0.45) < 1e-9, `red floor ring ${steady.red.opacity}`);
  assert.ok(Math.abs(steady.glow.gold - (GLOW_GOLD_OPACITY + GLOW_GOLD_SWING / 2)) < 1e-9);
  assert.ok(steady.glow.red !== null && Math.abs(steady.glow.red - (GLOW_RED_OPACITY + GLOW_RED_SWING / 2)) < 1e-9);
});
