import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { MineDressingView } from '../src/game/render/base-mine-dressing.ts';

test('the mine dressing is a few draw calls with no light, no shadow and no coplanar face', (t) => {
  const view = new MineDressingView();
  t.after(() => view.dispose());
  let draws = 0;
  view.group.traverse((o) => {
    assert.ok(!(o instanceof THREE.Light));
    assert.equal(o.castShadow, false);
    if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) draws++;
  });
  assert.ok(draws <= 8, `${draws} draw calls`);
  assert.deepEqual(coplanarFaces(view.group).map(({ a, b, at }) => [a.name, b.name, at]), []);
});
