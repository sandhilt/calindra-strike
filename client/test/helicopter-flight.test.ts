import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type Vec3 } from '@calindra-strike/shared';
import { HELI_LANDING_SECONDS, landingFlightPose, takeOffFlightPose } from '../src/game/render/helicopter-flight.ts';

const base = getMaps().find((m) => m.id === 'base')!;
const pad: Vec3 = base.rescue!.helicopterPad;
const FRAME_SECONDS = 1 / 60;
/** The helicopter's body reaches this far from its centre, so a path must clear buildings this far out (units). */
const BODY_REACH_UNITS = 80;

const distance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function samples(seconds: number, pose: (t: number) => { position: Vec3 }): Vec3[] {
  const count = Math.ceil(seconds / FRAME_SECONDS);
  return Array.from({ length: count + 1 }, (_, i) => pose(i * FRAME_SECONDS).position);
}

test('the landing starts far out, up in the air, and ends exactly on the pad', () => {
  const start = landingFlightPose(0, pad);
  assert.ok(distance(start.position, pad) > 2000, 'comes in from far away');
  assert.ok(start.position.y > pad.y + 400, 'comes in high');
  const end = landingFlightPose(HELI_LANDING_SECONDS, pad);
  assert.deepEqual(end.position, pad);
  assert.ok(Math.abs(end.pitch) < 1e-9 && Math.abs(end.roll) < 1e-9, 'level on the pad');
});

test('the landing lasts as long as the rules hold the helicopter landing, and then it stays on the pad', () => {
  assert.equal(HELI_LANDING_SECONDS, 13);
  assert.deepEqual(landingFlightPose(HELI_LANDING_SECONDS + 5, pad).position, pad);
});

test('neither flight jumps between frames', () => {
  const landing = samples(HELI_LANDING_SECONDS, (t) => landingFlightPose(t, pad));
  const leaving = samples(20, (t) => takeOffFlightPose(t, pad));
  for (const path of [landing, leaving]) {
    const steps = path.slice(1).map((p, i) => distance(p, path[i]!));
    assert.ok(Math.max(...steps) < 30, `largest step ${Math.max(...steps).toFixed(1)} units a frame`);
  }
});

test('the take-off lifts off the pad, climbs, then leaves away from where the helicopter came in', () => {
  const start = takeOffFlightPose(0, pad);
  assert.deepEqual(start.position, pad);
  const climbed = takeOffFlightPose(9, pad).position;
  assert.ok(climbed.y > pad.y + 250, 'climbs most of the way to cruise height');
  assert.ok(Math.hypot(climbed.x - pad.x, climbed.z - pad.z) < 1, 'does not move sideways while it climbs');
  const away = takeOffFlightPose(20, pad).position;
  const landedFrom = landingFlightPose(0, pad).position;
  const toArrival = [landedFrom.x - pad.x, landedFrom.z - pad.z];
  const toLeave = [away.x - pad.x, away.z - pad.z];
  assert.ok(toArrival[0]! * toLeave[0]! + toArrival[1]! * toLeave[1]! < 0, 'leaves on the far side of the pad');
});

test('neither flight passes through buildings or the towers', () => {
  // The `clip` boxes are invisible barriers round the yard, so only the drawn blocks count.
  const solids = base.boxes.filter((box) => box.solid && box.mat !== 'clip');
  const check = (positions: readonly Vec3[]) => {
    for (const p of positions) {
      for (const box of solids) {
        const inside = p.x > box.min.x - BODY_REACH_UNITS && p.x < box.max.x + BODY_REACH_UNITS
          && p.z > box.min.z - BODY_REACH_UNITS && p.z < box.max.z + BODY_REACH_UNITS;
        if (!inside) continue;
        assert.ok(p.y >= box.max.y - 1, `the helicopter at height ${p.y.toFixed(0)} is under a block that tops at ${box.max.y.toFixed(0)}`);
      }
    }
  };
  check(samples(HELI_LANDING_SECONDS, (t) => landingFlightPose(t, pad)));
  check(samples(20, (t) => takeOffFlightPose(t, pad)));
});
