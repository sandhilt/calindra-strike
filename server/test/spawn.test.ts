import assert from 'node:assert/strict';
import { it } from 'node:test';
import { CollisionWorld, MapBuilder, SPAWN_MIN_ENEMY_DISTANCE_UNITS, WEAPON, type GameMode } from '@calindra-strike/shared';
import { Game } from '../src/game.ts';

function setup(modes: GameMode) {
  const rolls: number[] = [];
  const game = new Game({
    maxPlayers: 4,
    matchMs: 120_000,
    podiumMs: 5_000,
    warmupMinPlayers: 4,
    maps: ['escritorio'],
    modes,
    random: () => rolls.shift() ?? 0.5,
  });
  return { game, rolls };
}

function join(game: Game, name: string) {
  const player = game.join(name, 0, WEAPON.RIFLE, () => {});
  if (typeof player === 'string') assert.fail(player);
  return player;
}

it('does not respawn next to an enemy behind a wall when an exposed landing is farther away', () => {
  const { game, rolls } = setup('ffa');
  const enemy = join(game, 'Enemy');
  const player = join(game, 'Player');

  const map = new MapBuilder();
  map.add(-1000, -32, -1000, 1000, 0, 1000, 'ground');
  map.add(150, 0, -80, 180, 160, 80, 'concrete');
  game.map = { ...game.map, boxes: map.boxes, dropArea: { minX: 0, maxX: 1000, minZ: 0, maxZ: 1000 } };
  game.world = new CollisionWorld(game.map);
  Object.assign(enemy.state, { x: 0, y: 0, z: 0, dropping: false });
  player.alive = false;
  player.respawnAt = game.tick + 1;
  for (let i = 0; i < 6; i++) rolls.push(0.6, 0.45, 0.3, 0);

  game.update();

  assert.ok(player.alive);
  assert.notEqual(player.state.x, 300, 'the hidden spot 300 units out, behind the wall, is closer than the floor');
  const landedFromEnemy = Math.hypot(player.state.x - enemy.state.x, player.state.z - enemy.state.z);
  assert.ok(landedFromEnemy >= SPAWN_MIN_ENEMY_DISTANCE_UNITS, `landed ${landedFromEnemy} units from the enemy`);
  assert.equal(player.state.y, game.map.dropHeight);
});

it('keeps TDM spawns in each team’s half', () => {
  const { game } = setup('tdm');
  const first = join(game, 'First');
  const second = join(game, 'Second');
  const players = [first, second].sort((a, b) => a.team - b.team);
  assert.deepEqual(players.map((player) => player.team), [0, 1]);
  assert.ok(players[0].state.z <= -150);
  assert.ok(players[1].state.z >= 150);
});
