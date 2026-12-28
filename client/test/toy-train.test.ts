import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import * as THREE from 'three';
import { QUALITY } from '../src/game/render/quality.ts';
import {
  buildToyTrains, trackLoop, trainHornAt, trainLoopUnits, trainPose, trainPuffAt,
  TRAIN_ENGINE_OFFSET_UNITS, TRAIN_SPEED_UNITS_PER_SECOND, type ToyTrain,
} from '../src/game/render/toy-train.ts';

const train: ToyTrain = { kind: 'toyTrain', x: 10, y: 100, z: 20, yaw: 0, halfX: 40, halfZ: 21 };

function pose(atMs: number, offset = TRAIN_ENGINE_OFFSET_UNITS) {
  const out = { x: 0, y: 0, z: 0, yaw: 0 };
  trainPose(out, train, atMs, offset);
  return out;
}

test('the train rests on the near straight and completes a tangent-continuous loop', () => {
  assert.deepEqual([19, -3, -23].map((offset) => pose(0, offset).x), [29, 7, -13]);
  assert.equal(pose(0).z, 41);
  const periodMs = trainLoopUnits(train) * 1000 / TRAIN_SPEED_UNITS_PER_SECOND;
  const stepMs = 0.5;
  for (const offset of [19, -3, -23]) {
    for (let t = -1000; t < periodMs; t += stepMs) {
      const a = pose(t, offset);
      const b = pose(t + stepMs, offset);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const expected = TRAIN_SPEED_UNITS_PER_SECOND * stepMs / 1000;
      assert.ok(Math.abs(dx - expected * Math.cos(a.yaw)) < 0.00003);
      assert.ok(Math.abs(dz + expected * Math.sin(a.yaw)) < 0.00003);
      const repeat = pose(t + periodMs, offset);
      assert.ok(Math.hypot(a.x - repeat.x, a.z - repeat.z) < 1e-8);
    }
  }
});

test('the track is one closed loop under the whole path of the train', () => {
  const view = buildToyTrains([train], QUALITY.performance, () => new THREE.Texture());
  assert.ok(view);
  const track = view.object.children[2];
  assert.ok(track instanceof THREE.Mesh);
  track.updateMatrixWorld();
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const topAt = (x: number, z: number) => {
    ray.set(new THREE.Vector3(x, train.y + 50, z), down);
    return ray.intersectObject(track)[0]?.point.y;
  };
  const periodMs = trainLoopUnits(train) * 1000 / TRAIN_SPEED_UNITS_PER_SECOND;
  for (let t = 0; t < periodMs; t += 20) {
    const at = pose(t);
    for (const [across, top] of [[-4, 4], [0, 3], [4, 4]] as const) {
      const y = topAt(at.x + across * Math.sin(at.yaw), at.z + across * Math.cos(at.yaw));
      assert.ok(y !== undefined && y >= train.y + top - 1e-4 && y < train.y + top + 0.5, `${across} across the track at ${t} ms`);
    }
  }
  const loop = trackLoop(train);
  const gaps = loop.map((p, i) => Math.hypot(p.x - loop[(i + 1) % loop.length].x, p.z - loop[(i + 1) % loop.length].z));
  assert.ok(Math.max(...gaps) <= 2 * train.halfX, 'the last point joins the first');
});

test('puff and horn times are deterministic and have bounded gaps', () => {
  for (const [schedule, minMs, maxMs] of [
    [trainPuffAt, 1500, 3500], [trainHornAt, 25000, 45000],
  ] as const) {
    let eventCount = 0;
    const startMs = 1_790_000_000_000;
    let last = schedule(startMs);
    for (let now = startMs; now < startMs + 600000; now += 100) {
      const at = schedule(now);
      assert.equal(at, schedule(now));
      assert.equal(at, schedule(at));
      assert.ok(at <= now && now - at <= maxMs);
      if (at === last) continue;
      assert.ok(at - last >= minMs && at - last <= maxMs);
      last = at;
      eventCount++;
    }
    assert.ok(eventCount >= 12);
  }
});

test('only high updates car matrices and creates puffs, including after a tier change', () => {
  let textureCount = 0;
  const view = buildToyTrains([train], QUALITY.performance, () => {
    textureCount++;
    return new THREE.Texture();
  });
  assert.ok(view);
  const [rest, moving] = view.object.children;
  const wagons = moving.children[1];
  assert.ok(wagons instanceof THREE.InstancedMesh);
  const initialVersion = wagons.instanceMatrix.version;
  view.update(0, 100);
  assert.equal(wagons.instanceMatrix.version, initialVersion);
  assert.equal(textureCount, 0);
  assert.ok(rest.visible && !moving.visible);

  view.setQuality(QUALITY.high);
  view.update(0, 200);
  assert.ok(moving.visible && !rest.visible);
  assert.ok(wagons.instanceMatrix.version > initialVersion);
  assert.equal(textureCount, 1);

  view.setQuality(QUALITY.low);
  const stoppedVersion = wagons.instanceMatrix.version;
  view.update(0, 300);
  assert.equal(wagons.instanceMatrix.version, stoppedVersion);
  assert.ok(rest.visible && !moving.visible);
  assert.equal(view.object.children.length, 3, 'no puffs left behind, only the parked train, the moving one and the track');
});

test('several puffs are in the air at once, each older one left earlier', () => {
  const now = 1_790_000_123_456;
  assert.ok(trainPuffAt(now, 1) < trainPuffAt(now, 0));
  assert.ok(trainPuffAt(now, 2) < trainPuffAt(now, 1));
  assert.equal(trainPuffAt(now, 0), trainPuffAt(now));
});

test('the toy train runs its whole loop without touching the scenery, and passes under the tunnel roof', () => {
  const map = getMaps().find((candidate) => candidate.id === 'shopping');
  assert.ok(map);
  const loose = map.boxes.filter((box) => !box.solid);
  const length = 16;
  const width = 9;
  const height = 15;
  const out = { x: 0, y: 0, z: 0, yaw: 0 };
  for (const placed of map.props.filter((prop) => prop.kind === 'toyTrain')) {
    const periodMs = trainLoopUnits(placed) * 1000 / TRAIN_SPEED_UNITS_PER_SECOND;
    let underRoof = 0;
    for (const offset of [19, -3, -23]) {
      for (let t = 0; t < periodMs; t += 40) {
        trainPose(out, placed, t, offset);
        const forward = { x: Math.cos(out.yaw), z: -Math.sin(out.yaw) };
        const side = { x: Math.sin(out.yaw), z: Math.cos(out.yaw) };
        for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]]) {
          const x = out.x + a * length / 2 * forward.x + b * width / 2 * side.x;
          const z = out.z + a * length / 2 * forward.z + b * width / 2 * side.z;
          for (const y of [out.y + 0.5, out.y + height - 0.5]) {
            const hit = loose.find((box) => box.min.x <= x && x <= box.max.x && box.min.z <= z && z <= box.max.z && box.min.y < y && y < box.max.y);
            assert.equal(hit, undefined, `train inside a ${hit?.mat} box at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`);
          }
        }
        const roofed = loose.some((box) => box.min.x <= out.x && out.x <= box.max.x && box.min.z <= out.z && out.z <= box.max.z &&
          box.min.y >= out.y + height && box.min.y <= out.y + height + 8);
        if (roofed) underRoof++;
      }
    }
    assert.ok(underRoof > 20, 'the engine and wagons run through a tunnel roof');
  }
});
