import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CollisionWorld, LIFT_DROP_MARGIN_UNITS, PLAYER_RADIUS, STAND_HEIGHT, WEAPON, getMaps, liftCab, overLift,
  type CarrapetaState, type GameMode, type Lift, type LootBag, type MapDef,
} from '@calindra-strike/shared';
import { Game, type GameOptions, type ServerPlayer } from '../src/game.ts';
import { NavGrid } from '../src/nav.ts';

/** The maps with a glass lift shaft. Every other map has nothing to move a drop out of. */
const LIFT_MAPS = ['shopping', 'shopping-natal'] as const;

interface Fixture { map: MapDef; world: CollisionWorld; nav: NavGrid; walkable: ReadonlySet<string> }

const key = (at: { x: number; y: number; z: number }): string => `${at.x},${at.y},${at.z}`;

const fixtures = new Map<string, Fixture>();
function fixtureOf(id: string): Fixture {
  const cached = fixtures.get(id);
  if (cached) return cached;
  const map = getMaps().find((m) => m.id === id);
  assert.ok(map, id);
  const world = new CollisionWorld(map);
  const nav = new NavGrid(world, map);
  const start = nav.nearest(map.flagBases[0].x, 0, map.flagBases[0].z);
  assert.ok(start);
  const built = { map, world, nav, walkable: new Set(nav.reachableFrom(start).map(key)) };
  fixtures.set(id, built);
  return built;
}

/** A dropped objective has to lie clear of every shaft, on ground a walker from the floor reaches, where a player fits. */
function assertTakeable(at: { x: number; y: number; z: number }, fx: Fixture, label: string): void {
  const where = `${label}: ${key(at)}`;
  assert.equal(overLift(fx.map.lifts, at.x, at.z), false, `${where} is clear of every shaft`);
  assert.ok(fx.walkable.has(key(at)), `${where} is a spot a walker reaches`);
  assert.ok(!fx.world.hullOverlaps(at.x, at.y, at.z, STAND_HEIGHT), `${where} fits a player`);
}

function newGame(id: string, mode: GameMode, options: Partial<GameOptions> = {}): Game {
  return new Game({
    maxPlayers: 8, matchMs: 180_000, podiumMs: 5000, warmupMinPlayers: 2, requireReady: false,
    maps: [id], modes: mode, ...options,
  });
}

const join = (game: Game, name: string): ServerPlayer => game.join(name, 0, WEAPON.RIFLE, () => {}) as ServerPlayer;

/** Reads the objective back through a boundary, so the `held` the test put there does not narrow what the drop left. */
const carrapetaOf = (game: Game): CarrapetaState => game['carrapeta'];

/** Puts the player at a point, settled so nothing moves them before the drop. */
function stand(p: ServerPlayer, at: { x: number; y: number; z: number }): void {
  Object.assign(p.state, { ...at, vx: 0, vy: 0, vz: 0, dropping: false, onGround: true, protect: 0, deploy: 0, lift: -1 });
  p.alive = true;
}

const centre = (lift: Lift) => ({ x: (lift.minX + lift.maxX) / 2, z: (lift.minZ + lift.maxZ) / 2 });

/** The stop a cab at `y` belongs to: the one at or below it, the floor its riders walk out onto. */
const stopBelow = (lift: Lift, y: number): number => lift.stops.filter((stop) => stop <= y).at(-1) ?? lift.stops[0];

interface ShaftSpot { label: string; x: number; y: number; z: number; floor: number }

/**
 * Every place in a shaft a player can be when they die: standing at each stop, and riding the cab, sampled on the first
 * moving tick of each leg and on the last one before it arrives. The approach to a stop is where a drop looks like it
 * belongs to the floor above, because the cab is already within the nav grid's reach of it.
 */
function shaftSpots(map: MapDef): ShaftSpot[] {
  return map.lifts.flatMap((lift, i): ShaftSpot[] => {
    const { x, z } = centre(lift);
    const spots = lift.stops.map((stop) => ({ label: `shaft ${i} at stop ${stop}`, x, y: stop, z, floor: stop }));
    const cycle = [...Array(CAB_SWEEP_TICKS).keys()].map((tick) => liftCab(lift, tick));
    for (const leg of lift.stops.slice(0, -1)) {
      const climbing = cycle.filter((cab) => cab.moving === 1 && cab.y > leg && cab.y < lift.stops[lift.stops.indexOf(leg) + 1]);
      assert.ok(climbing.length > 1, `the cab climbs away from ${leg}`);
      for (const cab of [climbing[0], climbing[climbing.length - 1]]) {
        spots.push({ label: `shaft ${i} in the cab at ${cab.y.toFixed(2)}, above stop ${leg}`, x, y: cab.y, z, floor: stopBelow(lift, cab.y) });
      }
    }
    return spots;
  });
}

