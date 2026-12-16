import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CollisionWorld, LIFT_DROP_MARGIN_UNITS, PLAYER_RADIUS, STAND_HEIGHT, WEAPON, getMaps, liftCab, overLift,
  type CarrapetaState, type GameMode, type Lift, type LootBag, type MapDef,
} from '@calindra-strike/shared';
import { Game, type GameOptions, type ServerPlayer } from '../src/game.ts';
import { NavGrid } from '../src/nav.ts';

const MAP_ID = 'shopping';

function shoppingMap(): MapDef {
  const map = getMaps().find((m) => m.id === MAP_ID);
  assert.ok(map, MAP_ID);
  return map;
}

const MAP = shoppingMap();
const WORLD = new CollisionWorld(MAP);
const NAV = new NavGrid(WORLD, MAP);

/** Every node a player can walk to from the floor, the set a dropped objective has to lie in. */
function walkableFromFloor(): Set<string> {
  const base = MAP.flagBases[0];
  const start = NAV.nearest(base.x, 0, base.z);
  assert.ok(start);
  return new Set(NAV.reachableFrom(start).map((n) => `${n.x},${n.y},${n.z}`));
}
const WALKABLE = walkableFromFloor();

function assertGoodSpot(at: { x: number; y: number; z: number }, spot: ShaftSpot): void {
  const where = `${spot.label}: ${at.x},${at.y},${at.z}`;
  assert.equal(overLift(MAP.lifts, at.x, at.z), false, `${where} is clear of every shaft`);
  assert.ok(WALKABLE.has(`${at.x},${at.y},${at.z}`), `${where} is a spot a walker reaches`);
  assert.ok(!WORLD.hullOverlaps(at.x, at.y, at.z, STAND_HEIGHT), `${where} fits a player`);
  assert.equal(at.y, spot.floor, `${where} stays on the floor the player was on`);
}

function newGame(mode: GameMode, options: Partial<GameOptions> = {}): Game {
  return new Game({
    maxPlayers: 8, matchMs: 180_000, podiumMs: 5000, warmupMinPlayers: 2, requireReady: false,
    maps: [MAP_ID], modes: mode, ...options,
  });
}

const join = (game: Game, name: string): ServerPlayer => game.join(name, 0, WEAPON.RIFLE, () => {}) as ServerPlayer;

/** Reads the objective back through a boundary, so the `held` the test put there does not narrow what the drop left. */
const carrapetaOf = (game: Game): CarrapetaState => game['carrapeta'];

/** Puts the player at a point in the shaft, feet at `y`, settled so nothing moves them before the drop. */
function stand(p: ServerPlayer, x: number, y: number, z: number): void {
  Object.assign(p.state, { x, y, z, vx: 0, vy: 0, vz: 0, dropping: false, onGround: true, protect: 0, deploy: 0, lift: -1 });
  p.alive = true;
}

const centre = (lift: Lift) => ({ x: (lift.minX + lift.maxX) / 2, z: (lift.minZ + lift.maxZ) / 2 });

/** The height of the cab of `lift` on a tick where it travels strictly between `below` and the stop above it. */
function movingCabY(lift: Lift, below: number): number {
  for (let tick = 0; tick < 4000; tick++) {
    const cab = liftCab(lift, tick);
    if (cab.moving !== 0 && cab.y > below && !lift.stops.includes(cab.y) && cab.y < lift.stops[lift.stops.indexOf(below) + 1]) return cab.y;
  }
  throw new Error(`the cab never travelled above ${below}`);
}

interface ShaftSpot { label: string; x: number; y: number; z: number; floor: number }

/** Every place in a shaft a player can be when they die: standing at each stop, and riding the cab between them. */
function shaftSpots(): ShaftSpot[] {
  return MAP.lifts.flatMap((lift, i): ShaftSpot[] => {
    const { x, z } = centre(lift);
    const stops = lift.stops.map((stop) => ({ label: `shaft ${i} at stop ${stop}`, x, y: stop, z, floor: stop }));
    const riding = lift.stops.slice(0, -1).map((below) => {
      const y = movingCabY(lift, below);
      return { label: `shaft ${i} in the cab at ${y.toFixed(1)}, above stop ${below}`, x, y, z, floor: below };
    });
    return [...stops, ...riding];
  });
}

describe('a drop in a glass lift shaft', () => {
  it('leaves the Carrapeta where anybody can take it, at every stop and in the moving cab', () => {
    for (const spot of shaftSpots()) {
      const game = newGame('carrapeta');
      const holder = join(game, 'holder');
      join(game, 'other');
      game.startMatch();
      stand(holder, spot.x, spot.y, spot.z);
      game['carrapeta'] = { kind: 'held', holder: holder.id, sinceTick: game.tick };
      game['dropPlayerCarrapeta'](holder);
      const dropped = carrapetaOf(game);
      assert.ok(dropped.kind === 'dropped', spot.label);
      assertGoodSpot(dropped, spot);
    }
  });

  it('leaves a loot bag where anybody can take it, at every stop and in the moving cab', () => {
    for (const spot of shaftSpots()) {
      const game = newGame('lms');
      const victim = join(game, 'victim');
      for (const name of ['a', 'b', 'c']) join(game, name);
      game.update();
      assert.equal(game['elimination'].kind, 'playing', 'the round is playing');
      stand(victim, spot.x, spot.y, spot.z);
      game['dropLootBag'](victim);
      const bags = game['lootBags'] as LootBag[];
      assert.equal(bags.length, 1, spot.label);
      assertGoodSpot(bags[0], spot);
    }
  });

  it('leaves a drop that is already clear of every shaft exactly where it fell', () => {
    const game = newGame('carrapeta');
    const holder = join(game, 'holder');
    join(game, 'other');
    game.startMatch();
    const lift = MAP.lifts[0];
    const { x } = centre(lift);
    const z = lift.minZ - LIFT_DROP_MARGIN_UNITS - PLAYER_RADIUS;
    const y = Math.max(0, WORLD.groundBelow(x, 200, z, PLAYER_RADIUS));
    stand(holder, x, y, z);
    game['carrapeta'] = { kind: 'held', holder: holder.id, sinceTick: game.tick };
    game['dropPlayerCarrapeta'](holder);
    const dropped = carrapetaOf(game);
    assert.ok(dropped.kind === 'dropped');
    assert.deepEqual({ x: dropped.x, y: dropped.y, z: dropped.z }, { x, y, z }, 'untouched outside the margin');
  });
});
