import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getMaps, type MapDef } from '@calindra-strike/shared';
import { Game, hasNavGrid } from '../src/game.ts';
import { shelterSearchCount } from '../src/shelter-field.ts';

const mapNamed = (id: string): MapDef => getMaps().find((m) => m.id === id) as MapDef;

const HUMANS_ONLY = { maxPlayers: 8, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 2, requireReady: false, botFill: 0, random: () => 0.5 };

describe('nav grids on a server with no bots', () => {
  it('a tick with no bot builds no nav grid, so the first tick of a match is not a hitch', () => {
    const game = new Game({ ...HUMANS_ONLY, modes: 'tdm', maps: ['shopping-natal'] });
    game.update();
    assert.equal(hasNavGrid(mapNamed('shopping-natal')), false);
  });

  it('warmNavGrids builds the grid of each map in the rotation before the first tick', () => {
    const game = new Game({ ...HUMANS_ONLY, modes: 'tdm', maps: ['shopping'] });
    assert.equal(hasNavGrid(mapNamed('shopping')), false);
    game.warmNavGrids();
    assert.equal(hasNavGrid(mapNamed('shopping')), true);
  });

  it('warmNavGrids also builds the volcano shelter field of forja-vulcao at boot', () => {
    const game = new Game({ ...HUMANS_ONLY, modes: 'tdm', maps: ['forja-vulcao'] });
    const before = shelterSearchCount();
    game.warmNavGrids();
    assert.ok(shelterSearchCount() > before, 'the shelter field searches ran at boot');
  });
});
