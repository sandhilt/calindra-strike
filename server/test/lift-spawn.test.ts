import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON, getMaps, overLift, type MapDef } from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';

/** Without the rule about 1 in 250 drops landed on a shaft, so this many leaves the chance of a miss near nil (a tuning value). */
const SPAWNS = 4000;
const RIVALS = ['B', 'C', 'D', 'E', 'F', 'G'];

function setup(mapId: string) {
  const game = new Game({ maxPlayers: 12, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'ffa', maps: [mapId], requireReady: false });
  const join = (name: string): ServerPlayer => {
    const p = game.join(name, 0, WEAPON.RIFLE, () => {});
    assert.ok(typeof p !== 'string');
    return p;
  };
  return { game, join };
}

describe('drop points keep out of the lift shafts', () => {
  for (const map of getMaps().filter((m) => m.lifts.length > 0 && !m.onFootOnly)) {
    it(`${map.id} never drops a player over a shaft, with rivals on foot to score against`, () => {
      const { game, join } = setup(map.id);
      const a = join('A');
      const rivals = RIVALS.map(join);
      for (let i = 0; i < SPAWNS; i++) {
        // the score prefers a spot no rival has a line to, and a glass shaft hides its inside from every line
        for (const rival of rivals) {
          game['spawn'](rival);
          Object.assign(rival.state, { dropping: false, onGround: true, y: 0 });
        }
        game['spawn'](a);
        assert.equal(overLift(map.lifts, a.state.x, a.state.z), false, `drop ${i} at ${a.state.x}, ${a.state.z}`);
      }
    });
  }

  it('has maps with lifts to hold to this', () => {
    assert.ok(getMaps().some((m: MapDef) => m.lifts.length > 0));
  });
});
