import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RELOAD_CUE_AT, type ReloadCursor } from '@calindra-strike/shared';
import { CHANNELS, type MovesTrack, type MoveOffsets, NO_MOVES, movesAt } from '../src/game/render/reload-track.ts';
import { RIFLE_MOVES } from '../src/game/render/reload-moves/rifles.ts';
import { RELOAD_STYLES, type ReloadStyleId } from '../src/game/render/reload-style.ts';

/** The seven rifles' reload styles, one per gun, in roster order. */
const RIFLE_STYLES: readonly ReloadStyleId[] = [
  'rifleSideHandle', 'rifleRockLock', 'rifleBoltCatch', 'rifleHandleUp', 'bullpupBehindGrip', 'bullpupLongPull', 'rifleClippedMags',
];

/** One moment on the track's timeline, 0..3: out, in and bolt, each a unit long (see `reload-track.ts`). */
const PHASES: readonly ReloadCursor['phase'][] = ['out', 'in', 'bolt'];
const at = (s: number, lane: 0 | 1 = 0): ReloadCursor => {
  const p = Math.min(PHASES.length - 1, Math.floor(s));
  return { phase: PHASES[p], t: s - p, shell: 0 };
};
const sampleAt = (track: MovesTrack, s: number): MoveOffsets => movesAt(track, 0, at(s));

/** One grid step is about one frame of a reload that lasts a second and a half: the largest change of a channel across it (a unit of length or radians). */
const STEP = 0.02;
const MAX_STEP_CHANGE = 2;

test('every rifle has a track of its own, keyed by its reload style', () => {
  const seen = new Set<string>();
  for (const id of RIFLE_STYLES) {
    const mechanism = RELOAD_STYLES[id];
    assert.equal(mechanism.kind, 'magazine', id);
    assert.ok(mechanism.moves, id + ' has no track');
    assert.equal(mechanism.moves, RIFLE_MOVES[id], id + ' reads another table');
    assert.ok(mechanism.moves.keys.length > 0, id);
    seen.add(JSON.stringify(mechanism.moves.keys));
  }
  assert.equal(seen.size, RIFLE_STYLES.length, 'two rifles share a track');
});

test('every rifle track starts and ends at rest', () => {
  for (const id of RIFLE_STYLES) {
    const track = RIFLE_MOVES[id];
    assert.deepEqual(sampleAt(track, 0), NO_MOVES, id + ' start');
    assert.deepEqual(sampleAt(track, 3), NO_MOVES, id + ' end');
  }
});

test('every rifle track moves smoothly: no channel jumps between two frames', () => {
  for (const id of RIFLE_STYLES) {
    const track = RIFLE_MOVES[id];
    let prev = sampleAt(track, 0);
    for (let s = STEP; s <= 3 + 1e-9; s += STEP) {
      const now = sampleAt(track, s);
      for (const { field } of CHANNELS) {
        const d = Math.abs(now[field] - prev[field]);
        assert.ok(d <= MAX_STEP_CHANGE, `${id} ${field} jumps ${d.toFixed(3)} at ${s.toFixed(3)}`);
      }
      prev = now;
    }
  }
});

test('a rifle track leaves the fresh magazine where it belongs at the in cue', () => {
  for (const id of RIFLE_STYLES) {
    const seated = sampleAt(RIFLE_MOVES[id], 1 + RELOAD_CUE_AT.in);
    for (const field of ['spareX', 'spareY', 'spareZ', 'spareRx', 'spareRy', 'spareRz'] as const) {
      assert.equal(seated[field], 0, `${id} ${field} at the in cue`);
    }
  }
});
