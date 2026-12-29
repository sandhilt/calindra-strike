import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RF_VEST, SNAPSHOT_EVERY_TICKS, WEAPON, type ServerMsg } from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';

test('a snapshot says who wears a vest, and nothing about how much armour is left', () => {
  const messages: ServerMsg[] = [];
  const game = new Game({ maxPlayers: 16, matchMs: 120_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'ffa', random: () => 0.4 });
  const wearer = game.join('A', 0, WEAPON.RIFLE, () => {}) as ServerPlayer;
  const watcher = game.join('B', 0, WEAPON.RIFLE, (data) => messages.push(JSON.parse(data))) as ServerPlayer;
  wearer.state.dropping = false;
  watcher.state.dropping = false;
  const row = (armor: number) => {
    wearer.state.armor = armor;
    for (let i = 0; i < SNAPSHOT_EVERY_TICKS; i++) game.update();
    const snap = messages.findLast((m) => m.t === 'snap');
    assert.ok(snap?.t === 'snap');
    const seen = snap.ps.find((r) => r[0] === wearer.id);
    assert.ok(seen);
    return seen;
  };
  assert.equal(row(0)[6] & RF_VEST, 0, 'no armour, no vest');
  const full = row(100);
  assert.equal(full[6] & RF_VEST, RF_VEST);
  const worn = row(1);
  assert.equal(worn[6] & RF_VEST, RF_VEST, 'the last point of armour still shows it');
  assert.deepEqual(worn.slice(6), full.slice(6), 'a full vest and an almost spent one look the same on the wire');
  assert.equal(row(0)[6] & RF_VEST, 0, 'it goes when the armour runs out');
});
