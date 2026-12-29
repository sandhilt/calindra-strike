import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
  applyCmd, CollisionWorld, INTERP_DELAY_MS, liftClockTick, snowCoverAt, TICK_MS, WEAPON, WEATHER_SLOT_MS, type Cmd,
} from '@calindra-strike/shared';
import { Game } from '../src/game.ts';

it('replays authoritative movement across a snow edge with the same command clock', () => {
  const game = new Game({
    maxPlayers: 8, matchMs: 180_000, podiumMs: 5000, warmupMinPlayers: 2,
    maps: ['forja'], modes: 'tdm', requireReady: false, weatherSeed: 424_242,
  });
  const player = game.join('Walker', 0, WEAPON.RIFLE, () => {});
  if (typeof player === 'string') assert.fail(player);
  game['tick'] = Math.round((7 * WEATHER_SLOT_MS + 90_000) / TICK_MS);
  Object.assign(player.state, { x: -400, y: 0, z: -600, vx: 165, onGround: true, dropping: false });
  const id = player.id;
  const seed = game['matchInfo']().weatherSeed ?? 0;
  const checkpoint = structuredClone(player.state);
  const map = game['map'];
  const client = new CollisionWorld(map);
  const dry = new CollisionWorld(map);
  const predicted = structuredClone(checkpoint);
  const withoutSnow = structuredClone(checkpoint);
  const rules = { weaponJam: game['matchInfo']().weaponJam };

  function predict(cmd: Cmd, tick: number): void {
    client.liftTick = liftClockTick(cmd.interp, INTERP_DELAY_MS, tick);
    client.snowCover = snowCoverAt(map, client.liftTick * TICK_MS, seed);
    applyCmd(client, predicted, cmd, id, rules);
  }

  const pending: { cmd: Cmd; tick: number }[] = [];
  const surfaces = new Set<boolean>();
  for (let seq = 1; seq <= 45; seq++) {
    const tick = game['tick'] + 1;
    const cmd = { seq, buttons: 0, yaw: 0, pitch: 0, weapon: 0, interp: Math.round(tick * TICK_MS) - INTERP_DELAY_MS };
    game.input(player, [cmd]);
    game.update();
    surfaces.add(game['world'].slippery(player.state.x, player.state.y, player.state.z));
    predict(cmd, tick);
    applyCmd(dry, withoutSnow, cmd, player.id, rules);
    if (seq <= 15) Object.assign(checkpoint, structuredClone(player.state));
    else pending.push({ cmd, tick });
  }
  assert.deepEqual(surfaces, new Set([false, true]));
  assert.ok(player.state.x > withoutSnow.x + 8, 'the server must coast farther in snow');
  assert.equal(predicted.x, player.state.x);
  assert.equal(predicted.z, player.state.z);

  Object.assign(predicted, checkpoint);
  // A later frame can have advanced the estimated server tick since these commands were sent.
  for (const { cmd, tick } of pending) predict(cmd, tick + 7);
  assert.deepEqual([predicted.x, predicted.y, predicted.z, predicted.vx, predicted.vz],
    [player.state.x, player.state.y, player.state.z, player.state.vx, player.state.vz]);
});
