import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CAMERA_ARM_UNITS, CAMERA_BACK_UNITS, CAMERA_BELOW_UNITS, CAMERA_ABOVE_UNITS, CAMERA_FRONT_UNITS, CAMERA_HALF_WIDTH_UNITS,
  CAMERA_REACH_UNITS, CAMERA_SWEEP_PERIOD_SECONDS, cameraHeading, cameraPhase, cameraSees, getMaps,
} from '../src/index.ts';
import type { MapProp } from '../src/maps/types.ts';

type Camera = Extract<MapProp, { kind: 'securityCamera' }>;

/** Steps across the sweep, and along each edge of the housing, that the clearance check samples. */
const SWEEP_STEPS = 48;
const EDGE_STEP_UNITS = 1;
/** The housing may brush a face this much and no more (units, tuning value). */
const SKIN_UNITS = 0.5;
/** The least cameras the Shopping has, so every floor is covered (tuning value). */
const MIN_SHOPPING_CAMERAS = 12;

const camera: Camera = { kind: 'securityCamera', x: 0, y: 150, z: 0, yaw: Math.PI, sweep: 1 };

describe('camera sweep', () => {
  it('stays within its sweep of the resting heading', () => {
    for (let t = 0; t < CAMERA_SWEEP_PERIOD_SECONDS; t += 0.25) {
      assert.ok(Math.abs(cameraHeading(camera, t) - camera.yaw) <= camera.sweep + 1e-9);
    }
  });

  it('repeats every period and reaches both ends of the sweep', () => {
    assert.ok(Math.abs(cameraHeading(camera, 3) - cameraHeading(camera, 3 + CAMERA_SWEEP_PERIOD_SECONDS)) < 1e-9);
    const headings = Array.from({ length: 160 }, (_, i) => cameraHeading(camera, (i * CAMERA_SWEEP_PERIOD_SECONDS) / 160) - camera.yaw);
    assert.ok(Math.max(...headings) > camera.sweep * 0.99 && Math.min(...headings) < -camera.sweep * 0.99);
  });

  it('starts each camera at a place of its own', () => {
    assert.notEqual(cameraPhase(-760, -666), cameraPhase(760, -666));
    assert.ok(cameraPhase(200, 300) >= 0 && cameraPhase(200, 300) < 1);
  });
});

describe('camera view', () => {
  // Looking along +z (yaw pi), a person ahead and a little below the lens.
  const ahead = { x: 0, y: 0, z: 300 };

  it('sees someone straight ahead', () => {
    assert.ok(cameraSees(0, 150, 0, Math.PI, ahead));
  });

  it('does not see someone behind, far off to the side, past its reach or right under it', () => {
    assert.ok(!cameraSees(0, 150, 0, Math.PI, { x: 0, y: 0, z: -300 }));
    assert.ok(!cameraSees(0, 150, 0, Math.PI, { x: 400, y: 0, z: 100 }));
    assert.ok(!cameraSees(0, 150, 0, Math.PI, { x: 0, y: 0, z: CAMERA_REACH_UNITS + 40 }));
    assert.ok(!cameraSees(0, 150, 0, Math.PI, { x: 0, y: 0, z: 20 }), 'a lens tilted down misses a person at its feet');
  });

  it('aims at the body the person shows: a prone one is lower, so a close lens tilted down misses it', () => {
    const close = { x: 0, y: 0, z: 120 };
    assert.ok(cameraSees(0, 150, 0, Math.PI, close), 'a standing chest is in view');
    assert.ok(!cameraSees(0, 150, 0, Math.PI, { ...close, aim: 9 }), 'a prone torso is not');
  });

  it('follows the heading: turned toward one side it sees that side only', () => {
    const left = { x: 200, y: 0, z: 250 };
    // The lens looks along (-sin heading, -cos heading).
    assert.ok(cameraSees(0, 150, 0, Math.atan2(-200, -250), left));
    assert.ok(!cameraSees(0, 150, 0, Math.atan2(200, -250), left));
  });
});

for (const map of getMaps().filter((m) => m.id.startsWith('shopping'))) {
  describe(`${map.id} security cameras`, () => {
    const cameras = map.props.filter((p): p is Camera => p.kind === 'securityCamera');
    const drawn = map.boxes.filter((box) => box.visible);
    const solids = map.boxes.filter((box) => box.solid);

    it('covers every floor in both halves', () => {
      assert.ok(cameras.length >= MIN_SHOPPING_CAMERAS, `${cameras.length} cameras`);
      for (const y of [0, 192, 384]) {
        for (const side of [-1, 1]) {
          assert.ok(cameras.some((c) => c.y > y && c.y < y + 192 && Math.sign(c.z) === side), `floor ${y}, side ${side}`);
        }
      }
    });

    it('never places one twice', () => {
      cameras.forEach((a, i) => cameras.slice(i + 1).forEach((b) => {
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 40, `(${a.x}, ${a.y}, ${a.z}) twice`);
      }));
    });

    it('hangs its bracket on a solid face and clears every drawn box through the whole sweep', () => {
      for (const c of cameras) {
        const back = { x: c.x + Math.sin(c.yaw) * (CAMERA_ARM_UNITS + SKIN_UNITS), z: c.z + Math.cos(c.yaw) * (CAMERA_ARM_UNITS + SKIN_UNITS) };
        assert.ok(solids.some((b) => back.x >= b.min.x && back.x <= b.max.x && back.z >= b.min.z && back.z <= b.max.z && c.y >= b.min.y && c.y <= b.max.y),
          `camera (${c.x}, ${c.y}, ${c.z}) hangs on nothing`);
        for (let s = 0; s <= SWEEP_STEPS; s++) {
          const heading = c.yaw + c.sweep * (2 * s / SWEEP_STEPS - 1);
          // The housing's floor plan: lens along (-sin, -cos); walk its edges.
          const fx = -Math.sin(heading);
          const fz = -Math.cos(heading);
          const rx = Math.cos(heading);
          const rz = -Math.sin(heading);
          for (let along = -CAMERA_BACK_UNITS; along <= CAMERA_FRONT_UNITS; along += EDGE_STEP_UNITS) {
            for (let side = -CAMERA_HALF_WIDTH_UNITS; side <= CAMERA_HALF_WIDTH_UNITS; side += CAMERA_HALF_WIDTH_UNITS / 2) {
              const x = c.x + fx * along + rx * side;
              const z = c.z + fz * along + rz * side;
              const hit = drawn.find((b) => x > b.min.x + SKIN_UNITS && x < b.max.x - SKIN_UNITS && z > b.min.z + SKIN_UNITS && z < b.max.z - SKIN_UNITS
                && c.y + CAMERA_ABOVE_UNITS > b.min.y + SKIN_UNITS && c.y - CAMERA_BELOW_UNITS < b.max.y - SKIN_UNITS);
              assert.equal(hit, undefined, `camera (${c.x}, ${c.y}, ${c.z}) at heading ${heading.toFixed(2)} runs into a drawn ${hit?.mat} box`);
            }
          }
        }
      }
    });
  });
}
