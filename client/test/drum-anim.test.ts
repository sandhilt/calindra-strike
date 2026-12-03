import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firingOrder, chamberPosition, chambersFilled, drumLayout, droppedShell, ejectedShell } from '../src/game/render/drum-anim.ts';

test('a full drum is loaded in every chamber and has not turned', () => {
  const full = drumLayout(6, 6, 6);
  assert.equal(full.angle, 0);
  assert.deepEqual(full.loaded, Array(6).fill(true));
});

test('each round fired turns the drum one chamber and empties it, until none is left', () => {
  let previous = 0;
  for (let mag = 5; mag >= 0; mag--) {
    const { angle, loaded } = drumLayout(mag, 6, 6);
    assert.ok(angle > previous, 'the drum keeps turning forward');
    previous = angle;
    assert.equal(loaded.filter(Boolean).length, mag);
  }
  assert.deepEqual(drumLayout(0, 6, 6).loaded, Array(6).fill(false));
});

test('a halved drum only ever holds three rounds', () => {
  assert.equal(drumLayout(3, 3, 6).loaded.filter(Boolean).length, 3);
  assert.equal(drumLayout(1, 3, 6).loaded.filter(Boolean).length, 1);
  assert.equal(drumLayout(3, 3, 6).loaded.filter(Boolean).length, 3);
  assert.equal(drumLayout(0, 3, 6).loaded.some(Boolean), false);
});

test('a fired round leaves the chamber and falls out of view, and only inside its flight', () => {
  assert.equal(ejectedShell(-0.1).visible, false);
  assert.equal(ejectedShell(1).visible, false);
  const early = ejectedShell(0.2);
  const late = ejectedShell(0.9);
  assert.ok(early.visible && early.x < 0 && early.y > ejectedShell(0).y, 'it kicks out to the side the shooter sees');
  assert.ok(late.y < early.y, 'it falls');
  assert.ok(droppedShell(0.8).y < droppedShell(0.2).y);
});

test('a reload fills the drum chamber by chamber', () => {
  assert.equal(chambersFilled(0, 6, 6), 0);
  assert.equal(chambersFilled(1, 6, 6), 6);
  assert.equal(chambersFilled(0.5, 6, 6), 3);
  assert.equal(chambersFilled(1, 3, 6), 3);
});

test('the next round to fire is always at the top, and half way through the rounds left sit on the side the shooter sees', () => {
  for (let mag = 6; mag >= 1; mag--) {
    const { angle, loaded } = drumLayout(mag, 6, 6);
    const positions = loaded.flatMap((on, k) => (on ? [chamberPosition(k, angle, 6)] : []));
    assert.ok(positions.some((p) => Math.min(p, 2 * Math.PI - p) < 1e-9), 'one loaded chamber is at the top, ready to fire');
  }
  const half = drumLayout(3, 6, 6);
  for (const [k, on] of half.loaded.entries()) {
    if (on) assert.ok(chamberPosition(k, half.angle, 6) === 0 || chamberPosition(k, half.angle, 6) >= Math.PI, 'the rounds left are on the left, top');
  }
});

test('an eight-chamber drum advances and fills in its own firing order', () => {
  assert.deepEqual(firingOrder(8), [0, 7, 6, 5, 4, 3, 2, 1]);
  const layout = drumLayout(7, 8, 8);
  assert.equal(layout.angle, Math.PI / 4);
  assert.equal(layout.loaded[0], false);
  assert.equal(chamberPosition(7, layout.angle, 8), 0);
  assert.equal(chambersFilled(0.5, 8, 8), 4);
});
