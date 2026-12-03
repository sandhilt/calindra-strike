import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from '@calindra-strike/shared';
import * as THREE from 'three';
import { ICON_HEIGHT_PX, weaponIcon, ICON_MAX_WIDTH_PX, buildWeaponIconModel, cropBounds, iconDisplaySize } from '../src/game/render/weapon-icons.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';

const rgba = (width: number, height: number, filled: readonly [number, number][]): Uint8ClampedArray => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [x, y] of filled) data[(y * width + x) * 4 + 3] = 255;
  return data;
};

test('cropBounds is the tight box of the opaque pixels', () => {
  const data = rgba(8, 6, [[2, 1], [5, 3], [3, 4]]);
  assert.deepEqual(cropBounds(data, 8, 6), { x: 2, y: 1, width: 4, height: 4 });
});

test('cropBounds ignores faint antialiasing and reports an empty image as null', () => {
  const data = rgba(4, 4, []);
  data[3] = 3;
  assert.equal(cropBounds(data, 4, 4), null);
});

test('icons share one height, and a very long gun is narrowed to the width cap', () => {
  assert.deepEqual(iconDisplaySize(1), { width: ICON_HEIGHT_PX, height: ICON_HEIGHT_PX });
  assert.equal(iconDisplaySize(3).height, ICON_HEIGHT_PX);
  const long = iconDisplaySize(10);
  assert.equal(long.width, ICON_MAX_WIDTH_PX);
  assert.ok(long.height < ICON_HEIGHT_PX);
});

test('every weapon uses its registered model to bake an icon', () => {
  for (const def of WEAPONS) {
    const { model: { id, family, group }, bounds } = buildWeaponIconModel(def.id);
    assert.equal(id, def.id);
    assert.equal(family, renderSpec(def.id).family);
    assert.equal(group.name, `weapon:${def.id}:${family}`);
    const size = bounds.getSize(new THREE.Vector3());
    assert.ok(size.y > 0 && size.z > 0, `${def.tag} has no model to bake an icon from`);
  }
});

test('a failed bake is retried once, then the feed keeps its text tag without baking again', () => {
  let created = 0;
  const stub = { createElement: () => { created += 1; throw new Error('no WebGL'); } };
  Object.defineProperty(globalThis, 'document', { value: stub, configurable: true });
  try {
    const id = WEAPONS[0].id;
    assert.equal(weaponIcon(id), null);
    assert.equal(weaponIcon(id), null);
    const afterAttempts = created;
    assert.ok(afterAttempts >= 2);
    assert.equal(weaponIcon(id), null);
    assert.equal(created, afterAttempts);
  } finally {
    Reflect.deleteProperty(globalThis, 'document');
  }
});
