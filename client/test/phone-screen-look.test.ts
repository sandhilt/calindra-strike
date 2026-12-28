import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isPhoneScreenLook, PHONE_LOOKS, pictureOf } from '../src/game/render/phone-screen-look.ts';

describe('phone pictures', () => {
  it('a screen always shows the same picture', () => {
    assert.equal(pictureOf({ x: 12, y: 34, z: -56 }), pictureOf({ x: 12, y: 34, z: -56 }));
  });

  it('neighbouring phones show different pictures', () => {
    assert.notEqual(pictureOf({ x: 0, y: 0, z: 0 }), pictureOf({ x: 20, y: 0, z: 0 }));
    assert.notEqual(pictureOf({ x: 0, y: 0, z: 0 }), pictureOf({ x: 0, y: 0, z: 28 }));
    for (let column = 0; column < 8; column++) {
      assert.notEqual(pictureOf({ x: column * 20, y: 0, z: 0 }), pictureOf({ x: (column + 1) * 20, y: 0, z: 0 }), `columns ${column}`);
    }
  });

  it('every picture is used across a grid of positions', () => {
    const used = new Set<number>();
    for (let column = 0; column < 4; column++) for (let row = 0; row < 4; row++) used.add(pictureOf({ x: column * 20, y: 0, z: row * 28 }));
    assert.equal(used.size, PHONE_LOOKS.length);
  });

  it('the index stays in range for negative positions too', () => {
    for (const corner of [{ x: -50, y: -3, z: -200 }, { x: -1, y: -1, z: -1 }, { x: -999, y: 0, z: -7 }]) {
      const picture = pictureOf(corner);
      assert.ok(picture >= 0 && picture < PHONE_LOOKS.length, `picture ${picture}`);
    }
  });

  it('only the four phone looks count as phone screens', () => {
    for (const look of PHONE_LOOKS) assert.equal(isPhoneScreenLook(look), true);
    for (const look of ['phoneScreen', 'screen', 'glass']) assert.equal(isPhoneScreenLook(look), false, look);
  });
});
