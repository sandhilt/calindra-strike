import assert from 'node:assert/strict';
import test from 'node:test';
import { Euler, Vector3 } from 'three';
import { clearFallSide, corpsePose, fallSpec } from '../src/game/render/corpse-fall.ts';

const victim = { x: 20, y: 0, z: 40 };
const input = { yaw: Math.PI / 2, victim, headshot: false, speed: 280, rand: 0.91, rollRand: 0.11 };
const front = fallSpec({ ...input, killer: { x: 10, z: 40 } });
const behind = fallSpec({ ...input, killer: { x: 30, z: 40 } });

test('the body falls away from the shooter relative to its own facing', () => {
  assert.equal(front.side, 1);
  assert.equal(behind.side, -1);
  assert.ok(corpsePose(front, 1.5).pitch > 0);
  assert.ok(corpsePose(behind, 1.5).pitch < 0);
});

test('a missing shooter uses the supplied random side', () => {
  assert.equal(fallSpec({ ...input, killer: null, rand: 0.2 }).side, -1);
  assert.equal(fallSpec({ ...input, killer: null, rand: 0.8 }).side, 1);
});

test('the fall flips only when the original direction is blocked and the other is open', () => {
  assert.equal(clearFallSide(front, input.yaw, victim, (_x, _y, _z, dx) => dx > 0).side, -1);
  assert.equal(clearFallSide(front, input.yaw, victim, () => true), front);
  assert.equal(clearFallSide(front, input.yaw, victim, () => false), front);
});

test('a headshot jolts the head harder and reaches the floor sooner', () => {
  const headshot = { ...front, headshot: true };
  assert.ok(Math.abs(corpsePose(headshot, 0.08).headX) > Math.abs(corpsePose(front, 0.08).headX));
  assert.ok(Math.abs(corpsePose(headshot, 0.5).pitch) > Math.abs(corpsePose(front, 0.5).pitch));
});

for (const spec of [front, behind, { ...front, headshot: true }, { ...behind, headshot: true }]) {
  test(`the ${spec.headshot ? 'headshot' : 'body shot'} on side ${spec.side} settles flat without jumps or floor penetration`, () => {
    const finalPose = corpsePose(spec, 1.5);
    assert.ok(Math.abs(Math.abs(finalPose.pitch) - Math.PI / 2) < 0.15);
    let previous = corpsePose(spec, 0);
    for (let frame = 0; frame <= 180; frame++) {
      const t = frame / 60;
      const pose = corpsePose(spec, t);
      if (t >= 1.5) assert.deepEqual(pose, finalPose);
      for (const [joint, value] of Object.entries(pose)) {
        const old = previous[joint as keyof typeof previous];
        const bound = joint === 'drop' || joint === 'slide' ? 5 : 0.25;
        assert.ok(Math.abs(value - old) <= bound, `${joint} jumps at ${t}s`);
      }
      previous = pose;

      const root = new Euler(pose.pitch, 0.72 + pose.yawOffset, pose.roll, 'YXZ');
      const upper = new Euler(pose.upperX, 0, 0);
      const head = new Euler(pose.headX, 0, 0);
      for (const x of [-12, 12]) for (const y of [0, 26]) for (const z of [-7, 7]) {
        const corner = new Vector3(x, y, z).applyEuler(upper);
        corner.y += 32;
        assert.ok(corner.applyEuler(root).y - pose.drop >= -1, `torso clips at ${t}s`);
      }
      for (const x of [-7, 7]) for (const y of [0, 14]) for (const z of [-7, 7]) {
        const corner = new Vector3(x, y, z).applyEuler(head);
        corner.y += 26;
        corner.applyEuler(upper).y += 32;
        assert.ok(corner.applyEuler(root).y - pose.drop >= -1, `head clips at ${t}s`);
      }
    }
  });
}

test('the hips buckle before the torso topples', () => {
  const pose = corpsePose(front, 0.2);
  const hipHeight = 32 * Math.cos(pose.pitch) * Math.cos(pose.roll) - pose.drop;
  assert.ok(hipHeight < 29);
  assert.ok(Math.abs(pose.pitch) < 0.1);
});
