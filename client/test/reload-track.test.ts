import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RELOAD_CUE_AT, type ReloadCursor } from '@calindra-strike/shared';
import { type MovesTrack, movesAt, NO_MOVES } from '../src/game/render/reload-track.ts';

const at = (phase: ReloadCursor['phase'], t: number): ReloadCursor => ({ phase, t, shell: 0 });

/** A track that lifts the spare in the out phase and seats it again on the in cue: the shape every magazine track keeps. */
const lift: MovesTrack = {
  keys: [
    { phase: 'out', at: 0.5, spare: { y: 4 } },
    { phase: 'in', at: RELOAD_CUE_AT.in, spare: { y: 0 } },
  ],
};

test('a track starts and ends at rest on every channel', () => {
  assert.deepEqual(movesAt(lift, 0, at('out', 0)), NO_MOVES, 'start');
  assert.deepEqual(movesAt(lift, 0, at('bolt', 1)), NO_MOVES, 'end');
});

test('a key is exact at its own moment and eases between keys', () => {
  assert.equal(movesAt(lift, 0, at('out', 0.5)).spareY, 4);
  assert.equal(movesAt(lift, 0, at('in', RELOAD_CUE_AT.in)).spareY, 0, 'seated at the in cue');
  const between = movesAt(lift, 0, at('out', 0.75)).spareY;
  assert.ok(between > 0 && between < 4, 'eased, not stepped');
  assert.equal(movesAt(lift, 0, at('out', 0.5)).spareY, movesAt(lift, 0, at('out', 0.5)).spareY);
});

test('a channel eases back to rest once its last key has passed, by the end of the bolt phase', () => {
  const held: MovesTrack = { keys: [{ phase: 'in', at: 0.2, gun: { roll: 0.5 } }] };
  assert.equal(movesAt(held, 0, at('in', 0.2)).gunRoll, 0.5, 'exact on the key');
  const back = movesAt(held, 0, at('in', 0.6)).gunRoll;
  assert.ok(back > 0 && back < 0.5, 'easing back after the key');
  assert.equal(movesAt(held, 0, at('bolt', 1)).gunRoll, 0, 'back at rest by the end');
});

test('a key tagged with a lane moves only that gun, and an untagged key moves both', () => {
  const pair: MovesTrack = {
    keys: [
      { phase: 'out', at: 0.5, lane: 1, gun: { side: 3 } },
      { phase: 'out', at: 0.5, gun: { up: 2 } },
    ],
  };
  const first = movesAt(pair, 0, at('out', 0.5));
  const second = movesAt(pair, 1, at('out', 0.5));
  assert.equal(first.gunSide, 0);
  assert.equal(second.gunSide, 3);
  assert.equal(first.gunUp, 2);
  assert.equal(second.gunUp, 2);
});

test('a phase the track does not cover writes rest', () => {
  assert.deepEqual(movesAt(lift, 0, at('shell' as ReloadCursor['phase'], 0.5)), NO_MOVES);
});

test('the offsets stay one set of fields, so a frame adds no keys to the pose', () => {
  assert.deepEqual(Object.keys(movesAt(lift, 0, at('out', 0.1))).sort(), Object.keys(NO_MOVES).sort());
});
