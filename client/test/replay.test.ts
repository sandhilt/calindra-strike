import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RESPAWN_TICKS, RF_ALIVE, RF_DROP, RF_ZOOM, TICK_MS, WEAPON } from '@calindra-strike/shared';
import {
  armReplay, interpolate, playerSnap, replayAt, ReplayHistory, sampleReplay, showDeathVignette,
  REPLAY_AFTER_MS, REPLAY_BEAT_MS, REPLAY_BEFORE_MS, REPLAY_KEEP_MS,
} from '../src/game/spectate/replay.ts';

const kill = { k: 'kill', by: 2, to: 1, w: WEAPON.RIFLE, hs: 1, streak: 1 } as const;
const shot = (id: number) => ({ k: 'shot' as const, id, w: WEAPON.RIFLE, o: [0, 60, 0], e: [100, 60, 0], h: 0 });
const row = (id: number, x = 0, flags = RF_ALIVE) => [id, x, 0, 0, 0, 0, flags, WEAPON.RIFLE];

function historyUntil(end: number): ReplayHistory {
  const history = new ReplayHistory();
  for (let t = 0; t <= end; t += 50) history.snapshot(t, [row(1, t / 10), row(2)]);
  return history;
}

test('the full beat, replay and fall fit inside a deathmatch respawn', () => {
  assert.ok(REPLAY_BEAT_MS + REPLAY_BEFORE_MS + REPLAY_AFTER_MS < RESPAWN_TICKS * TICK_MS);
});

test('a match with replays turned off arms none, however good the clip', () => {
  const clip = historyUntil(1500).cut(1500, kill);
  assert.equal(armReplay(clip, 0).kind, 'armed');
  assert.equal(armReplay(clip, 0, true).kind, 'off');
});

test('history expires by server time even with sparse snapshots', () => {
  const history = historyUntil(1000);
  history.shot(1000, shot(2));
  history.snapshot(1001 + REPLAY_KEEP_MS, [row(1)]);
  assert.equal(history.cut(1001 + REPLAY_KEEP_MS, kill), null);
});

test('cut retains the bracketing frame, both shooters and the lethal shot, independent of later history', () => {
  const history = historyUntil(5000);
  const death = 5025;
  const from = death - REPLAY_BEFORE_MS;
  history.shot(from - 1, shot(1));
  history.shot(from, shot(1));
  history.shot(death, shot(2));
  const clip = history.cut(death, kill)!;
  history.shot(death, shot(3));
  history.snapshot(death + REPLAY_KEEP_MS + 1, []);
  assert.equal(clip.from, from);
  assert.equal(clip.killer, 2);
  assert.equal(sampleReplay(clip, 1, from)?.x, from / 10);
  assert.equal(sampleReplay(clip, 1, death + 100)?.x, 500);
  assert.deepEqual(clip.shots.map(s => [s.t, s.event.id]), [[from, 1], [death, 2]]);
});

test('live and recorded samples wrap yaw, blend position, pitch and lean and switch weapon and flags halfway', () => {
  const a = [2, 0, 0, 0, Math.PI - 0.1, -1, RF_ALIVE, WEAPON.RIFLE];
  const b = [2, 400, 50, 0, -Math.PI + 0.1, 1, RF_ALIVE | RF_ZOOM, WEAPON.SNIPER, 1];
  const history = new ReplayHistory();
  history.snapshot(0, [row(1), a]);
  history.snapshot(1000, [row(1), b]);
  const clip = history.cut(1000, kill)!;
  const mid = sampleReplay(clip, 2, 500);
  assert.deepEqual(mid, interpolate(playerSnap(0, a), playerSnap(1000, b), 500));
  assert.deepEqual(mid, { t: 500, x: 200, y: 25, z: 0, yaw: Math.PI, pitch: 0, flags: b[6], w: b[7], lean: 0.5 });
  assert.equal(sampleReplay(clip, 2, 499)?.w, WEAPON.RIFLE);
  assert.equal(sampleReplay(clip, 2, 499)?.flags, RF_ALIVE);
  assert.equal(sampleReplay(clip, 2, 0)?.lean, 0);
});

