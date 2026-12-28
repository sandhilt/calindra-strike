import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as studio from '../../client/src/debug/camera-path.ts';
import * as video from '../video/engine/camera.ts';
import { shotTiming } from '../video/engine/film.ts';

// The video engine may not import the game, so the debug studio writes the interpolations again. They must not drift apart.
const KEYS: studio.CameraKey[] = [
  [0, 200, 500, 350, 0, 60, 0, 65],
  [1.5, 0, 420, 380, 10, 70, -20],
  [2, -240, 300, 420, 0, 70, 0, 58],
  [6, -100, 80, 60, 40, 30, 10, 90],
];

test('the studio camera path and the video camera path are the same curve', () => {
  for (const keys of [KEYS, KEYS.slice(0, 2), KEYS.slice(0, 1)]) {
    for (let t = -0.5; t <= 7; t += 1 / 30) {
      assert.deepEqual(studio.cameraAt(keys, t), video.cameraAt(keys, t));
      assert.deepEqual(studio.flowAt(keys, t), video.flowAt(keys, t));
    }
  }
});

test('keys copied from the studio are a camera track the video accepts', () => {
  const keys = [studio.keyOf(0, { x: 1, y: 2, z: 3 }, { x: 0, y: 0, z: -1 }, 100, 74), studio.keyOf(2, { x: 9, y: 2, z: 3 }, { x: 1, y: 0, z: 0 }, 50, 60)];
  assert.doesNotThrow(() => shotTiming({ viewer: 'scene=1', cam: keys }));
});
