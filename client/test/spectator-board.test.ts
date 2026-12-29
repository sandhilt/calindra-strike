import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SPECTATORS, teamPair } from '@calindra-strike/shared';
import { boardTotals, spectatorRows, spectatorStrip, totalsLabel, watchingLabel, watchTint } from '../src/game/spectate/board.ts';

// The Tab board is min(760px, 92vw) wide with 22px padding on each side (styles.css .scoreboard).
// Helheim (purple) against Asgard (gold): the pair a match might draw.
const SIDES = teamPair([8, 0]);

const DESKTOP_INNER_PX = 760 - 44;
const PHONE_INNER_PX = 390 * 0.92 - 44;

test('spectatorRows marks the local spectator and names an empty name', () => {
  const rows = spectatorRows([[4, 'Ana', 0], [7, '', -1]], 7);
  assert.deepEqual(rows, [
    { id: 4, name: 'Ana', watching: 0, me: false },
    { id: 7, name: 'espectador', watching: -1, me: true },
  ]);
});

test('spectatorRows of an empty list is empty', () => {
  assert.deepEqual(spectatorRows([], 1), []);
});

test('boardTotals counts bots as players, since the board lists them among the players', () => {
  const totals = boardTotals([{ bot: false }, { bot: true }, { bot: true }], 3);
  assert.deepEqual(totals, { players: 3, bots: 2, spectators: 3, total: 6 });
});

test('totalsLabel names the bots and uses singular and plural forms', () => {
  assert.equal(totalsLabel({ players: 3, bots: 2, spectators: 3, total: 6 }), '3 jogadores (2 bots) · 3 espectadores · total 6');
  assert.equal(totalsLabel({ players: 1, bots: 0, spectators: 1, total: 2 }), '1 jogador · 1 espectador · total 2');
  assert.equal(totalsLabel({ players: 0, bots: 0, spectators: 0, total: 0 }), '0 jogadores · 0 espectadores · total 0');
});

test('watchingLabel names the side in a team match, asks for a side before one is picked, and says watching in free-for-all', () => {
  assert.equal(watchingLabel(1, true, t => SIDES[t].name), `assistindo ${SIDES[1].name}`);
  assert.equal(watchingLabel(0, true, t => SIDES[t].name), `assistindo ${SIDES[0].name}`);
  assert.equal(watchingLabel(-1, true, t => SIDES[t].name), 'escolhendo lado');
  assert.equal(watchingLabel(-1, false, t => SIDES[t].name), 'assistindo');
});

test('spectatorStrip shows nothing with no spectators', () => {
  assert.deepEqual(spectatorStrip(0, DESKTOP_INNER_PX), { show: false, names: false });
});

test('spectatorStrip carries every name on a 760 wide board with a full spectator row', () => {
  assert.deepEqual(spectatorStrip(MAX_SPECTATORS, DESKTOP_INNER_PX), { show: true, names: true });
});

test('spectatorStrip drops the names on a phone when they would take more than three rows', () => {
  assert.deepEqual(spectatorStrip(MAX_SPECTATORS, PHONE_INNER_PX), { show: true, names: false });
  assert.equal(spectatorStrip(6, PHONE_INNER_PX).names, true);
  assert.equal(spectatorStrip(7, PHONE_INNER_PX).names, false);
  assert.deepEqual(spectatorStrip(3, PHONE_INNER_PX), { show: true, names: true });
});

test('watchTint colours an icon by the side it watches and stays neutral while it picks or watches free-for-all', () => {
  assert.equal(watchTint(0, SIDES), SIDES[0].color);
  assert.equal(watchTint(1, SIDES), SIDES[1].color);
  assert.equal(watchTint(1, teamPair([0, 2])), '#7fd8ff');
  assert.equal(watchTint(-1, SIDES), 'var(--muted)');
});