/** Comfortably more than one full cab cycle on these maps (668 ticks: four legs of 90 waiting and 77 travelling). */
const CAB_SWEEP_TICKS = 2000;

describe('a drop in a glass lift shaft', () => {
  for (const id of LIFT_MAPS) {
    it(`leaves the ${id} Carrapeta where anybody can take it, at every stop and in the moving cab`, () => {
      const fx = fixtureOf(id);
      const game = newGame(id, 'carrapeta');
      const holder = join(game, 'holder');
      join(game, 'other');
      game.startMatch();
      for (const spot of shaftSpots(fx.map)) {
        stand(holder, spot);
        game['carrapeta'] = { kind: 'held', holder: holder.id, sinceTick: game.tick };
        game['dropPlayerCarrapeta'](holder);
        const dropped = carrapetaOf(game);
        assert.ok(dropped.kind === 'dropped', spot.label);
        assertTakeable(dropped, fx, spot.label);
        assert.equal(dropped.y, spot.floor, `${spot.label}: stays on the floor the holder was on`);
      }
    });

    it(`leaves a ${id} loot bag where anybody can take it, at every stop and in the moving cab`, () => {
      const fx = fixtureOf(id);
      const game = newGame(id, 'lms');
      const victim = join(game, 'victim');
      for (const name of ['a', 'b', 'c']) join(game, name);
      game.update();
      assert.equal(game['elimination'].kind, 'playing', 'the round is playing');
      for (const spot of shaftSpots(fx.map)) {
        game['lootBags'] = [];
        stand(victim, spot);
        game['dropLootBag'](victim);
        const bags = game['lootBags'] as LootBag[];
        assert.equal(bags.length, 1, spot.label);
        assertTakeable(bags[0], fx, spot.label);
        assert.equal(bags[0].y, spot.floor, `${spot.label}: stays on the floor the victim was on`);
      }
    });

    it(`never sends a ${id} Carrapeta into a shaft from a death just outside the margin`, () => {
      const fx = fixtureOf(id);
      const game = newGame(id, 'carrapeta');
      const holder = join(game, 'holder');
      join(game, 'other');
      game.startMatch();
      for (const lift of fx.map.lifts) {
        // On the deck beside a doorway: outside the margin, so the shaft rule does not fire, and the nearest
        // walkable node is a shaft node, so the reachability rule used to move the drop into the shaft.
        const at = { x: lift.minX - 104, y: lift.stops[1], z: lift.minZ < 0 ? lift.maxZ : lift.minZ };
        assert.equal(overLift(fx.map.lifts, at.x, at.z), false, 'the death is outside the margin');
        stand(holder, at);
        game['carrapeta'] = { kind: 'held', holder: holder.id, sinceTick: game.tick };
        game['dropPlayerCarrapeta'](holder);
        const dropped = carrapetaOf(game);
        assert.ok(dropped.kind === 'dropped');
        // It may stay where it fell, which is not a nav node, so only the shaft rule is asserted here.
        assert.equal(overLift(fx.map.lifts, dropped.x, dropped.z), false, `death at ${key(at)} -> ${key(dropped)}`);
        assert.ok(!fx.world.hullOverlaps(dropped.x, dropped.y, dropped.z, STAND_HEIGHT), `a player fits at ${key(dropped)}`);
      }
    });
  }

  it('leaves a drop that is already clear of every shaft exactly where it fell', () => {
    const fx = fixtureOf('shopping');
    const game = newGame('shopping', 'carrapeta');
    const holder = join(game, 'holder');
    join(game, 'other');
    game.startMatch();
    const lift = fx.map.lifts[0];
    const { x } = centre(lift);
    const z = lift.minZ - LIFT_DROP_MARGIN_UNITS - PLAYER_RADIUS;
    const at = { x, y: Math.max(0, fx.world.groundBelow(x, 200, z, PLAYER_RADIUS)), z };
    stand(holder, at);
    game['carrapeta'] = { kind: 'held', holder: holder.id, sinceTick: game.tick };
    game['dropPlayerCarrapeta'](holder);
    const dropped = carrapetaOf(game);
    assert.ok(dropped.kind === 'dropped');
    assert.deepEqual({ x: dropped.x, y: dropped.y, z: dropped.z }, at, 'untouched outside the margin');
  });
});
