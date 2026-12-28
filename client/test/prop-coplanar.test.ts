import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { getMaps, LIFT_DOOR_HEIGHT_UNITS, type MapDef, type MapProp, type Mat } from '@calindra-strike/shared';
import { coplanarFaces, type Vec3 } from '../src/debug/coplanar-faces.ts';
import { addCabDecor } from '../src/game/render/christmas.ts';
import { buildProps } from '../src/game/render/props.ts';
import { Parts } from '../src/game/render/prop-parts.ts';
import { QUALITY } from '../src/game/render/quality.ts';

/**
 * A face that points down is an underside: a player standing on the floor is above it and cannot see it, and the parts it meets
 * hide it from below. Coplanar undersides are left out of these checks.
 */
const underside = (normal: Vec3): boolean => normal[1] < -0.5;

const mapNamed = (id: string): MapDef => getMaps().find((m) => m.id === id) as MapDef;

const materialOf = (() => {
  const made = new Map<Mat, THREE.Material>();
  return (mat: Mat): THREE.Material => {
    let material = made.get(mat);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color: 0xffffff });
      made.set(mat, material);
    }
    return material;
  };
})();

/**
 * The bins draw their printed panels on a canvas, which the test runs without: a stand-in document lets the builders run, and the
 * drawing itself is not checked here.
 */
function withCanvas<T>(run: () => T): T {
  const noop = () => undefined;
  const context = new Proxy({}, {
    get: (_target, key) => (key === 'measureText' ? () => ({ width: 20 }) : key === 'createRadialGradient' || key === 'createLinearGradient' ? () => ({ addColorStop: noop }) : key === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : noop),
  });
  const canvas = { getContext: () => context, width: 0, height: 0 };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => canvas } });
  try {
    return run();
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  }
}

/** The Shopping figures and bins are built from the map, so the check runs on what a player is shown. */
const FIGURE_KINDS: readonly MapProp['kind'][] = ['mannequin', 'staff', 'santa', 'recycleBin'];

for (const id of ['shopping', 'shopping-natal']) {
  test(`the figures and bins of ${id} show no coplanar face that a player can see`, () => {
    withCanvas(() => {
      const props = mapNamed(id).props.filter((p) => FIGURE_KINDS.includes(p.kind));
      const group = buildProps(props, materialOf, QUALITY.high).group;
      // The undersides still touch, so the check has contacts to skip: the filter is doing its work.
      assert.ok(coplanarFaces(group).length > 0);
      assert.deepEqual(coplanarFaces(group, { unseen: underside }), []);
    });
  });
}

test('the festive cab decoration of the Natal lifts shows no coplanar face that a player can see', () => {
  const lifts = mapNamed('shopping-natal').props.filter((p): p is Extract<MapProp, { kind: 'lift' }> => p.kind === 'lift' && p.festive === true);
  assert.ok(lifts.length > 0);
  for (const lift of lifts) {
    const parts = new Parts();
    addCabDecor(parts, lift.width, lift.depth, LIFT_DOOR_HEIGHT_UNITS);
    const root = new THREE.Group();
    root.add(new THREE.Mesh(parts.merge() ?? new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()));
    assert.ok(coplanarFaces(root).length > 0);
    assert.deepEqual(coplanarFaces(root, { unseen: underside }), []);
  }
});
