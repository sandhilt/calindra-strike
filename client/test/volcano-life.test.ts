import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { QUALITY } from '../src/game/render/quality.ts';
import {
  EMBER_BASE_PER_S, EMBER_BRASAS_PER_S, LIFE_GRAVITY_UNITS, SMALL_ERUPTION_GAP_MIN_MS, SMALL_ERUPTION_GAP_SPAN_MS, SMALL_ERUPTION_LIFE_MS, SMALL_GLOW_MS,
  BUBBLE_GLOW_PEAK, SmallEruptions, apexSpeedUnits, bubbleGlow, bubbleStretchShare, coneSurfaceUnits, emberRatePerSecond, fountainVelocity, smallGlowShare,
  swellShare, sprayRgb, unitHash, volcanoNear,
} from '../src/game/render/volcano-life.ts';

/** The first start, found by walking the clock (the gap is seeded). */
function firstStartOf(schedule: SmallEruptions): number {
  for (let t = 0; ; t += 50) {
    const e = schedule.at(t);
    if (e) return e.startMs;
  }
}

describe('the small eruptions', () => {
  it('spaces them 12 to 25 seconds apart, the same for every player of a seed', () => {
    const a = new SmallEruptions(7);
    // Walk the schedule: each start is one gap after the last, inside the range.
    const starts: number[] = [];
    for (let t = 0; starts.length < 40; t += 100) {
      const e = a.at(t);
      if (e && (starts.length === 0 || starts[starts.length - 1] !== e.startMs)) starts.push(e.startMs);
    }
    for (let i = 0; i < starts.length; i++) {
      const gap = starts[i] - (i === 0 ? 0 : starts[i - 1]);
      assert.ok(gap >= SMALL_ERUPTION_GAP_MIN_MS && gap < SMALL_ERUPTION_GAP_MIN_MS + SMALL_ERUPTION_GAP_SPAN_MS, `gap ${gap}`);
    }
    const again = new SmallEruptions(7);
    for (const t of [5000, 30_000, 90_000, 200_000]) assert.deepEqual(again.at(t), a.at(t));
  });

  it('gives another match another schedule', () => {
    const one = new SmallEruptions(1);
    const two = new SmallEruptions(2);
    const first = (s: SmallEruptions) => { for (let t = 0; ; t += 50) { const e = s.at(t); if (e) return e.startMs; } };
    assert.notEqual(first(one), first(two));
  });

  it('is quiet before the first eruption and after its puff', () => {
    const schedule = new SmallEruptions(3);
    const firstStart = firstStartOf(schedule);
    assert.ok(firstStart >= SMALL_ERUPTION_GAP_MIN_MS);
    assert.equal(schedule.at(firstStart - 1), null);
    const at = schedule.at(firstStart + 100);
    assert.ok(at);
    assert.equal(at.index, 0);
    assert.equal(at.ageMs, 100);
    assert.equal(schedule.at(firstStart + SMALL_ERUPTION_LIFE_MS), null);
  });
});

describe('the cone', () => {
  it('lands a block on the lake, a tier top, or the anvil', () => {
    assert.equal(coneSurfaceUnits(0, 0), 96 + 4 * 24 + 4, 'the lake sits on the 4-unit lava box');
    assert.equal(coneSurfaceUnits(30, -10), 96 + 4 * 24 - 0, 'the top tier reaches 40 units');
    assert.equal(coneSurfaceUnits(0, 80), 96 + 24, 'the bottom tier reaches 88 units');
    assert.equal(coneSurfaceUnits(0, 200), 96);
  });
});

describe('the launch', () => {
  it('climbs to the apex it asks for', () => {
    const v = apexSpeedUnits(100);
    assert.ok(Math.abs(v * v / (2 * LIFE_GRAVITY_UNITS) - 100) < 1e-6);
  });

  it('spreads a fountain block over the distance it aims at', () => {
    const v = fountainVelocity(200, 120, 0.5);
    assert.ok(Math.abs(Math.hypot(v.vx, v.vz) * (v.vy / LIFE_GRAVITY_UNITS + Math.sqrt((2 * 260) / LIFE_GRAVITY_UNITS)) - 120) < 1e-6);
  });
});

