import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MINE_BLAST_UNITS, MINE_FUSE_PLAYER_TICKS, MINE_FUSE_SHOT_TICKS, MINE_PLAYER_HP, MINE_REARM_TICKS, MINE_ZOMBIE_HP, RESTING_MINE,
  minesNear, shootMine, stepMinefield, type MineBody, type MineInput, type MineSpot, type MineState,
} from '../src/base/hazards/minefield.ts';
import type { Vec3 } from '../src/math.ts';

/** Two mines in the sand 100 apart (so they chain), and one out past the wall, where zombies set it off. */
const MINES: MineSpot[] = [{ x: 500, y: 0, z: 0 }, { x: 600, y: 0, z: 0 }, { x: 2600, y: 0, z: 0 }];
const WALLS = { halfX: 2459, halfZ: 1922 };
const NO_WALL = (): boolean => true;
const RESTING: MineState[] = MINES.map(() => RESTING_MINE);
const person = (x: number, z: number): MineBody => ({ x, y: 0, z, zombie: false, onFoot: true, awake: false });
const zombie = (x: number, z: number, awake = true): MineBody => ({ x, y: 0, z, zombie: true, onFoot: false, awake });
const step = (states: readonly MineState[], bodies: readonly MineBody[]) =>
  stepMinefield(MINES, states, { bodies, walls: WALLS, clear: NO_WALL, random: () => 0 });

test('a person on foot on a mine sets its fuse, which blasts and hurts the person at the centre', () => {
  const fused = step(RESTING, [person(500, 0)]);
  assert.deepEqual(fused.events.filter((e) => e.kind === 'fused' && e.mine === 0), [{ kind: 'fused', mine: 0, fuseTicks: MINE_FUSE_PLAYER_TICKS }]);
  let states = fused.states;
  let blast: { mine: number; hits: number } | null = null;
  for (let tick = 0; tick < MINE_FUSE_PLAYER_TICKS + 1 && blast === null; tick++) {
    const next = step(states, [person(500, 0)]);
    states = next.states;
    const exploded = next.events.find((e) => e.kind === 'blast');
    if (exploded) blast = { mine: exploded.mine, hits: next.hits.length };
  }
  assert.deepEqual(blast, { mine: 0, hits: 1 });
});

test('a blast hurts people on foot in its reach, and sets off the mines within 120 units', () => {
  const fused = step(RESTING, [person(500, 0)]);
  let states = fused.states;
  let chained: number | null = null;
  let hp = 0;
  for (let tick = 0; tick < 30; tick++) {
    const next = step(states, [person(500, 0)]);
    states = next.states;
    const fuse = next.events.find((e) => e.kind === 'fused' && e.mine === 1);
    if (fuse && fuse.kind === 'fused') chained = fuse.fuseTicks;
    hp += next.hits.reduce((sum, hit) => sum + hit.hp, 0);
    if (next.events.some((e) => e.kind === 'blast')) break;
  }
  assert.ok(chained !== null && chained >= 11 && chained <= 20, `chain fuse ${chained}`);
  assert.equal(hp, MINE_PLAYER_HP);
});

test('a zombie sets a mine off only beyond the walls, and only while awake', () => {
  assert.equal(step(RESTING, [zombie(2600, 0)]).events.length, 1, 'outside the wall it fuses');
  assert.equal(step(RESTING, [zombie(500, 0)]).events.length, 0, 'inside the sand it does not');
  assert.equal(step(RESTING, [zombie(2600, 0, false)]).events.length, 0, 'asleep it does not');
});

test('a shot at an armed mine fuses it for a flash, and a shot at a spent one does nothing', () => {
  const shot = shootMine(RESTING, 0);
  assert.deepEqual(shot[0], { phase: 'fuse', left: MINE_FUSE_SHOT_TICKS });
  assert.equal(step(shot, []).events[0]?.kind, 'blast');
  assert.equal(shootMine(shot, 0), shot);
});

