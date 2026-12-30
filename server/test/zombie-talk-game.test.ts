import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SNAPSHOT_EVERY_TICKS, TICK_MS, WEAPON, ZOMBIE_TALK_LINE_COUNT, ZOMBIE_TEAM, type ServerMsg,
} from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';
import { seededRandom } from './helpers.ts';

type Snap = Extract<ServerMsg, { t: 'snap' }>;

/** Six people on the Sala de Servidores, started as soon as they are in, like the zombie tests' harness. */
function round() {
  const game = new Game({ maxPlayers: 12, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 6, modes: 'zumbi', maps: ['servidores'], random: seededRandom(4) });
  const inbox = new Map<ServerPlayer, ServerMsg[]>();
  const everyone = Array.from({ length: 6 }, (_, i) => {
    const messages: ServerMsg[] = [];
    const p = game.join(`P${i}`, 0, WEAPON.RIFLE, (data) => messages.push(JSON.parse(data)));
    assert.ok(typeof p !== 'string');
    inbox.set(p, messages);
    return p;
  });
  const run = (n: number) => { for (let i = 0; i < n; i++) game.update(); };
  const snap = (p: ServerPlayer): Snap => {
    run(SNAPSHOT_EVERY_TICKS);
    const last = inbox.get(p)?.findLast((m) => m.t === 'snap');
    assert.ok(last?.t === 'snap');
    return last;
  };
  run(1);
  return { game, run, snap, everyone };
}

describe('zombie talk on the wire', () => {
  it('sends the line on the air to a person near a pair of zombies, once the round has risen', () => {
    const { game, run, snap, everyone } = round();
    // Run until the first zombie rises: the round has zombies, and the talk may start.
    for (let i = 0; i < 120_000 / TICK_MS && game['zombieObjective'].phase === 'calm'; i++) run(1);
    assert.notEqual(game['zombieObjective'].phase, 'calm');

    // Two people become zombies beside a listener: the rule that real zombie players talk like bots.
    const [listener, a, b] = everyone;
    for (const z of [a, b]) z.team = ZOMBIE_TEAM;
    for (const [z, dx, dz] of [[a, 120, 0], [b, 120, 140]] as const) {
      z.state.x = listener.state.x + dx;
      z.state.y = listener.state.y;
      z.state.z = listener.state.z + dz;
    }

    let row: ReturnType<typeof snap>['zt'] = undefined;
    for (let i = 0; i < 60_000 / TICK_MS && row === undefined; i++) row = snap(listener).zt;
    assert.ok(row, 'the pair speaks within a minute');
    assert.ok([a.id, b.id].includes(row[0]), 'the speaker is one of the pair');
    assert.ok(row[1] >= 0 && row[1] < ZOMBIE_TALK_LINE_COUNT, 'the line is a known code');
    assert.ok(row[2] >= 1, 'the line carries its count');
  });
});
