import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INSPECT_VIEWS, MAX_ORBIT_PITCH, MAX_ZOOM_SHARE, MIN_ZOOM_SHARE, dragOrbit, fitDistance, orbitPosition, panOrbit, zoomOrbit, type Orbit } from '../src/debug/model-inspect.ts';
import { parseInspectView, viewerRequest } from '../src/debug/weapon-debug.ts';

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const at = (orbit: Orbit) => orbitPosition(orbit);

test('the fixed views put the camera on the named side of a gun that points down -z', () => {
  const base = { distance: 10, target: [0, 0, 0] as const };
  const left = at({ ...base, ...INSPECT_VIEWS.left });
  assert.ok(near(left[0], -10) && near(left[1], 0), 'left looks from -x');
  assert.ok(near(at({ ...base, ...INSPECT_VIEWS.right })[0], 10), 'right looks from +x');
  assert.ok(near(at({ ...base, ...INSPECT_VIEWS.front })[2], -10), 'front looks down the barrel from -z');
  assert.ok(near(at({ ...base, ...INSPECT_VIEWS.back })[2], 10));
  assert.ok(at({ ...base, ...INSPECT_VIEWS.top })[1] > 9.9, 'top looks from above');
  assert.ok(at({ ...base, ...INSPECT_VIEWS.bottom })[1] < -9.9);
});

test('the camera stays at its distance from the target whatever the drag, and never flips over the top', () => {
  let orbit: Orbit = { yaw: 0, pitch: 0, distance: 7, target: [1, 2, 3] };
  for (let i = 0; i < 50; i++) orbit = dragOrbit(orbit, 13, 40);
  assert.ok(orbit.pitch <= MAX_ORBIT_PITCH);
  const [x, y, z] = orbitPosition(orbit);
  assert.ok(near(Math.hypot(x - 1, y - 2, z - 3), 7));
});

test('framing fits the model and zoom stays within its limits', () => {
  const fit = fitDistance(10, 35, 16 / 9);
  assert.ok(fit > 10 / Math.sin((35 * Math.PI) / 360) * 0.99);
  const orbit: Orbit = { yaw: 0, pitch: 0, distance: fit, target: [0, 0, 0] };
  assert.ok(near(zoomOrbit(orbit, -1e6, fit).distance, fit * MIN_ZOOM_SHARE));
  assert.ok(near(zoomOrbit(orbit, 1e6, fit).distance, fit * MAX_ZOOM_SHARE));
  assert.ok(fitDistance(10, 35, 0.5) > fit, 'a narrow window backs off to fit the width');
});

test('a pan moves the target across the view, not toward it', () => {
  const orbit: Orbit = { yaw: 0, pitch: 0, distance: 10, target: [0, 0, 0] };
  const moved = panOrbit(orbit, 100, 0, 1000);
  assert.ok(Math.abs(moved.target[0]) > 0 && near(moved.target[2], 0), 'from behind, a sideways drag moves along x');
  const up = panOrbit(orbit, 0, 100, 1000);
  assert.ok(up.target[1] > 0 && near(up.target[0], 0), 'a drag down raises the target');
});

test('the viewer URL opens the inspector on a fixed view', () => {
  const request = viewerRequest('?viewer&inspect=1&weapon=awp&view=left');
  assert.equal(request?.inspect, true);
  assert.equal(request?.view, 'left');
  assert.equal(parseInspectView('sideways'), null);
  assert.equal(viewerRequest('?viewer')?.inspect, false);
});