test('a spent mine is hidden for 60 s, then armed again, and a zombie in the blast takes its damage only while awake', () => {
  const spent: MineState[] = RESTING.map((state, i) => (i === 0 ? { phase: 'hidden', left: MINE_REARM_TICKS } : state));
  let states: readonly MineState[] = spent;
  let ticks = 0;
  let rearmed = false;
  while (!rearmed) {
    const next = step(states, []);
    states = next.states;
    ticks++;
    rearmed = next.events.some((e) => e.kind === 'rearmed' && e.mine === 0);
  }
  assert.equal(ticks, MINE_REARM_TICKS);

  const blast = step(shootMine(RESTING, 0), [zombie(550, 0), zombie(550, 0, false)]);
  assert.deepEqual(blast.hits, [{ body: 0, hp: MINE_ZOMBIE_HP * (1 - 50 / 190) }]);
});

test('a zombie sets off the mines on every side of the base, and none within the walls', () => {
  const mines: MineSpot[] = [{ x: 0, y: 0, z: 2200 }, { x: 0, y: 0, z: -2200 }, { x: -2600, y: 0, z: 0 }, { x: 0, y: 0, z: 1500 }];
  const { events } = stepMinefield(mines, mines.map(() => RESTING_MINE), { bodies: mines.map((at) => zombie(at.x, at.z)), walls: WALLS, clear: NO_WALL, random: () => 0 });
  assert.deepEqual(events.filter((e) => e.kind === 'fused').map((e) => e.mine), [0, 1, 2]);
});

test('the mines near somebody are the ones that can still go off, nearest first', () => {
  const mines = [{ x: 100, y: 0, z: 0 }, { x: 60, y: 0, z: 0 }, { x: 0, y: 0, z: 40 }, { x: 500, y: 0, z: 0 }];
  const states: MineState[] = [RESTING_MINE, RESTING_MINE, { phase: 'hidden', left: 9 }, RESTING_MINE];
  assert.deepEqual(minesNear(mines, states, { x: 0, y: 0, z: 0 }).map((m) => m.distance), [60, 100]);
  assert.deepEqual(minesNear(mines, states, { x: 0, y: -200, z: 0 }), [], 'not from the tunnels under them');
});

/** A wall across the sand at z = 100, `height` high: a sight line through it is blocked below that height. */
const wallOf = (height: number): MineInput['clear'] => (from: Vec3, to: Vec3): boolean => {
  if ((from.z - 100) * (to.z - 100) >= 0) return true;
  const t = (100 - from.z) / (to.z - from.z);
  return from.y + t * (to.y - from.y) >= height;
};

/** The hits of one blast from a mine at the origin, on one body. */
const blastFrom = (body: MineBody, clear: MineInput['clear']) =>
  stepMinefield([{ x: 0, y: 0, z: 0 }], shootMine([RESTING_MINE], 0), { bodies: [body], walls: WALLS, clear, random: () => 0 }).hits;

const BEHIND_WALL_UNITS = 150;
/** The height of the sandbags of the base, and of a wall a person cannot see over. */
const SANDBAG_UNITS = 44;
const WALL_UNITS = 72;
const shareAt = (distance: number): number => 1 - distance / MINE_BLAST_UNITS;

test('a wall above both sight lines keeps the blast off a person and a zombie behind it', () => {
  assert.deepEqual(blastFrom(person(0, BEHIND_WALL_UNITS), wallOf(WALL_UNITS)), []);
  assert.deepEqual(blastFrom(zombie(0, BEHIND_WALL_UNITS), wallOf(WALL_UNITS)), []);
});

test('low cover does not save anybody: the sight line over it still reaches', () => {
  assert.deepEqual(blastFrom(person(0, BEHIND_WALL_UNITS), wallOf(SANDBAG_UNITS)), [{ body: 0, hp: MINE_PLAYER_HP * shareAt(BEHIND_WALL_UNITS) }]);
  assert.deepEqual(blastFrom(zombie(0, BEHIND_WALL_UNITS), wallOf(SANDBAG_UNITS)), [{ body: 0, hp: MINE_ZOMBIE_HP * shareAt(BEHIND_WALL_UNITS) }]);
});

test('a blast does not trace a body it cannot reach by distance, height or a fall', () => {
  let asked = 0;
  const clear = (): boolean => {
    asked++;
    return true;
  };
  blastFrom(person(0, MINE_BLAST_UNITS), clear);
  blastFrom({ ...person(0, 10), y: 200 }, clear);
  blastFrom({ ...person(0, 10), onFoot: false }, clear);
  assert.equal(asked, 0);
});
