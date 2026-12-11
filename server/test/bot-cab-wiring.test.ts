import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, MapBuilder, WEAPON, getMap, liftCab } from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';
import { seededRandom } from './helpers.ts';

const SHOPPING = 2;
const TICKS = 360;

type Line = { ev: string; bot: boolean; target: { id: number; protect: number; inCab: boolean } | null };

/**
 * A real Game with one human and one real bot on a flat floor (so no glass or door solid hides the shaft), run through
 * `Game.update`, which builds the bot's `BotEnv`. The human is put back in the shaft every tick: the cab's height when
 * `riding`, the empty shaft floor otherwise. Returns what the bot's combat log says about its shots.
 */
function botShotsAtHuman(riding: boolean): { human: ServerPlayer; shots: Line[] } {
  const lines: string[] = [];
  const game = new Game({
    maxPlayers: 4, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 1, modes: 'ffa', maps: ['shopping'], botFill: 2,
    random: seededRandom(11), weaponJam: false, combatLog: (l) => lines.push(l),
  });
  const human = game.join('Rider', 0, WEAPON.RIFLE, () => {}) as ServerPlayer;
  const b = new MapBuilder();
  b.add(-4000, -32, -4000, 4000, 0, 4000, 'ground');
  game.world = new CollisionWorld({ ...getMap(SHOPPING), boxes: b.boxes });
  game.update();
  const bot = [...game.players.values()].find((p) => p.brain);
  assert.ok(bot, 'a bot fills the second seat');
  const shaft = game.map.lifts[0];
  const z = (shaft.minZ + shaft.maxZ) / 2;
  const stand = (p: ServerPlayer, y: number, zz: number) =>
    Object.assign(p.state, { x: 0, y, z: zz, vx: 0, vy: 0, vz: 0, dropping: false, onGround: true, protect: 0, deploy: 0 });
  if (!riding) while (liftCab(shaft, game.tick).y < 100) game.update();
  for (let i = 0; i < TICKS; i++) {
    stand(bot, 0.05, z + 400);
    stand(human, riding ? liftCab(shaft, game.tick).y + 0.05 : 0.05, z);
    human.state.health = 100;
    human.alive = true;
    game.update();
  }
  const shots = lines.map((l) => JSON.parse(l.slice('combat '.length)) as Line).filter((e) => e.ev === 'shot' && e.bot);
  return { human, shots };
}

describe('Game feeds the cab to its bots', () => {
  it('control: a bot fires at a player standing in the empty shaft (cab away)', () => {
    const { human, shots } = botShotsAtHuman(false);
    const at = shots.filter((e) => e.target?.id === human.id);
    assert.ok(at.length > 0, `bot shots: ${shots.length}, at the human: 0`);
    assert.ok(at.every((e) => !e.target?.inCab));
  });

  it('a bot never fires at a player riding the lift cab', () => {
    const { human, shots } = botShotsAtHuman(true);
    assert.deepEqual(shots.filter((e) => e.target?.id === human.id), []);
    assert.ok(shots.every((e) => !e.target?.inCab));
  });
});
