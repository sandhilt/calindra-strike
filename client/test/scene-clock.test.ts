import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_SPEED, MIN_SPEED, STEP_SECONDS, SceneClock, clampSpeed } from '../src/debug/scene-clock.ts';

test('the scene clock starts at the page time and moves at its speed', () => {
  const clock = new SceneClock();
  assert.deepEqual(clock.tick(5000, 0), { now: 5000, dt: 0 });
  clock.setSpeed(0.25);
  assert.deepEqual(clock.tick(5040, 0.04), { now: 5010, dt: 0.01 });
});

test('a speed stays within the slow motion range', () => {
  assert.equal(clampSpeed(0), MIN_SPEED);
  assert.equal(clampSpeed(10), MAX_SPEED);
  assert.equal(clampSpeed(NaN), 1);
});

test('a paused scene holds its time, and a step moves it one video frame', () => {
  const clock = new SceneClock();
  clock.tick(1000, 0);
  clock.paused = true;
  assert.deepEqual(clock.tick(1016, 0.016), { now: 1000, dt: 0 });
  clock.step();
  const stepped = clock.tick(1032, 0.016);
  assert.equal(stepped.dt, STEP_SECONDS);
  assert.equal(stepped.now, 1000 + STEP_SECONDS * 1000);
  assert.equal(clock.tick(1048, 0.016).dt, 0, 'the step is spent');
});

test('a step pauses a running scene, and ignores its speed', () => {
  const clock = new SceneClock();
  clock.setSpeed(2);
  clock.step();
  assert.equal(clock.paused, true);
  assert.equal(clock.tick(0, 0.05).dt, STEP_SECONDS);
});

test('held at a second, the scene pauses on exactly that moment', () => {
  const clock = new SceneClock();
  clock.holdAt(0.1);
  for (let i = 0; i < 10; i++) clock.tick(i * 40, 0.04);
  assert.equal(clock.paused, true);
  assert.ok(Math.abs(clock.seconds - 0.1) < 1e-9);
});
