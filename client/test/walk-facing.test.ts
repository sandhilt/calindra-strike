import assert from 'node:assert/strict';
import { test } from 'node:test';
import { walkYaw } from '../src/game/render/walk-facing.ts';

/** The avatar's forward direction for a yaw, as the simulation defines it. */
function forward(yaw: number): { x: number; z: number } {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

test('an avatar turned by walkYaw faces the direction it walks', () => {
  const steps: readonly (readonly [number, number])[] = [[0, -1], [0, 1], [1, 0], [-1, 0], [3, -4], [-0.5, 2]];
  for (const [dx, dz] of steps) {
    const length = Math.hypot(dx, dz);
    const facing = forward(walkYaw(dx, dz));
    assert.ok(Math.abs(facing.x - dx / length) < 1e-9, `x for step ${dx}, ${dz}`);
    assert.ok(Math.abs(facing.z - dz / length) < 1e-9, `z for step ${dx}, ${dz}`);
  }
});

test('walking towards -z is yaw 0 and towards +z is a half turn, so the avatar never faces backwards', () => {
  assert.ok(Math.abs(walkYaw(0, -1)) < 1e-9);
  assert.ok(Math.abs(Math.abs(walkYaw(0, 1)) - Math.PI) < 1e-9);
});
