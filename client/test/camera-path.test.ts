import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advancePath, cameraAt, flowAt, formatCamParam, formatShot, insertKey, keyOf, nextKeyTime, parseCamParam, parseShot, poseOfSample, type CameraKey } from '../src/debug/camera-path.ts';
import { lookDirection } from '../src/debug/scenario-walk.ts';

const KEYS: CameraKey[] = [[0, 0, 100, 0, 0, 100, -50, 74], [2, 40, 100, 0, 40, 100, -50, 60], [5, 40, 140, -30, 0, 100, -80, 60]];

test('a key is the camera as a video shot writes it, rounded to hundredths', () => {
  assert.deepEqual(keyOf(1.234567, { x: 1, y: 2, z: 3 }, { x: 0, y: 0, z: -1 }, 100, 74), [1.23, 1, 2, 3, 1, 2, -97, 74]);
  assert.equal(keyOf(-1, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 1, 60)[0], 0);
});

test('a new key goes in time order and replaces one at the same time', () => {
  const added = insertKey(KEYS, [1, 9, 9, 9, 9, 9, 8, 70]);
  assert.deepEqual(added.map((k) => k[0]), [0, 1, 2, 5]);
  const replaced = insertKey(added, [1, 7, 7, 7, 7, 7, 6, 70]);
  assert.equal(replaced.length, 4);
  assert.equal(replaced[1][1], 7);
  assert.equal(nextKeyTime(replaced), 7);
  assert.equal(nextKeyTime([]), 0);
});

test('keys written without a field of view get one, so a key added to them leaves a track the video takes', () => {
  const pasted = parseShot('[0, 1, 2, 3, 4, 5, 6], [2, 1, 2, 3, 4, 5, 6]');
  assert.ok(!('error' in pasted));
  const added = insertKey(pasted.keys, keyOf(4, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 1, 60));
  assert.deepEqual(added.map((k) => k[7]), [74, 74, 60]);
  assert.ok(!('error' in parseShot(formatShot('estudio', { keys: added, flow: false, slow: 1 }))));
  assert.deepEqual(parseCamParam('0,1,2,3,4,5,6'), [[0, 1, 2, 3, 4, 5, 6, 74]]);
});

test('both interpolations pass through every key', () => {
  for (const at of [cameraAt, flowAt]) {
    for (const key of KEYS) assert.deepEqual(at(KEYS, key[0]).map((v) => Math.round(v ?? NaN)), key.slice(1));
  }
});

test('the pose of a sample looks at its look point', () => {
  const { pose, fov } = poseOfSample([10, 20, 30, 40, 50, -10, 55]);
  const d = lookDirection(pose.yaw, pose.pitch);
  const length = Math.hypot(30, 30, -40);
  assert.ok(Math.abs(d.x - 30 / length) < 1e-9 && Math.abs(d.y - 30 / length) < 1e-9 && Math.abs(d.z + 40 / length) < 1e-9);
  assert.equal(fov, 55);
});

test('a path plays to its last key, then stops or starts over from its first', () => {
  assert.deepEqual(advancePath({ seconds: 1, playing: false }, 1, 0, 5, false), { seconds: 1, playing: false });
  assert.deepEqual(advancePath({ seconds: 1, playing: true }, 1, 0, 5, false), { seconds: 2, playing: true });
  assert.deepEqual(advancePath({ seconds: 4.5, playing: true }, 1, 0, 5, false), { seconds: 5, playing: false });
  assert.deepEqual(advancePath({ seconds: 4.5, playing: true }, 1, 0, 5, true), { seconds: 0.5, playing: true });
  assert.deepEqual(advancePath({ seconds: 4.5, playing: true }, 1, 2, 5, true), { seconds: 2.5, playing: true });
  assert.deepEqual(advancePath({ seconds: 0, playing: true }, 1, 0, 0, true), { seconds: 0, playing: false });
});

test('a shot entry written as JSON, with quoted names, reads in full', () => {
  const text = '"estudio": { "viewer": "scene=1&map=shopping", "cam": [[0, 1, 2, 3, 4, 5, 6, 70]], "flow": true, "slow": 0.16 }';
  assert.partialDeepStrictEqual(parseShot(text), { viewer: 'scene=1&map=shopping', flow: true, slow: 0.16 });
});

test('a shot entry reads back as it was copied', () => {
  const shot = { viewer: 'scene=1&map=shopping&hud=0', keys: KEYS, flow: true, slow: 0.25 };
  const text = formatShot('estudio', shot);
  assert.match(text, /^  estudio: \{\n    viewer: 'scene=1&map=shopping&hud=0',\n    cam: \[\n      \[0, 0, 100, 0, 0, 100, -50, 74\],/);
  assert.deepEqual(parseShot(text), shot);
});

test('only the keys pasted are read too, and a broken track says why', () => {
  assert.deepEqual(parseShot('[[0, 1, 2, 3, 4, 5, 6, 70], [1.5, 1, 2, 3, 4, 5, -6]]'), { keys: [[0, 1, 2, 3, 4, 5, 6, 70], [1.5, 1, 2, 3, 4, 5, -6, 74]], flow: false, slow: 1 });
  assert.ok('error' in parseShot('cam: []'));
  assert.ok('error' in parseShot('[1, 0, 0, 0, 0, 0, 0, 70], [1, 0, 0, 0, 0, 0, 0, 70]'), 'times must rise');
});

test('the cam parameter carries the keys, and a broken one is no path', () => {
  assert.deepEqual(parseCamParam(formatCamParam(KEYS)), KEYS);
  assert.deepEqual(parseCamParam('0,1,2'), []);
  assert.deepEqual(parseCamParam(null), []);
});
