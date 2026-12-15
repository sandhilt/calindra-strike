import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LIME_HUE_DEGREES, accentShift, hueOf, recolorLime } from '../src/game/render/accent.ts';

const BLOOD_RED = '#d4111c';
const pixel = (r: number, g: number, b: number, a = 255) => new Uint8ClampedArray([r, g, b, a]);

describe('accent recolouring', () => {
  it('reads lime at its own hue and turns it to the accent', () => {
    assert.ok(Math.abs(hueOf('#a5fa00') - LIME_HUE_DEGREES) < 1);
    const shift = accentShift(BLOOD_RED);
    assert.ok(shift < 0 && shift > -100, `shift ${shift}`);
    assert.ok(Math.abs(LIME_HUE_DEGREES + shift - hueOf(BLOOD_RED)) < 1 || Math.abs(LIME_HUE_DEGREES + shift + 360 - hueOf(BLOOD_RED)) < 1);
  });

  it('paints lime red, keeping its brightness', () => {
    const p = pixel(165, 250, 0);
    recolorLime(p, accentShift(BLOOD_RED));
    assert.ok(p[0] > 200 && p[1] < 60 && p[2] < 60, `${[...p]}`);
  });

  it('turns the dark green ink of a mark into dark red, not into black or grey', () => {
    const p = pixel(17, 32, 0);
    recolorLime(p, accentShift(BLOOD_RED));
    assert.ok(p[0] > p[1] * 2 && p[0] > 15, `${[...p]}`);
  });

  it('leaves wood, concrete, black, white and transparent pixels alone', () => {
    for (const rgba of [[163, 113, 61, 255], [128, 128, 134, 255], [0, 0, 0, 255], [255, 255, 255, 255], [190, 251, 26, 0]]) {
      const p = pixel(rgba[0], rgba[1], rgba[2], rgba[3]);
      recolorLime(p, accentShift(BLOOD_RED));
      assert.deepEqual([...p], rgba);
    }
  });

  it('keeps alpha', () => {
    const p = pixel(165, 250, 0, 90);
    recolorLime(p, accentShift(BLOOD_RED));
    assert.equal(p[3], 90);
  });
});