test('a teleport over 400 units and an alive edge snap to the nearer pose', () => {
  const a = playerSnap(0, row(1));
  for (const b of [playerSnap(100, row(1, 401)), playerSnap(100, row(1, 10, 0))]) {
    assert.equal(interpolate(a, b, 49), a);
    assert.equal(interpolate(a, b, 50), b);
  }
  const history = new ReplayHistory();
  history.snapshot(0, [row(1), row(2)]);
  history.snapshot(500, [row(1)]);
  history.snapshot(1000, [row(1), row(2, 20)]);
  const clip = history.cut(1000, kill)!;
  assert.equal(sampleReplay(clip, 2, 249)?.x, 0);
  assert.equal(sampleReplay(clip, 2, 250), null);
  assert.equal(sampleReplay(clip, 2, 749), null);
  assert.equal(sampleReplay(clip, 2, 750)?.x, 20);
  assert.equal(sampleReplay(clip, 3, 1000), null);
});

test('skip a short life and start a partial replay at the first frame after death, parachute or teleport', () => {
  assert.equal(armReplay(historyUntil(950).cut(999, kill), 0).kind, 'off');
  for (const boundary of [[], [row(1, 0, 0)], [row(1, 0, RF_ALIVE | RF_DROP)], [row(1, 401)]]) {
    const history = historyUntil(1000);
    history.snapshot(1050, boundary);
    history.shot(1050, shot(1));
    history.snapshot(1100, [row(1)]);
    history.snapshot(2050, [row(1)]);
    assert.equal(history.cut(2050, kill), null);
    history.snapshot(2100, [row(1)]);
    const clip = history.cut(2100, kill)!;
    assert.equal(clip.from, 1100);
    assert.deepEqual(clip.shots, []);
  }
});

test('suicide and lava leave the victim as the chase target', () => {
  const history = historyUntil(1500);
  assert.equal(history.cut(1500, { ...kill, by: 1 })?.killer, null);
  assert.equal(history.cut(1500, { ...kill, lava: 1 })?.killer, null);
});

test('wall time advances from the scheduled start through death and stops after the fall', () => {
  const now = 12345;
  const start = now + REPLAY_BEAT_MS;
  const armed = armReplay(historyUntil(1500).cut(1500, kill), now);
  assert.equal(armed.kind, 'armed');
  assert.equal(replayAt(armed, start - 1), armed);
  const playing = replayAt(armed, start + 20);
  assert.equal(playing.kind, 'playing');
  assert.equal(playing.time, 20);
  assert.ok(playing.since < 0);
  const fall = replayAt(playing, start + 1500);
  assert.equal(fall.kind, 'playing');
  assert.equal(fall.since, 20);
  assert.equal(fall.time, 1500);
  const end = start + 1500 + REPLAY_AFTER_MS;
  assert.equal(replayAt(fall, end - 1).kind, 'playing');
  assert.equal(replayAt(fall, end).kind, 'off');
  assert.equal(replayAt(armed, end).kind, 'off', 'a suspended tab does not start a stale clip');
  for (const state of [armed, playing]) {
    const skipped = replayAt(state, 'skip');
    assert.equal(skipped.kind, 'off');
    assert.equal(replayAt(skipped, start + 50).kind, 'off');
  }
});

test('only the personal death camera and replay have a vignette', () => {
  const dead = { diedAt: 1, alive: false, spectator: false, podium: false, watchingRound: false, chasingTeammate: false };
  assert.equal(showDeathVignette(dead), true);
  assert.equal(showDeathVignette({ ...dead, diedAt: 0 }), false);
  for (const flag of ['alive', 'spectator', 'podium', 'watchingRound', 'chasingTeammate']) {
    assert.equal(showDeathVignette({ ...dead, [flag]: true }), false, flag);
  }
});
