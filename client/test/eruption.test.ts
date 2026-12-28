import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ERUPTION_FLOOD_HEIGHT_UNITS, ERUPTION_FLOOD_SECONDS, ERUPTION_WARNING_SECONDS } from '@calindra-strike/shared';
import { QUALITY } from '../src/game/render/quality.ts';
import { gradeForEruption } from '../src/game/render/eruption-look.ts';
import { createLook, type DayLook } from '../src/game/render/day-look.ts';
import {
  CALM_TITLE, FLOOD_TITLE, LAVA_BELOW_FLOOR_UNITS, LAVA_RISE_MS, SOOT_CLEAR_MS, WARNING_TITLE, eruptionBanner, eruptionBannerMs,
  eruptionCalmBanner, eruptionIdle, eruptionMood, eruptionViewOf, floodShare, lavaLevelUnits, quakeOffset, type EruptionView,
} from '../src/game/eruption.ts';

// The server's clock in ms: a flood that ends at FLOOD_END, its warning ended FLOOD_SECONDS before.
const FLOOD_END = 100_000;
const FLOOD_START = FLOOD_END - ERUPTION_FLOOD_SECONDS * 1000;
const WARNING_END = FLOOD_START;
const flood: EruptionView = { phase: 'flood', untilMs: FLOOD_END };
const warning: EruptionView = { phase: 'warning', untilMs: WARNING_END };
const BELOW = -LAVA_BELOW_FLOOR_UNITS;

describe('the snapshot field and the lava height', () => {
  it('reads the flood flag and the until time of the `er` field, and nothing while quiet', () => {
    assert.deepEqual(eruptionViewOf([1, FLOOD_END]), flood);
    assert.deepEqual(eruptionViewOf([0, WARNING_END]), warning);
    assert.equal(eruptionViewOf(undefined), null);
  });

  it('keeps the lava under the floor while it is quiet or warning', () => {
    assert.equal(lavaLevelUnits(null, FLOOD_END), BELOW);
    assert.equal(lavaLevelUnits(warning, WARNING_END - 1), BELOW);
    assert.ok(BELOW < 0, 'a level under zero is hidden below the floor top');
  });

  it('rises from under the floor to the flood height in LAVA_RISE_MS, then holds', () => {
    assert.equal(floodShare(flood, FLOOD_START), 0);
    assert.equal(lavaLevelUnits(flood, FLOOD_START), BELOW);
    assert.equal(floodShare(flood, FLOOD_START + LAVA_RISE_MS / 2), 0.5);
    assert.equal(lavaLevelUnits(flood, FLOOD_START + LAVA_RISE_MS), ERUPTION_FLOOD_HEIGHT_UNITS);
    assert.equal(lavaLevelUnits(flood, FLOOD_START + 5000), ERUPTION_FLOOD_HEIGHT_UNITS);
  });

  it('sinks back under the floor over the last LAVA_RISE_MS of the flood', () => {
    assert.equal(lavaLevelUnits(flood, FLOOD_END - LAVA_RISE_MS), ERUPTION_FLOOD_HEIGHT_UNITS);
    assert.equal(lavaLevelUnits(flood, FLOOD_END), BELOW);
  });

  it('is clamped when a late joiner arrives before the rise or after the sink', () => {
    assert.equal(floodShare(flood, FLOOD_START - 9000), 0);
    assert.equal(floodShare(flood, FLOOD_END + 9000), 0);
  });
});

