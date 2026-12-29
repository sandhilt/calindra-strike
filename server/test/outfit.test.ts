import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NO_OUTFIT, OUTFITS, WEAPON, isOutfitId, type RosterEntry, type ServerMsg } from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';

type Welcome = Extract<ServerMsg, { t: 'welcome' }>;

function setup(botFill = 0, random: () => number = () => 0.2) {
  const game = new Game({ maxPlayers: 16, warmupMinPlayers: 2, matchMs: 120_000, podiumMs: 5_000, modes: 'ffa', botFill, random });
  const inbox = new Map<number, ServerMsg[]>();
  const join = (name: string, outfit?: number, token = '') => {
    const box: ServerMsg[] = [];
    const p = game.join(name, 0, WEAPON.RIFLE, (d) => box.push(JSON.parse(d)), token, outfit) as ServerPlayer;
    inbox.set(p.id, box);
    return p;
  };
  return { game, join, inbox };
}

/** The roster a client last received, from its welcome or a later roster message. */
function rosterOf(box: ServerMsg[]): RosterEntry[] {
  const last = box.findLast((m) => m.t === 'roster' || m.t === 'welcome');
  if (last?.t === 'roster' || last?.t === 'welcome') return last.roster;
  throw new Error('no roster received');
}

describe('player outfits in the roster', () => {
  it('sends each player outfit as the last roster item, and no outfit when the join has none', () => {
    const { join, inbox } = setup();
    const ana = join('Ana', 2);
    const bia = join('Bia');
    const roster = rosterOf(inbox.get(bia.id)!);
    assert.deepEqual(roster.find(([id]) => id === ana.id), [ana.id, 'Ana', 0, -1, 0, 2]);
    assert.deepEqual(roster.find(([id]) => id === bia.id), [bia.id, 'Bia', 0, -1, 0, NO_OUTFIT]);
  });

  it('gives bots a real outfit, never the plain soldier', () => {
    let seed = 7;
    const { join, inbox } = setup(8, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const ana = join('Ana', 4);
    const bots = rosterOf(inbox.get(ana.id)!).filter(([, , , , bot]) => bot === 1);
    assert.ok(bots.length > 0, 'the server filled the game with bots');
    for (const entry of bots) {
      assert.ok(isOutfitId(entry[5]), `a valid outfit id, got ${entry[5]}`);
      assert.notEqual(entry[5], NO_OUTFIT);
    }
    assert.ok(new Set(bots.map((entry) => entry[5])).size > 1, 'the bots do not all wear one outfit');
  });

  it('draws the bot outfit from its random roll', () => {
    const botOutfitAt = (roll: number) => {
      const { join, inbox } = setup(2, () => roll);
      const ana = join('Ana', 4);
      return rosterOf(inbox.get(ana.id)!).find(([, , , , bot]) => bot === 1)?.[5];
    };
    assert.equal(botOutfitAt(0), 1, 'the first real outfit, not the plain soldier');
    assert.equal(botOutfitAt(0.999), OUTFITS.length - 1, 'the last outfit of the table');
    for (const id of [15, 16, 17, 18]) {
      assert.equal(botOutfitAt((id - 0.5) / (OUTFITS.length - 1)), id);
    }
  });

  it('takes the outfit of the new hello when a player reconnects with its token', () => {
    const { game, join, inbox } = setup();
    const ana = join('Gabi', 2);
    join('Bia');
    const token = inbox.get(ana.id)!.find((m): m is Welcome => m.t === 'welcome')!.token;
    game.leave(ana.id);
    const again = join('Gabi', 5, token);
    assert.equal(again.name, 'Gabi');
    assert.equal(again.outfit, 5);
    const bia = [...game.players.values()].find((p) => p.name === 'Bia') as ServerPlayer;
    assert.deepEqual(rosterOf(inbox.get(bia.id)!).find(([id]) => id === again.id)?.[5], 5);
  });

  it('drops the old outfit when the reconnect hello has none', () => {
    const { game, join, inbox } = setup();
    const ana = join('Gabi', 2);
    join('Bia');
    const token = inbox.get(ana.id)!.find((m): m is Welcome => m.t === 'welcome')!.token;
    game.leave(ana.id);
    assert.equal(join('Gabi', undefined, token).outfit, NO_OUTFIT);
  });

  it('keeps the outfit in the podium rows, so a winner who left still shows it', () => {
    const { game, join, inbox } = setup();
    const ana = join('Ana', 2);
    join('Bia');
    (game as any).phaseEnds = game.now();
    game.update(); // -> podium
    assert.equal(game.phase, 'podium');
    const match = inbox.get(ana.id)!.filter((m) => m.t === 'match').pop();
    if (match?.t !== 'match') throw new Error('no podium match message');
    assert.partialDeepStrictEqual(match.match.results?.find((r) => r.id === ana.id), { id: ana.id, outfit: 2 });
  });
});
