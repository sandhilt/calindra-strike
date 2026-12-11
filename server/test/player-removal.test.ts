import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON } from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';
import type { CombatLog } from '../src/combat-log.ts';
import { seededRandom } from './helpers.ts';

/** The single documented cast of the private combat log, to read how many players it still tracks. */
const combatLogOf = (game: Game): CombatLog => (game as unknown as { combat: CombatLog }).combat;

function setup(botFill: number) {
  const game = new Game({
    maxPlayers: 16, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 1, modes: 'ffa', random: seededRandom(7), weaponJam: false,
    botFill, combatLog: () => {},
  });
  const events: Array<{ k: string; id: number }> = [];
  const join = (name: string, tap = false): ServerPlayer => {
    const send = tap ? (data: string) => {
      const msg = JSON.parse(data) as { t: string; e?: Array<{ k: string; id: number }> };
      if (msg.t === 'ev') events.push(...(msg.e ?? []));
    } : () => {};
    return game.join(name, 0, WEAPON.RIFLE, send) as ServerPlayer;
  };
  return { game, join, events, log: combatLogOf(game) };
}

describe('one removal path for players', () => {
  it('the combat log forgets every player who leaves or is culled (QA probe: botFill 8, five humans in and out)', () => {
    const { game, join, log } = setup(8);
    const first = join('H1');
    game.update();
    assert.equal(game.players.size, 8);
    assert.ok(log.tracked <= game.players.size);
    const humans = [first, ...[2, 3, 4, 5].map((i) => join(`H${i}`))];
    game.update();
    assert.equal(game.players.size, 8);
    assert.ok(log.tracked <= game.players.size, `tracked ${log.tracked} for ${game.players.size} players`);
    for (const h of humans) {
      game.leave(h.id);
      assert.ok(log.tracked <= game.players.size, `tracked ${log.tracked} for ${game.players.size} players`);
    }
    assert.equal(game.players.size, 0);
    assert.equal(log.tracked, 0);
  });

  it('a bot culled to make room for a human is forgotten, with no human leaving', () => {
    const { game, join, log } = setup(8);
    join('H1');
    game.update();
    const before = new Set(game.players.keys());
    join('H2');
    game.update();
    const culled = [...before].filter((id) => !game.players.has(id));
    assert.equal(culled.length, 1);
    assert.ok(log.tracked <= game.players.size, `tracked ${log.tracked} for ${game.players.size} players`);
    assert.equal(log.tracked, game.players.size);
  });

  it('still says `leave` once per removed id, for a leaving human and for a culled bot', () => {
    const { game, join, events } = setup(4);
    join('Watcher', true);
    game.update();
    events.length = 0;
    const second = join('H2');
    game.update();
    const culled = events.filter((e) => e.k === 'leave');
    assert.equal(culled.length, 1);
    assert.ok(!game.players.has(culled[0].id));
    events.length = 0;
    game.leave(second.id);
    game.update();
    const left = events.filter((e) => e.k === 'leave').map((e) => e.id);
    assert.ok(left.includes(second.id));
    assert.equal(left.filter((id) => id === second.id).length, 1);
  });
});
