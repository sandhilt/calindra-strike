import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RF_ALIVE, RF_DROP, SURVIVOR_TEAM, ZOMBIE_TEAM, type EliminationSnapshot, waitsOutRound } from '@calindra-strike/shared';
import { canRunSpectatorAction, canWatchEliminationRound, deathLookTarget, deathSpectateTargets, defaultWatchTeam } from '../src/game/spectate/death.ts';

test('Debug Defusion death spectate lists only living teammates in cycling order, including skydivers', () => {
  const players = [
    { id: 9, team: 0, flags: RF_ALIVE | RF_DROP },
    { id: 7, team: 1, flags: RF_ALIVE },
    { id: 5, team: 0, flags: 0 },
    { id: 3, team: 0, flags: RF_ALIVE },
    { id: 2, team: undefined, flags: RF_ALIVE },
  ];
  assert.deepEqual(deathSpectateTargets(players, 0), [3, 9]);
  assert.deepEqual(deathSpectateTargets(players, 1), [7]);
});

test('Debug Defusion death spectate has no target when every teammate is dead or missing', () => {
  const players = [
    { id: 1, team: 0, flags: RF_DROP },
    { id: 2, team: 1, flags: RF_ALIVE },
    { id: 3, team: -1, flags: RF_ALIVE },
  ];
  assert.deepEqual(deathSpectateTargets(players, 0), []);
  assert.deepEqual(deathSpectateTargets(players, -1), []);
});

test('dead players can watch every live elimination round phase until respawn', () => {
  const counts = { number: 1, alive: 1, teamsAlive: null };
  const rounds: EliminationSnapshot[] = [
    { ...counts, kind: 'waiting' },
    { ...counts, kind: 'playing', endsAt: 90_000 },
    { ...counts, kind: 'pause', nextAt: 94_000, winner: 1 },
  ];
  for (const round of rounds) {
    assert.equal(canWatchEliminationRound({ mode: 'lms', phase: 'live' }, round, false), true);
    assert.equal(canWatchEliminationRound({ mode: 'gincana', phase: 'live' }, round, false), true);
    assert.equal(canWatchEliminationRound({ mode: 'lms', phase: 'live' }, round, true), false);
    assert.equal(canWatchEliminationRound({ mode: 'lms', phase: 'podium' }, round, false), false);
    assert.equal(canWatchEliminationRound({ mode: 'lms', phase: 'warmup' }, round, false), false);
    assert.equal(canWatchEliminationRound({ mode: 'defuse', phase: 'live' }, round, false), false);
  }
  assert.equal(canWatchEliminationRound({ mode: 'lms', phase: 'live' }, undefined, false), false);
});

test('Gincana defaults to living teammates and falls back to the other team', () => {
  assert.equal(defaultWatchTeam(0, [1, 0]), 0);
  assert.equal(defaultWatchTeam(1, [0, 1]), 1);
  assert.equal(defaultWatchTeam(0, [undefined, 1]), 1);
  assert.equal(defaultWatchTeam(1, [0]), 0);
  assert.equal(defaultWatchTeam(-1, [0]), 0);
  assert.equal(defaultWatchTeam(0, [undefined, -1]), -1);
  assert.equal(defaultWatchTeam(1, []), -1);
});

test('eliminated players can control the camera and open the menu while join stays exclusive to spectators', () => {
  assert.equal(canRunSpectatorAction({ kind: 'join' }, 'spectator'), true);
  assert.equal(canRunSpectatorAction({ kind: 'join' }, 'eliminated'), false);
  for (const kind of ['mode', 'next', 'prev', 'menu'] as const) {
    assert.equal(canRunSpectatorAction({ kind }, 'eliminated'), true);
  }
  assert.equal(canRunSpectatorAction({ kind: 'team', team: 0 }, 'eliminated'), true);
});

test('the death camera turns to the killer, then to who it already watches, then to the nearest player', () => {
  const body = { x: 0, y: 0, z: 0 };
  const near = { id: 4, x: 30, y: 0, z: 0 };
  const far = { id: 5, x: 200, y: 0, z: 0 };
  const killer = { id: 9, x: 400, y: 0, z: 0 };
  assert.equal(deathLookTarget(9, -1, [far, near, killer], body)?.id, 9);
  assert.equal(deathLookTarget(9, -1, [far, near], body)?.id, 4, 'killer out of view: nearest player');
  assert.equal(deathLookTarget(9, 5, [far, near], body)?.id, 5, 'keeps who it watches while they stay in view');
  assert.equal(deathLookTarget(-1, 5, [near], body)?.id, 4, 'the watched player left view: nearest again');
  assert.equal(deathLookTarget(-1, -1, [], body), null, 'nobody in view: the caller looks down at the body');
});

test('a dead zombie keeps its own view, because it respawns inside the round', () => {
  const round: EliminationSnapshot = { kind: 'playing', number: 1, endsAt: 90_000, alive: 2, teamsAlive: [1, 1] };
  assert.equal(canWatchEliminationRound({ mode: 'zumbi', phase: 'live' }, round, false, ZOMBIE_TEAM), false, 'it is back on its feet in 5 s');
  assert.equal(canWatchEliminationRound({ mode: 'zumbi', phase: 'live' }, round, false, SURVIVOR_TEAM), true, 'a survivor is out until the next round');
  assert.equal(waitsOutRound('zumbi', 'live', false, ZOMBIE_TEAM), false, 'and its idle clock keeps running');
  assert.equal(waitsOutRound('zumbi', 'live', false, SURVIVOR_TEAM), true);
});
