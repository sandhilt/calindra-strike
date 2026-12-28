import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ASH_COLOUR, EMBER_COLOUR, LAVA_BLOCK_COLOURS, ashSpot, eruptionBursts } from '../src/game/eruption-fx.ts';

const none = { glow: 0, flood: 0, soot: 0 };
const warning = { glow: 0.5, flood: 0, soot: 0 };
const flood = { glow: 1, flood: 1, soot: 1 };
const always = () => 0;
const never = () => 0.999;

describe('the eruption particle plan', () => {
  it('spawns nothing while quiet, or on a tier with no extra effects', () => {
    assert.deepEqual(eruptionBursts(none, 1, 1, always), []);
    assert.deepEqual(eruptionBursts(flood, 1, 0, always), [], 'performance keeps the still lava only');
  });

  it('throws lava blocks and embers from the crater while the warning builds, and only embers', () => {
    const bursts = eruptionBursts(warning, 1, 1, always);
    assert.deepEqual(bursts, [{ at: 'crater', colour: EMBER_COLOUR, count: 3 }]);
  });

  it('throws lava blocks from the crater and ash over the players in the flood', () => {
    const bursts = eruptionBursts(flood, 1, 1, always);
    assert.ok(bursts.some((b) => b.at === 'crater' && (LAVA_BLOCK_COLOURS as readonly string[]).includes(b.colour)));
    assert.ok(bursts.some((b) => b.at === 'sky' && b.colour === ASH_COLOUR));
  });

  it('rolls against the rate, so a frame of 1/60 s fires less often than a second', () => {
    assert.deepEqual(eruptionBursts(flood, 1 / 60, 1, never), []);
    assert.ok(eruptionBursts(flood, 1 / 60, 1, always).length > 0);
  });

  it('spends the share of the tier: the ash fires on a roll the full tier wins and the low tier loses', () => {
    // At dt 0.1 s the ash rate is 12 * 0.1 * share: a roll of 0.9 fires at full share (1.2) and not at half (0.6).
    assert.ok(eruptionBursts(flood, 0.1, 1, () => 0.9).some((b) => b.at === 'sky'));
    assert.equal(eruptionBursts(flood, 0.1, 0.5, () => 0.9).some((b) => b.at === 'sky'), false);
  });
});

describe('the ash spot', () => {
  it('falls from well above the origin, spread across it', () => {
    const spot = ashSpot({ x: 100, y: 50, z: -40 }, () => 0.5);
    assert.deepEqual(spot, { x: 100, y: 300, z: -40 });
    const edge = ashSpot({ x: 0, y: 0, z: 0 }, () => 0);
    assert.ok(edge.x <= -300 && edge.z <= -300);
  });
});
