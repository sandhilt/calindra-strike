import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RAINBOW_PAINT, addRainbowStops, isRainbowPaint, rainbowColors } from '../src/game/render/spray-look.ts';

describe('rainbow spray paint', () => {
  it('only the rainbow marker is rainbow paint, never a player colour', () => {
    assert.equal(isRainbowPaint(RAINBOW_PAINT), true);
    assert.equal(isRainbowPaint('#9b9b94'), false);
  });

  it('runs red to violet, evenly, and the two ends differ', () => {
    const colors = rainbowColors(7);
    assert.equal(colors.length, 7);
    assert.equal(colors[0], 'hsl(0 100% 50%)');
    assert.equal(colors[3], 'hsl(150 100% 50%)');
    assert.equal(colors[6], 'hsl(300 100% 50%)');
    assert.equal(new Set(colors).size, 7);
  });

  it('spreads the stops across the gradient from 0 to 1 in order', () => {
    const stops: [number, string][] = [];
    addRainbowStops({ addColorStop: (offset, color) => stops.push([offset, color]) }, 3);
    assert.deepEqual(stops, [[0, 'hsl(0 100% 50%)'], [0.5, 'hsl(150 100% 50%)'], [1, 'hsl(300 100% 50%)']]);
  });
});