describe('the look levels', () => {
  it('builds the glow over the warning and keeps the flood and soot at zero', () => {
    const warningMs = ERUPTION_WARNING_SECONDS * 1000;
    assert.equal(eruptionMood(warning, WARNING_END - warningMs, 0).glow, 0);
    assert.equal(eruptionMood(warning, WARNING_END - warningMs / 2, 0).glow, 0.5);
    assert.deepEqual(eruptionMood(warning, WARNING_END - 1, 0), { glow: 1 - 1 / warningMs, flood: 0, soot: 0 });
  });

  it('is fully sooted through the flood and clears the soot over SOOT_CLEAR_MS after it', () => {
    assert.equal(eruptionMood(flood, FLOOD_START + 1, 0).soot, 1);
    assert.equal(eruptionMood(null, FLOOD_END, FLOOD_END).soot, 1);
    assert.equal(eruptionMood(null, FLOOD_END + SOOT_CLEAR_MS / 2, FLOOD_END).soot, 0.5);
    assert.equal(eruptionMood(null, FLOOD_END + SOOT_CLEAR_MS, FLOOD_END).soot, 0);
    assert.equal(eruptionMood(null, FLOOD_END + SOOT_CLEAR_MS * 3, FLOOD_END).soot, 0);
  });

  it('shows no soot before any flood has happened on this match', () => {
    assert.equal(eruptionMood(null, 5000, 0).soot, 0);
    assert.equal(eruptionIdle(eruptionMood(null, 5000, 0)), true);
    assert.equal(eruptionIdle(eruptionMood(flood, FLOOD_START + 1, 0)), false);
  });
});

describe('the banner', () => {
  it('counts down the warning in whole seconds, with the climb line', () => {
    assert.deepEqual(eruptionBanner(warning, WARNING_END - 10_000, false), {
      title: WARNING_TITLE, subtitle: 'Suba em algo! Lava em 10 s', tone: 'warn', second: 10, compact: false,
    });
    assert.equal(eruptionBanner(warning, WARNING_END - 9_001, false)?.subtitle, 'Suba em algo! Lava em 10 s');
    assert.equal(eruptionBanner(warning, WARNING_END - 1, false)?.subtitle, 'Suba em algo! Lava em 1 s');
  });

  it('gives the stronger tone to a player still on the floor during the warning', () => {
    assert.equal(eruptionBanner(warning, WARNING_END - 5000, true)?.tone, 'danger');
    assert.equal(eruptionBanner(warning, WARNING_END - 5000, false)?.tone, 'warn');
  });

  it('shows the flood with the seconds left, whatever the player stands on', () => {
    assert.deepEqual(eruptionBanner(flood, FLOOD_END - 3000, true), { title: FLOOD_TITLE, subtitle: '3 s', tone: 'flood', second: 3, compact: true });
    assert.equal(eruptionBanner(flood, FLOOD_END - 3000, false)?.tone, 'flood');
  });

  it('moves up and shrinks two seconds into its phase, and not before', () => {
    assert.equal(eruptionBanner(flood, FLOOD_START + 1999, false)?.compact, false);
    assert.equal(eruptionBanner(flood, FLOOD_START + 2000, false)?.compact, true);
    assert.equal(eruptionBanner(warning, WARNING_END - 9000, false)?.compact, false);
    assert.equal(eruptionBanner(warning, WARNING_END - 8000, false)?.compact, true);
  });

  it('is null while quiet, and the calm line says the flood is over', () => {
    assert.equal(eruptionBanner(null, 0, true), null);
    assert.equal(eruptionCalmBanner().title, CALM_TITLE);
    assert.equal(eruptionCalmBanner().tone, 'calm');
  });

  it('stays up until its phase ends, with a second of margin', () => {
    assert.equal(eruptionBannerMs(flood, FLOOD_END - 3000), 4000);
    assert.equal(eruptionBannerMs(flood, FLOOD_END + 5000), 1000);
  });
});

describe('the tier table', () => {
  it('draws the lava on every tier, animated on high and low and still on performance', () => {
    assert.equal(QUALITY.high.lavaAnimated, true);
    assert.equal(QUALITY.low.lavaAnimated, true);
    assert.equal(QUALITY.performance.lavaAnimated, false);
  });

  it('spends the extra eruption particles on high and low only, never on performance', () => {
    assert.equal(QUALITY.high.eruptionFx, 1);
    assert.equal(QUALITY.low.eruptionFx, 0.5);
    assert.equal(QUALITY.performance.eruptionFx, 0);
  });
});

