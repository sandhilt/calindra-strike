import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { SPECIMEN_NAMES } from '../../shared/src/base/specimens.ts';
import { SPECIMENS, type Specimen } from '../src/game/render/creatures/index.ts';
import { Builder, LOOP, type Built, type Pose } from '../src/game/render/creatures/rig.ts';

/** The tank's inside in a creature's own units: radius 40 and y -36..36 (glass radius 54, the drift adds 2). */
const TANK = { radius: 40, low: -36, high: 36 };
const MAX_TRIANGLES = 9100;
const MAX_BONES = 60;
const FRAMES_PER_SECOND = 20;
/** Every third vertex is enough to bound the body, and keeps the test quick. */
const SAMPLE_EVERY = 3;
const LOOP_TOLERANCE = 0.05;

function build(specimen: Specimen): Built {
  const builder = new Builder();
  specimen.build(builder);
  return builder.finish(new THREE.MeshBasicMaterial());
}

/** Sampled vertex positions (x y z triples) with the creature posed at scene time t. */
function frameAt(built: Built, specimen: Specimen, t: number, hot: number): Float64Array {
  const pose: Pose = built.pose;
  pose.reset();
  specimen.animate(pose, t, hot);
  built.mesh.updateMatrixWorld(true);
  built.mesh.skeleton.update();
  const count = built.mesh.geometry.getAttribute('position').count;
  const out = new Float64Array(Math.ceil(count / SAMPLE_EVERY) * 3);
  const v = new THREE.Vector3();
  let k = 0;
  for (let i = 0; i < count; i += SAMPLE_EVERY) {
    built.mesh.getVertexPosition(i, v);
    out[k++] = v.x;
    out[k++] = v.y;
    out[k++] = v.z;
  }
  return out;
}

test('the table has the 17 specimens in the wire order of the shared names', () => {
  assert.equal(SPECIMENS.length, SPECIMEN_NAMES.length);
  assert.deepEqual(SPECIMENS.map((specimen) => specimen.name), [...SPECIMEN_NAMES]);
});

for (const specimen of SPECIMENS) {
  test(`${specimen.name} is one mesh within the budget, stays in the tank and closes its loop, calm and agitated`, () => {
    const built = build(specimen);
    assert.equal(built.mesh.isSkinnedMesh, true);
    assert.ok(built.tris <= MAX_TRIANGLES, `${specimen.name}: ${built.tris} triangles`);
    assert.ok(built.pose.bones.length <= MAX_BONES, `${specimen.name}: ${built.pose.bones.length} bones`);
    const frames = LOOP * FRAMES_PER_SECOND;
    for (const hot of [0, 1]) {
      const start = frameAt(built, specimen, 0, hot);
      for (let f = 0; f <= frames; f++) {
        const p = frameAt(built, specimen, f / FRAMES_PER_SECOND, hot);
        for (let i = 0; i < p.length; i += 3) {
          assert.ok(Number.isFinite(p[i] + p[i + 1] + p[i + 2]), `${specimen.name} has a NaN at hot ${hot}`);
          assert.ok(Math.hypot(p[i], p[i + 2]) <= TANK.radius, `${specimen.name} leaves the tank radius at hot ${hot}`);
          assert.ok(p[i + 1] >= TANK.low && p[i + 1] <= TANK.high, `${specimen.name} leaves the tank height at hot ${hot}`);
        }
        if (f === frames) {
          assert.ok(p.every((x, i) => Math.abs(x - start[i]) <= LOOP_TOLERANCE), `${specimen.name} does not close its loop at hot ${hot}`);
        }
      }
    }
  });
}