describe('the swell and the glow', () => {
  it('swells a bubble from nothing to full and holds it there', () => {
    assert.equal(swellShare(0, 1000), 0);
    assert.equal(swellShare(1000, 1000), 1);
    assert.ok(swellShare(500, 1000) > 0.4 && swellShare(500, 1000) < 0.6);
  });

  it('flares the small eruption glow and lets it die in under a second', () => {
    assert.equal(smallGlowShare(0), 1);
    assert.equal(smallGlowShare(SMALL_GLOW_MS), 0);
    assert.equal(smallGlowShare(-5), 0);
  });
});

describe('the embers and the idle rule', () => {
  it('draws more embers in the brasas climate and none when the tier is off', () => {
    assert.equal(emberRatePerSecond(0, 1), EMBER_BASE_PER_S);
    assert.equal(emberRatePerSecond(1, 1), EMBER_BASE_PER_S + EMBER_BRASAS_PER_S);
    assert.equal(emberRatePerSecond(1, 0), 0);
    assert.ok(emberRatePerSecond(1, 1) > 2 * emberRatePerSecond(0, 1));
  });

  it('stops working when the camera is far from the crater', () => {
    assert.equal(volcanoNear(400), true);
    assert.equal(volcanoNear(4000), false);
  });
});

describe('the seeded hash', () => {
  it('stays in 0..1 and is repeatable', () => {
    for (let k = 0; k < 100; k++) {
      const u = unitHash(9, k);
      assert.ok(u >= 0 && u < 1);
      assert.equal(unitHash(9, k), u);
    }
  });
});

describe('the living volcano tiers', () => {
  it('is full on high, half on low, and not built on performance', () => {
    assert.equal(QUALITY.high.volcanoLife, 1);
    assert.equal(QUALITY.low.volcanoLife, 0.5);
    assert.equal(QUALITY.performance.volcanoLife, 0);
  });
});

describe('the bubbles', () => {
  it('stretch from a low cap to a tall dome as they swell, and stay within the range', () => {
    assert.equal(bubbleStretchShare(0), 0.3);
    assert.equal(bubbleStretchShare(1), 1);
    assert.ok(bubbleStretchShare(0.5) > bubbleStretchShare(0.2));
    assert.equal(bubbleStretchShare(-1), 0.3);
    assert.equal(bubbleStretchShare(2), 1);
  });

  it('turn bright as they swell, peaking past 1 as they burst', () => {
    assert.equal(bubbleGlow(0), 1);
    assert.equal(bubbleGlow(1), BUBBLE_GLOW_PEAK);
    assert.ok(bubbleGlow(0.5) < bubbleGlow(0.9));
    assert.ok(BUBBLE_GLOW_PEAK > 1);
  });
});

describe('the performance tier', () => {
  it('builds none of the living volcano: its blocks, bubbles, embers, ash and crater glow are all at zero', () => {
    const tier = QUALITY.performance;
    assert.equal(tier.volcanoLife, 0);
    assert.equal(tier.eruptionFx, 0);
    assert.equal(tier.weatherParticles, 0);
    assert.equal(tier.ventSmoke, false);
    assert.equal(emberRatePerSecond(1, tier.volcanoLife), 0);
  });
});

describe('the fountain drops', () => {
  it('are white-yellow at the vent and dark red once they have cooled, in range', () => {
    const hot = sprayRgb(0);
    const cool = sprayRgb(1);
    assert.ok(hot[2] > cool[2]);
    assert.ok(cool[0] < 0.5 && hot[0] === 1);
    assert.deepEqual(sprayRgb(-1), hot);
    assert.deepEqual(sprayRgb(2), cool);
  });
});
