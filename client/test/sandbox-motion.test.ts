import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_SANDBOX, sandboxThisRound, type SandboxState } from '@calindra-strike/shared';
import {
  agitationOf, easeWake, eyesOpen, fitScale, inRange, lampOf, lungeRoom, motionSpeed, neonHot, pickToBuild, processLines, sleepersThisFrame,
} from '../src/game/render/sandbox-motion.ts';

test('a creature wakes in stages: the eyes open first, then the neon, then the body is agitated', () => {
  assert.equal(eyesOpen(0), 0);
  assert.equal(eyesOpen(1), 1);
  assert.ok(eyesOpen(0.2) > 0 && eyesOpen(0.2) < 1);
  assert.equal(neonHot(0.2), 0, 'the neon waits for the eyes');
  assert.ok(neonHot(0.6) > 0.3);
  assert.equal(agitationOf(0.6), 0, 'a stirring creature is calm in the body');
  assert.equal(agitationOf(1), 1);
});

test('a stirring creature reads lit: the eyes open and the neon is on at the game wake share', () => {
  assert.equal(eyesOpen(0.6), 1);
  assert.ok(neonHot(0.6) > 0.3);
});

test('the wake eases toward its target within about half a second and never overshoots', () => {
  assert.equal(easeWake(0.4, 0.4, 1), 0.4);
  assert.equal(easeWake(0.4, 1, 0), 0.4);
  const after = easeWake(0, 1, 0.5);
  assert.ok(after > 0.7 && after < 1, String(after));
  let value = 0;
  for (let i = 0; i < 600; i++) value = easeWake(value, 0.6, 1 / 60);
  assert.ok(value <= 0.6 && value > 0.599);
});

test('an asleep creature breathes at a quarter of the speed, and an awake one at full speed', () => {
  assert.equal(motionSpeed(0), 0.25);
  assert.equal(motionSpeed(1), 1);
});

test('the round-robin visits every sleeper in turn, a few at a time', () => {
  const sleepers = [1, 4, 7, 9, 12];
  const seen = new Set<number>();
  for (let frame = 0; frame < 5; frame++) {
    const window = sleepersThisFrame(frame, sleepers, 2);
    assert.equal(window.length, 2);
    for (const tube of window) seen.add(tube);
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), sleepers);
  assert.deepEqual(sleepersThisFrame(0, [], 3), []);
  assert.deepEqual(sleepersThisFrame(0, sleepers, 0), []);
  assert.equal(sleepersThisFrame(0, sleepers, 99).length, sleepers.length);
});

test('one creature is built per frame: the nearest one that still needs it, or none', () => {
  const points = [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }];
  const eye = { x: 12, y: 0, z: 0 };
  assert.equal(pickToBuild(points, [true, true, true], eye), 2);
  assert.equal(pickToBuild(points, [true, true, false], eye), 0);
  assert.equal(pickToBuild(points, [false, false, false], eye), -1);
});

test('the room is drawn within 900 units on its floor and not on another', () => {
  const room = { x: -1400, y: -640, z: 0 };
  assert.equal(inRange({ x: -1400, y: -600, z: 0 }, room, 130), true);
  assert.equal(inRange({ x: -1400 + 899, y: -600, z: 0 }, room, 130), true);
  assert.equal(inRange({ x: -1400 + 901, y: -600, z: 0 }, room, 130), false);
  assert.equal(inRange({ x: -1400, y: -640 + 200, z: 0 }, room, 130), false, 'another floor');
});

test('a creature is at most half scale and fits its tube by height and by width', () => {
  assert.equal(fitScale(40, 10), 0.72);
  assert.ok(fitScale(200, 10) < 0.5);
  assert.ok(fitScale(40, 60) < 0.5);
  assert.ok(lungeRoom(16, 0.5) >= 0);
  assert.equal(lungeRoom(100, 0.5), 0);
});

test('the lamp is on the tube of the game and nowhere else', () => {
  const game: SandboxState = { kind: 'game', player: 1, lamp: 5, stirring: 5, hits: 0, misses: 0 };
  assert.equal(lampOf(game), 5);
  assert.equal(lampOf({ kind: 'asleep' }), -1);
  assert.equal(lampOf({ kind: 'awake', left: 3 }), -1);
});

const { tubes } = BASE_SANDBOX;

test('the console lists every tube, running once its creature is stirring or awake', () => {
  const lines = processLines({ kind: 'game', player: 1, lamp: 2, stirring: 2, hits: 0, misses: 0 }, tubes.slice(0, 4));
  assert.deepEqual(lines.map((line) => line.status === 'RUNNING'), [false, false, true, false]);
  assert.ok(processLines({ kind: 'awake', left: 2 }, tubes.slice(0, 3)).every((line) => line.status === 'RUNNING'));
  assert.ok(processLines({ kind: 'soothed', left: 2 }, tubes.slice(0, 3)).every((line) => line.status === 'zzz'));
  const all = processLines({ kind: 'awake', left: 2 }, tubes);
  assert.deepEqual(all.filter((line) => line.status === '<defunct>').map((line) => line.tube), [13, 14, 15, 16], 'the dead on the floor stay dead');
  const clean = processLines({ kind: 'awake', left: 2 }, sandboxThisRound(BASE_SANDBOX, 2).tubes);
  assert.ok(clean.length === 17 && clean.every((line) => line.status === 'RUNNING'), 'nobody is dead in a clean round');
});
