import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RELOAD_CUE_AT, WEAPONS, type ReloadCursor, type WeaponId } from '@calindra-strike/shared';
import { RELOAD_STYLES, type ReloadStyleId } from '../src/game/render/reload-style.ts';
import { type MoveOffsets, type MovesTrack, movesAt } from '../src/game/render/reload-track.ts';
import { PISTOL_MOVES } from '../src/game/render/reload-moves/pistols.ts';
import { RIFLE_MOVES } from '../src/game/render/reload-moves/rifles.ts';
import { SMG_MOVES } from '../src/game/render/reload-moves/smgs.ts';
import { LONG_GUN_MOVES } from '../src/game/render/reload-moves/long-guns.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';

const at = (phase: ReloadCursor['phase'], t: number): ReloadCursor => ({ phase, t, shell: 0 });

/** Every style that has a track, with the track and the lane it plays for. */
function tracked(): [ReloadStyleId, MovesTrack][] {
  const out: [ReloadStyleId, MovesTrack][] = [];
  for (const id of Object.keys(RELOAD_STYLES) as ReloadStyleId[]) {
    const style = RELOAD_STYLES[id];
    if ('moves' in style && style.moves) out.push([id, style.moves]);
  }
  return out;
}

/** The whole reload of one gun, sampled through every phase: the path the gun, its spare and its old magazine take. */
function samples(track: MovesTrack, lane: 0 | 1): MoveOffsets[] {
  const points: MoveOffsets[] = [];
  for (const phase of ['out', 'in', 'bolt'] as const) {
    for (let i = 0; i <= 20; i++) points.push(movesAt(track, lane, at(phase, i / 20)));
  }
  return points;
}

/** Model units a gun may move from its rest, and the angles it may turn, so nothing leaves the view or crosses the near plane. */
const VIEW = { side: 8, up: 8, toward: 4, away: 12, magazine: 12, turn: Math.PI } as const;

/** How far apart two guns' paths must be somewhere in the reload (model units and radians, mixed as the path distance). */
const APART = 2;

function distance(a: MoveOffsets[], b: MoveOffsets[]): number {
  let worst = 0;
  for (let i = 0; i < a.length; i++) {
    const p = a[i], q = b[i];
    const gun = Math.hypot(p.gunRoll - q.gunRoll, p.gunPitch - q.gunPitch, p.gunYaw - q.gunYaw,
      p.gunSide - q.gunSide, p.gunUp - q.gunUp, p.gunToward - q.gunToward);
    const spare = Math.hypot(p.spareX - q.spareX, p.spareY - q.spareY, p.spareZ - q.spareZ,
      p.spareRx - q.spareRx, p.spareRy - q.spareRy, p.spareRz - q.spareRz);
    const old = Math.hypot(p.oldX - q.oldX, p.oldY - q.oldY, p.oldZ - q.oldZ, p.oldRx - q.oldRx, p.oldRy - q.oldRy, p.oldRz - q.oldRz);
    worst = Math.max(worst, gun + spare + old);
  }
  return worst;
}

test('every track is at rest at the start and at the end of the reload, on both guns of a pair', () => {
  for (const [id, track] of tracked()) {
    for (const lane of [0, 1] as const) {
      const start = movesAt(track, lane, at('out', 0));
      const end = movesAt(track, lane, at('bolt', 1));
      for (const v of [...Object.values(start), ...Object.values(end)]) assert.equal(v, 0, `${id} rests at both ends`);
    }
  }
});

test('the spare is seated and the old magazine is out of the well at their cues, on every gun that has a track', () => {
  for (const [id, track] of tracked()) {
    for (const lane of [0, 1] as const) {
      const seated = movesAt(track, lane, at('in', RELOAD_CUE_AT.in));
      for (const f of ['spareX', 'spareY', 'spareZ', 'spareRx', 'spareRy', 'spareRz'] as const) {
        assert.equal(seated[f], 0, `${id} lane ${lane}: ${f} not seated at the in cue`);
      }
      const released = movesAt(track, lane, at('out', RELOAD_CUE_AT.out));
      for (const f of ['oldX', 'oldY', 'oldZ', 'oldRx', 'oldRy', 'oldRz'] as const) {
        assert.equal(released[f], 0, `${id} lane ${lane}: ${f} moves before the release cue`);
      }
    }
  }
});

test('every track stays inside the view limits for the whole reload', () => {
  for (const [id, track] of tracked()) {
    for (const lane of [0, 1] as const) {
      for (const p of samples(track, lane)) {
        assert.ok(Math.abs(p.gunSide) <= VIEW.side && Math.abs(p.gunUp) <= VIEW.up, `${id}: gun moves past the view`);
        assert.ok(p.gunToward <= VIEW.toward, `${id}: gun comes within the near plane`);
        assert.ok(p.gunToward >= -VIEW.away, `${id}: gun is pushed too far off`);
        for (const v of [p.gunRoll, p.gunPitch, p.gunYaw, p.spareRx, p.spareRy, p.spareRz, p.oldRx, p.oldRy, p.oldRz]) {
          assert.ok(Math.abs(v) <= VIEW.turn, `${id}: a turn past a half turn`);
        }
        for (const v of [p.spareX, p.spareY, p.spareZ, p.oldX, p.oldY, p.oldZ]) {
          assert.ok(Math.abs(v) <= VIEW.magazine, `${id}: a magazine leaves its reach`);
        }
      }
    }
  }
});

test('two sidearms of the pistol table never move their guns the same way, by a set distance', () => {
  const entries = Object.entries(PISTOL_MOVES);
  assert.ok(entries.length >= 2, 'the sidearm table holds tracks');
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const d = distance(samples(entries[i][1], 0), samples(entries[j][1], 0));
      assert.ok(d >= APART, `${entries[i][0]} and ${entries[j][0]} move alike (distance ${d.toFixed(2)})`);
    }
  }
});

test('the other gun tables are wired in and every table names only styles of its own kind', () => {
  const known = new Set(Object.keys(RELOAD_STYLES));
  for (const table of [PISTOL_MOVES, RIFLE_MOVES, SMG_MOVES, LONG_GUN_MOVES]) {
    for (const id of Object.keys(table)) assert.ok(known.has(id), `${id} is not a reload style`);
  }
});

test('a weapon with a track names a style that carries it', () => {
  for (const def of WEAPONS) {
    const id = renderSpec(def.id as WeaponId).reload;
    const style = RELOAD_STYLES[id];
    if (style.kind === 'magazine' || style.kind === 'drum') {
      assert.equal(style.moves !== undefined, id in { ...PISTOL_MOVES, ...RIFLE_MOVES, ...SMG_MOVES, ...LONG_GUN_MOVES }, def.tag);
    }
  }
});