/** A clear day's look: blue sky, pale fog, a bright sun, a far plane at 1000 units. */
function dayLook(): DayLook {
  const look = createLook();
  look.skyTop.set('#6aa6e0');
  look.skyHorizon.set('#c8e0f0');
  look.skyBottom.set('#e8f2f8');
  look.fog.set('#d5dbe2');
  look.sunIntensity = 2;
  look.fogFar = 1000;
  look.hemiGround.set('#55606a');
  return look;
}

describe('the sky and fog grade', () => {
  it('leaves a quiet look as it was', () => {
    const look = dayLook();
    const before = { sun: look.sunIntensity, far: look.fogFar, fog: look.fog.getHex(), sky: look.skyTop.getHex() };
    gradeForEruption(look, eruptionMood(null, 0, 0));
    assert.deepEqual({ sun: look.sunIntensity, far: look.fogFar, fog: look.fog.getHex(), sky: look.skyTop.getHex() }, before);
  });

  it('turns the sky and fog dark red and pulls the fog in at the flood, and dims the sun', () => {
    const look = dayLook();
    const sun = look.sunIntensity;
    const far = look.fogFar;
    gradeForEruption(look, eruptionMood(flood, FLOOD_START + LAVA_RISE_MS, 0));
    assert.ok(look.sunIntensity < sun * 0.6, 'the sun dims, but keeps its contrast');
    assert.ok(look.fogFar >= far * 0.9, 'the flood only dims the far plane by the soot');
    assert.ok(look.skyTop.r > look.skyTop.g && look.skyTop.r > look.skyTop.b, 'the sky is red');
    assert.ok(look.fog.r > look.fog.g && look.fog.r > look.fog.b, 'the fog is red');
    assert.ok(look.skyTop.getHSL({ h: 0, s: 0, l: 0 }).l < dayLook().skyTop.getHSL({ h: 0, s: 0, l: 0 }).l, 'and darker than the day');
  });

  it('keeps the soot on the scenery after the flood, fading out over SOOT_CLEAR_MS', () => {
    const soft = dayLook();
    gradeForEruption(soft, eruptionMood(null, FLOOD_END + SOOT_CLEAR_MS / 2, FLOOD_END));
    const clear = dayLook();
    gradeForEruption(clear, eruptionMood(null, FLOOD_END + SOOT_CLEAR_MS, FLOOD_END));
    const plain = dayLook();
    assert.ok(soft.skyTop.getHSL({ h: 0, s: 0, l: 0 }).l < plain.skyTop.getHSL({ h: 0, s: 0, l: 0 }).l);
    assert.deepEqual(clear.skyTop.getHex(), plain.skyTop.getHex());
  });
});

describe('the flood keeps the scene readable', () => {
  it('keeps the far plane past 900 units through the flood and the soot after it', () => {
    const look = dayLook();
    gradeForEruption(look, eruptionMood(null, FLOOD_END, FLOOD_END));
    assert.ok(look.fogFar >= 900);
    const flooded = dayLook();
    gradeForEruption(flooded, eruptionMood(flood, FLOOD_START + LAVA_RISE_MS, 0));
    assert.ok(flooded.fogFar >= 900);
  });

  it('lights the ground from the lava, so the lower parts of crates and walls glow', () => {
    const look = dayLook();
    const before = look.hemiGround.r - look.hemiGround.b;
    gradeForEruption(look, eruptionMood(flood, FLOOD_START + LAVA_RISE_MS, 0));
    assert.ok(look.hemiGround.r - look.hemiGround.b > before);
  });
});

describe('the shake', () => {
  it('is still for a quiet volcano and for a player who asks for less motion', () => {
    const quiet = eruptionMood(null, 0, 0);
    assert.deepEqual(quakeOffset(quiet, 1.2, false), { x: 0, y: 0, z: 0 });
    const full = eruptionMood(flood, FLOOD_START + 1, 0);
    assert.deepEqual(quakeOffset(full, 1.2, true), { x: 0, y: 0, z: 0 });
    const moving = quakeOffset(full, 1.2, false);
    assert.ok(Math.hypot(moving.x, moving.y, moving.z) > 0);
    assert.ok(Math.hypot(moving.x, moving.y, moving.z) <= 2 * 1.6);
  });
});
