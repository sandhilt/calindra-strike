import { mulberry32, type Vec3 } from '../../math.ts';
import type { Box, MapDef } from '../types.ts';
import { DOORWAYS } from './doors.ts';
import { scale, tintFor } from './geometry.ts';
import { BASE_HAZARDS } from './hazards.ts';
import { FLOOR_Y, HALL, SUMPS, TUNNEL_ROOF, TUNNELS, WALL_TOP } from './mine.ts';
import { footprint, inside, SHAFT, SUMP_PIT, type Footprint } from './underground.ts';

/*
 * Look-only dressing of the mine tunnels and of the bottom hall (the cave), in game units. Nothing here is solid, so no
 * collision, nav or bounds change; the layout stays in mine.ts and underground.ts. Positions follow the preview
 * (`base3d.html` 8399-8415, 8419, 8683-8690), with what the game needs changed: the timber never reaches the roof, the
 * carts stand against the walls, and the cave's lava is cracks, not a pool.
 */

/** A box centred at (x, y, z). `rx` or `rz` tilts it, about the tunnel's cross axis. */
export interface Brick {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly rx?: number;
  readonly rz?: number;
}

export interface Rock {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
}

/** A stalagmite stands on the floor by its base; a stalactite hangs from the ceiling by its base. */
export interface Spike {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly height: number;
  readonly hangs: boolean;
}

/** An ore cart against a tunnel wall, its length along the tunnel. */
export interface Cart {
  readonly x: number;
  readonly z: number;
  readonly alongX: boolean;
  readonly loaded: boolean;
}

export interface Crack {
  readonly points: readonly (readonly [x: number, z: number])[];
  readonly width: number;
}

export interface MineDressing {
  readonly timber: readonly Brick[];
  readonly rails: readonly Brick[];
  readonly carts: readonly Cart[];
  readonly rocks: readonly Rock[];
  readonly spikes: readonly Spike[];
  readonly cracks: readonly Crack[];
  /** Each guide rope, its nodes in order; a lamp sits on every node. */
  readonly ropes: readonly (readonly Vec3[])[];
}

type Rect = Footprint;

interface Run {
  readonly rect: Rect;
  readonly alongX: boolean;
  readonly start: number;
  readonly end: number;
  /** The tunnel's middle line, across its length. */
  readonly mid: number;
  readonly half: number;
}

const game = ([x1, z1, x2, z2]: Rect): Rect => footprint(scale(x1), scale(z1), scale(x2), scale(z2));
const mirror = (rect: Rect): Rect => footprint(-rect[0], -rect[1], -rect[2], -rect[3]);

const WALKABLE: readonly Rect[] = [HALL, ...TUNNELS, ...TUNNELS.map(mirror)].map(game);
const HALL_GAME: Rect = game(HALL);
const TUNNEL_RECTS: readonly Rect[] = WALKABLE.slice(1);
const SUMP_RECTS: readonly Rect[] = [...SUMPS, ...SUMPS.map(mirror)].map(game);
const SHAFT_RECTS: readonly Rect[] = [SHAFT, mirror(SHAFT)].map(game);

const DOOR_DEPTH = 28;
const DOORWAY_RECTS: readonly Rect[] = DOORWAYS.flatMap((door) => {
  const rect = door.along === 'x'
    ? footprint(door.x - door.width / 2, door.z - DOOR_DEPTH, door.x + door.width / 2, door.z + DOOR_DEPTH)
    : footprint(door.x - DOOR_DEPTH, door.z - door.width / 2, door.x + DOOR_DEPTH, door.z + door.width / 2);
  return [rect, mirror(rect)];
});

/** Where two walkable rectangles meet: the mouth a player walks through. Props keep out of it. */
function overlap(a: Rect, b: Rect): Rect | null {
  const x1 = Math.max(a[0], b[0]);
  const z1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[2], b[2]);
  const z2 = Math.min(a[3], b[3]);
  return x1 <= x2 && z1 <= z2 ? [x1, z1, x2, z2] : null;
}
const MOUTH_MARGIN = 24;
const OPENINGS: readonly Rect[] = WALKABLE.flatMap((a, i) => WALKABLE.slice(i + 1).map((b) => overlap(a, b)))
  .filter((rect): rect is Rect => rect !== null);

const DRAIN_MARGIN = 24;
const SHAFT_MARGIN = 12;
const SUMP_MARGIN = 20;

const BLOCKED: readonly { readonly rect: Rect; readonly margin: number }[] = [
  ...OPENINGS.map((rect) => ({ rect, margin: MOUTH_MARGIN })),
  ...DOORWAY_RECTS.map((rect) => ({ rect, margin: 0 })),
  ...SHAFT_RECTS.map((rect) => ({ rect, margin: SHAFT_MARGIN })),
  ...SUMP_RECTS.map((rect) => ({ rect, margin: SUMP_MARGIN })),
  ...BASE_HAZARDS.lava.drains.map(({ x, z }) => ({ rect: footprint(x, z, x, z), margin: DRAIN_MARGIN })),
];

/** True when a square of half-size `reach` centred at (x, z) touches nothing it must keep clear of. */
function free(x: number, z: number, reach: number): boolean {
  return BLOCKED.every(({ rect, margin }) => !inside(x, z, rect, margin + reach));
}

/** `along` runs down the tunnel, `across` out to its walls, from the tunnel's middle line. */
function at(run: Run, along: number, across: number): { readonly x: number; readonly z: number } {
  return run.alongX ? { x: along, z: run.mid + across } : { x: run.mid + across, z: along };
}

function runOf(rect: Rect): Run {
  const [x1, z1, x2, z2] = rect;
  return x2 - x1 > z2 - z1
    ? { rect, alongX: true, start: x1, end: x2, mid: (z1 + z2) / 2, half: (z2 - z1) / 2 }
    : { rect, alongX: false, start: z1, end: z2, mid: (x1 + x2) / 2, half: (x2 - x1) / 2 };
}

interface Size {
  readonly along: number;
  readonly across: number;
  readonly height: number;
}

function brick(run: Run, along: number, across: number, y: number, size: Size, tilt?: number): Brick {
  const { x, z } = at(run, along, across);
  const sx = run.alongX ? size.along : size.across;
  const sz = run.alongX ? size.across : size.along;
  const turn = tilt === undefined ? {} : run.alongX ? { rx: tilt } : { rz: tilt };
  return { x, y, z, sx, sy: size.height, sz, ...turn };
}

// Timber: a post pair, a beam and two braces every 150 units, as the preview frames a tunnel.
const FRAME_START = 70;
const FRAME_SPACING = 150;
const FRAME_END_CLEARANCE = 30;
const POST_SIZE = 13;
const POST_INSET = 9;
const POST_HEIGHT = 124;
const BEAM_HEIGHT = 13;
/** The beam's top stays this far under the roof, so no face of the timber meets it. */
const BEAM_CLEARANCE = 2;
const BEAM_LENGTH = 15;
const BRACE_HEIGHT_Y = 104;
const BRACE_INSET = 24;
const BRACE_LENGTH = 42;
const BRACE_SIZE = 8;
const BRACE_TILT = 0.75;

// Sleepers and rails lie on the floor, sunk a little so none of their faces shares a plane with it.
const SLEEPER_START = 14;
const SLEEPER_SPACING = 30;
const SLEEPER_ALONG = 9;
const SLEEPER_ACROSS = 62;
const SLEEPER_HEIGHT = 2.4;
const SLEEPER_SINK = 0.5;
const RAIL_OFFSET = 19;
const RAIL_WIDTH = 4;
const RAIL_HEIGHT = 3.5;
const RAIL_SINK = 1;

// A cart sits between two frames, its outer side a unit from the wall.
const CART_LENGTH = 70;
const CART_CLEARANCE = 27;
const CART_GAP = 10;
/** The cart spots of the preview's first half, in preview units; the other half mirrors them. */
const CART_SPOTS: readonly { readonly x: number; readonly z: number; readonly loaded: boolean }[] = [
  { x: 960, z: 505, loaded: true },
  { x: 1150, z: 120, loaded: false },
  { x: 1150, z: -40, loaded: true },
  { x: 108, z: 512, loaded: false },
];

// Rubble at the dead ends of the tunnels, a few units in from the end.
const DEAD_END_PROBE = 8;
const RUBBLE_INSET = 14;
const RUBBLE_RADIUS = { min: 10, span: 10 } as const;

// The cave: boulders in the corners of the hall, stalagmites on its walls, stalactites over its floor.
const BOULDER_SINK = 0.4;
const BOULDER_WALL_GAP = 6;
const BOULDER_ALONG_WALL = 170;
const BOULDER_LARGE = { min: 40, span: 18 } as const;
const BOULDER_SMALL = { min: 22, span: 26 } as const;
const STALAGMITES_PER_WALL = 3;
const STALAGMITE_HEIGHT = { min: 26, span: 54 } as const;
const STALACTITE_COUNT = 14;
const STALACTITE_HEIGHT = { min: 26, span: 44 } as const;
/** Stalactites hang no lower than this over the floor, above a standing player's head. */
const STALACTITE_MIN_TIP = 90;
/** The base of a stalactite is a unit inside the slab, so no cap of it meets the ceiling's face. */
const STALACTITE_BASE_Y = WALL_TOP + 1;
const SPIKE_BASE_RADIUS = 9;
const SPIKE_RADIUS_PER_HEIGHT = 0.14;

// Cracks in the floor, a few units wide and glowing; they hurt nobody, so they are lines, not a pool.
const CRACKS_PER_HALF = 3;
const CRACK_SEGMENTS = 6;
const CRACK_WIDTH = 3.2;
const CRACK_STEP = { min: 28, span: 20 } as const;
const CRACK_TURN = 1.4;
const CRACK_HALL_MARGIN = 30;
const CRACK_CLEAR = 4;

// The dry trenches: a guide rope from the top of the stairs, sagging to a lowest point, and rocks on the floor.
const TRENCH_STEPS = 7;
const TRENCH_FLOOR = FLOOR_Y - 16 * TRENCH_STEPS;
const ROPE_TOP = FLOOR_Y + 6;
const ROPE_BOTTOM = -938;
const ROPE_WALL_GAP = 13;
const TRENCH_ROCK_WALL_GAP = 9;
const TRENCH_ROCK_RADIUS = { min: 6, step: 4, steps: 4 } as const;
const LONG_TRENCH_PREVIEW = 300;
const LONG_ROPE_NODES = 9;
const SHORT_ROPE_NODES = 4;
const LONG_TRENCH_ROCKS = 14;
const SHORT_TRENCH_ROCKS = 5;

const SEED = {
  rubble: 0x52554242,
  cave: 0x43415645,
  cracks: 0x43524143,
} as const;

function timberOf(run: Run): Brick[] {
  const bricks: Brick[] = [];
  const length = run.end - run.start;
  for (let u = FRAME_START; u < length - FRAME_END_CLEARANCE; u += FRAME_SPACING) {
    const along = run.start + u;
    for (const side of [-1, 1]) {
      const across = side * (run.half - POST_INSET);
      const post = at(run, along, across);
      if (free(post.x, post.z, POST_SIZE / 2)) {
        bricks.push(brick(run, along, across, FLOOR_Y + POST_HEIGHT / 2, { along: POST_SIZE, across: POST_SIZE, height: POST_HEIGHT }));
      }
      const braceAcross = side * (run.half - BRACE_INSET);
      const brace = at(run, along, braceAcross);
      if (free(brace.x, brace.z, BRACE_LENGTH / 2)) {
        const tilt = (run.alongX ? -side : side) * BRACE_TILT;
        bricks.push(brick(run, along, braceAcross, FLOOR_Y + BRACE_HEIGHT_Y,
          { along: BRACE_SIZE, across: BRACE_LENGTH, height: BRACE_SIZE }, tilt));
      }
    }
    const beam = at(run, along, 0);
    if (free(beam.x, beam.z, run.half - 1)) {
      const beamTop = TUNNEL_ROOF - BEAM_CLEARANCE;
      bricks.push(brick(run, along, 0, beamTop - BEAM_HEIGHT / 2, { along: BEAM_LENGTH, across: 2 * (run.half - 1), height: BEAM_HEIGHT }));
    }
  }
  return bricks;
}

function sleepersOf(run: Run): Brick[] {
  const sleepers: Brick[] = [];
  const length = run.end - run.start;
  for (let u = SLEEPER_START; u < length; u += SLEEPER_SPACING) {
    const along = run.start + u;
    const { x, z } = at(run, along, 0);
    if (!free(x, z, SLEEPER_ACROSS / 2)) continue;
    sleepers.push(brick(run, along, 0, FLOOR_Y + SLEEPER_HEIGHT / 2 - SLEEPER_SINK,
      { along: SLEEPER_ALONG, across: SLEEPER_ACROSS, height: SLEEPER_HEIGHT }));
  }
  return sleepers;
}

/** The sumps open in the floor under the rails, so each rail is cut where one does. */
function railsOf(run: Run): Brick[] {
  const rails: Brick[] = [];
  for (const side of [-1, 1]) {
    const line = run.mid + side * RAIL_OFFSET;
    const cuts = SUMP_RECTS
      .filter(([sx1, sz1, sx2, sz2]) => {
        const across = run.alongX ? [sz1, sz2] : [sx1, sx2];
        const along = run.alongX ? [sx1, sx2] : [sz1, sz2];
        return across[0] <= line && line <= across[1] && along[0] < run.end && along[1] > run.start;
      })
      .map(([sx1, sz1, sx2, sz2]) => (run.alongX ? [sx1, sx2] : [sz1, sz2]))
      .toSorted((a, b) => a[0] - b[0]);
    let from = run.start;
    const segments: [number, number][] = [];
    for (const [cut1, cut2] of cuts) {
      segments.push([from, Math.max(from, cut1)]);
      from = Math.max(from, cut2);
    }
    segments.push([from, run.end]);
    for (const [a, b] of segments) {
      if (b - a < 1) continue;
      rails.push(brick(run, (a + b) / 2, side * RAIL_OFFSET, FLOOR_Y + RAIL_HEIGHT / 2 - RAIL_SINK,
        { along: b - a, across: RAIL_WIDTH, height: RAIL_HEIGHT }));
    }
  }
  return rails;
}

/** An end of a tunnel that no other walkable rectangle continues into. */
function deadEnds(run: Run): { readonly end: number; readonly direction: 1 | -1 }[] {
  const others = WALKABLE.filter((rect) => rect !== run.rect);
  const ends: { end: number; direction: 1 | -1 }[] = [];
  for (const [end, direction] of [[run.end, 1], [run.start, -1]] as const) {
    const continues = others.some((rect) => [-0.6, 0, 0.6].some((share) => {
      const probe = at(run, end + direction * DEAD_END_PROBE, share * run.half);
      return inside(probe.x, probe.z, rect);
    }));
    if (!continues) ends.push({ end, direction });
  }
  return ends;
}

function rubbleOf(run: Run, rng: () => number): Rock[] {
  const rocks: Rock[] = [];
  for (const { end, direction } of deadEnds(run)) {
    const wall = end - direction * RUBBLE_INSET;
    const spots: readonly [along: number, across: number][] = [
      [wall, -(run.half - RUBBLE_INSET)],
      [wall, run.half - RUBBLE_INSET],
      [wall - direction * RUBBLE_INSET, 0],
    ];
    for (const [along, across] of spots) {
      const radius = RUBBLE_RADIUS.min + RUBBLE_RADIUS.span * rng();
      const { x, z } = at(run, along, across);
      if (free(x, z, radius)) rocks.push({ x, y: FLOOR_Y + radius * 0.35, z, radius });
    }
  }
  return rocks;
}

/** Each cart is placed once: in the first tunnel that holds its spot, between two frames, clear of the carts already there. */
function cartsOf(runs: readonly Run[]): Cart[] {
  const carts: Cart[] = [];
  const along = new Map<Run, number[]>(runs.map((run) => [run, []]));
  for (const spot of CART_SPOTS) {
    for (const k of [1, -1] as const) {
      const x = scale(spot.x * k);
      const z = scale(spot.z * k);
      const run = runs.find((candidate) => inside(x, z, candidate.rect));
      if (!run) continue;
      const placed = along.get(run) ?? [];
      const wanted = run.alongX ? x : z;
      const side = (run.alongX ? z : x) >= run.mid ? 1 : -1;
      const across = side * (run.half - CART_CLEARANCE);
      const slot = cartSlot(run, wanted, placed, across);
      if (slot === null) continue;
      placed.push(slot);
      const { x: cx, z: cz } = at(run, slot, across);
      carts.push({ x: cx, z: cz, alongX: run.alongX, loaded: spot.loaded });
    }
  }
  return carts;
}

/** The free spot nearest `wanted`: the middle between two frames, where the cart fits and is not on another. */
function cartSlot(run: Run, wanted: number, placed: readonly number[], across: number): number | null {
  const slots: number[] = [];
  for (let u = FRAME_START + FRAME_SPACING / 2; u + CART_LENGTH / 2 <= run.end - run.start; u += FRAME_SPACING) {
    slots.push(run.start + u);
  }
  const fits = (slot: number): boolean => placed.every((other) => Math.abs(other - slot) >= CART_LENGTH + CART_GAP);
  for (const slot of slots.toSorted((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))) {
    const { x, z } = at(run, slot, across);
    if (fits(slot) && free(x, z, CART_LENGTH / 2)) return slot;
  }
  return null;
}

/** Boulders in each corner of the hall, and two more along the walls next to it. */
function boulders(rng: () => number): Rock[] {
  const rocks: Rock[] = [];
  const [, , hallX, hallZ] = HALL_GAME;
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const corner = BOULDER_LARGE.min + BOULDER_LARGE.span * rng();
    const alongZWall = BOULDER_SMALL.min + BOULDER_SMALL.span * rng();
    const alongXWall = BOULDER_SMALL.min + BOULDER_SMALL.span * rng();
    const candidates: Rock[] = [
      { x: sx * (hallX - BOULDER_SINK * corner - BOULDER_WALL_GAP), y: FLOOR_Y + BOULDER_SINK * corner, z: sz * (hallZ - BOULDER_SINK * corner - BOULDER_WALL_GAP), radius: corner },
      { x: sx * (hallX - BOULDER_ALONG_WALL), y: FLOOR_Y + BOULDER_SINK * alongZWall, z: sz * (hallZ - BOULDER_SINK * alongZWall - BOULDER_WALL_GAP), radius: alongZWall },
      { x: sx * (hallX - BOULDER_SINK * alongXWall - BOULDER_WALL_GAP), y: FLOOR_Y + BOULDER_SINK * alongXWall, z: sz * (hallZ - BOULDER_ALONG_WALL), radius: alongXWall },
    ];
    for (const rock of candidates) if (free(rock.x, rock.z, rock.radius)) rocks.push(rock);
  }
  return rocks;
}

const spikeRadius = (height: number): number => SPIKE_BASE_RADIUS + SPIKE_RADIUS_PER_HEIGHT * height;

function stalagmitesOf(rng: () => number): Spike[] {
  const spikes: Spike[] = [];
  const [, , hallX, hallZ] = HALL_GAME;
  const walls: readonly ((inset: number, t: number) => { x: number; z: number })[] = [
    (inset, t) => ({ x: hallX - inset, z: t * hallZ }),
    (inset, t) => ({ x: -hallX + inset, z: t * hallZ }),
    (inset, t) => ({ x: t * hallX, z: hallZ - inset }),
    (inset, t) => ({ x: t * hallX, z: -hallZ + inset }),
  ];
  for (const wall of walls) {
    for (let k = 0; k < STALAGMITES_PER_WALL; k++) {
      const height = STALAGMITE_HEIGHT.min + STALAGMITE_HEIGHT.span * rng();
      const radius = spikeRadius(height);
      const { x, z } = wall(0.4 * radius + 3, (2 * rng() - 1) * 0.7);
      if (free(x, z, radius)) spikes.push({ x, y: FLOOR_Y - 1 + height / 2, z, radius, height, hangs: false });
    }
  }
  return spikes;
}

function stalactitesOf(rng: () => number): Spike[] {
  const spikes: Spike[] = [];
  const [, , hallX, hallZ] = HALL_GAME;
  const tallest = STALACTITE_BASE_Y - (FLOOR_Y + STALACTITE_MIN_TIP);
  for (let k = 0; k < STALACTITE_COUNT; k++) {
    const height = Math.min(STALACTITE_HEIGHT.min + STALACTITE_HEIGHT.span * rng(), tallest);
    const radius = spikeRadius(height);
    const x = (2 * rng() - 1) * 0.8 * hallX;
    const z = (2 * rng() - 1) * 0.8 * hallZ;
    if (free(x, z, radius)) spikes.push({ x, y: STALACTITE_BASE_Y - height / 2, z, radius, height, hangs: true });
  }
  return spikes;
}

/** A wandering line of a few segments; it is kept only if every point stays in the hall, clear of the mouths. */
function cracksOf(rng: () => number): Crack[] {
  const found: Crack[] = [];
  const [, , hallX, hallZ] = HALL_GAME;
  for (let c = 0; c < CRACKS_PER_HALF; c++) {
    let x = (2 * rng() - 1) * 0.6 * hallX;
    let z = (2 * rng() - 1) * 0.6 * hallZ;
    let heading = rng() * 2 * Math.PI;
    const points: [number, number][] = [[x, z]];
    for (let s = 0; s < CRACK_SEGMENTS; s++) {
      heading += (rng() - 0.5) * CRACK_TURN;
      const step = CRACK_STEP.min + CRACK_STEP.span * rng();
      x += step * Math.cos(heading);
      z += step * Math.sin(heading);
      points.push([x, z]);
    }
    const fits = points.every(([px, pz]) => inside(px, pz, HALL_GAME, -CRACK_HALL_MARGIN) && free(px, pz, CRACK_CLEAR));
    if (!fits) continue;
    found.push({ points, width: CRACK_WIDTH });
    found.push({ points: points.map(([px, pz]) => [-px, -pz] as const), width: CRACK_WIDTH });
  }
  return found;
}

/** One dry trench: its guide rope and its rocks. The stairs take a run at each end, so both stay clear of them. */
function trenchOf(sump: Rect): { rope: Vec3[]; rocks: Rock[] } {
  const [px1, , px2] = sump;
  const width = Math.min(15, (px2 - px1) / 21);
  const run = scale(width * (TRENCH_STEPS - 1));
  const [gx1, gz1, gx2, gz2] = game(sump);
  const long = px2 - px1 > LONG_TRENCH_PREVIEW;
  const from = gx1 + run + 6;
  const to = gx2 - run - 6;
  const nodes = long ? LONG_ROPE_NODES : SHORT_ROPE_NODES;
  const rope: Vec3[] = [];
  for (let j = 0; j <= nodes; j++) {
    const t = j / nodes;
    rope.push({ x: from + (to - from) * t, y: ROPE_TOP - (ROPE_TOP - ROPE_BOTTOM) * 4 * t * (1 - t), z: gz1 + ROPE_WALL_GAP });
  }
  const rocks: Rock[] = [];
  const count = long ? LONG_TRENCH_ROCKS : SHORT_TRENCH_ROCKS;
  for (let j = 0; j < count; j++) {
    const radius = TRENCH_ROCK_RADIUS.min + (j % TRENCH_ROCK_RADIUS.steps) * TRENCH_ROCK_RADIUS.step;
    rocks.push({
      x: from + (to - from) * ((j * 0.618) % 1),
      y: TRENCH_FLOOR + 0.35 * radius,
      z: j % 2 ? gz1 + TRENCH_ROCK_WALL_GAP : gz2 - TRENCH_ROCK_WALL_GAP,
      radius,
    });
  }
  return { rope, rocks };
}

function build(): MineDressing {
  const runs = TUNNEL_RECTS.map(runOf);
  const rubbleRng = mulberry32(SEED.rubble);
  const caveRng = mulberry32(SEED.cave);
  const trenches = [...SUMPS, ...SUMPS.map(mirror)].map(trenchOf);
  return {
    timber: runs.flatMap((run) => [...timberOf(run), ...sleepersOf(run)]),
    rails: runs.flatMap(railsOf),
    carts: cartsOf(runs),
    rocks: [
      ...runs.flatMap((run) => rubbleOf(run, rubbleRng)),
      ...boulders(caveRng),
      ...trenches.flatMap((trench) => trench.rocks),
    ],
    spikes: [...stalagmitesOf(caveRng), ...stalactitesOf(caveRng)],
    cracks: cracksOf(mulberry32(SEED.cracks)),
    ropes: trenches.map((trench) => trench.rope),
  };
}

export const MINE_DRESSING: MineDressing = build();

/** A shallow rock skin on an existing solid face; u × v points into the room. World units. */
export interface MineRockPatch {
  readonly at: Vec3;
  readonly u: Vec3;
  readonly v: Vec3;
  readonly normal: Vec3;
  readonly width: number;
  readonly height: number;
  readonly ceiling: boolean;
  /** False beside signs, lamps, props and corners: the skin lies flat there, so the rock goes on with no hole in it. */
  readonly relief: boolean;
}

/** Tuning limits: even the tallest wall detail stays inside this shallow shell. */
export const MINE_ROCK_DEPTH = 10;
export const MINE_ROCK_SKIN = 1;
/** Where two roof slabs overlap, the later skin hangs this much lower, so the two never share a plane. */
const ROOF_OVERLAP_STEP = 0.3;
const ROCK_CELL_WIDTH = 96;
const ROCK_CELL_HEIGHT = 48;
const ROCK_TINT = tintFor('concrete', '#4a3c33');

const intersects = (a: Pick<Box, 'min' | 'max'>, b: Pick<Box, 'min' | 'max'>): boolean =>
  a.min.x < b.max.x && a.max.x > b.min.x && a.min.y < b.max.y && a.max.y > b.min.y && a.min.z < b.max.z && a.max.z > b.min.z;

/** Full footprint of a patch, including its maximum relief, for clearance checks and tests. */
export function mineRockBounds(p: MineRockPatch): Pick<Box, 'min' | 'max'> {
  const extent = (axis: 'x' | 'y' | 'z'): number => Math.abs(p.u[axis]) * p.width / 2 + Math.abs(p.v[axis]) * p.height / 2;
  const depth = !p.relief ? MINE_ROCK_SKIN : p.ceiling ? 40 : MINE_ROCK_DEPTH;
  const lo = (axis: 'x' | 'y' | 'z'): number => p.at[axis] - extent(axis) + Math.min(p.normal[axis], p.normal[axis] * depth);
  const hi = (axis: 'x' | 'y' | 'z'): number => p.at[axis] + extent(axis) + Math.max(p.normal[axis], p.normal[axis] * depth);
  return { min: { x: lo('x'), y: lo('y'), z: lo('z') }, max: { x: hi('x'), y: hi('y'), z: hi('z') } };
}

/** Read the finished map so internal partitions, slab holes and tunnel mouths cannot drift from their solid backing. */
export function mineRockPatches(map: MapDef): MineRockPatch[] {
  const patches: MineRockPatch[] = [];
  // The bottom crawl stair and permanent groundwater recess stay completely undressed, including above them.
  const clearRects = [SUMP_PIT, footprint(86, -200, 464, -144)].flatMap(rect => [game(rect), game(mirror(rect))]);
  const solids = map.boxes.filter(b => b.solid && b.min.y < WALL_TOP + 1 && b.max.y > FLOOR_Y);
  const obstacles: Pick<Box, 'min' | 'max'>[] = [...solids];
  const reserve = (at: Vec3, x: number, y: number, z: number): void => {
    obstacles.push({ min: { x: at.x - x, y: at.y - y, z: at.z - z }, max: { x: at.x + x, y: at.y + y, z: at.z + z } });
  };
  for (const sign of map.scenery?.signs ?? []) reserve(sign, sign.width / 2 + 12, sign.width * 0.375 + 12, sign.width / 2 + 12);
  for (const lamp of map.scenery?.lamps ?? []) reserve(lamp, lamp.width / 2 + 12, 20, lamp.depth / 2 + 12);
  for (const prop of map.props) reserve({ x: prop.x, y: 'y' in prop ? prop.y ?? 0 : 0, z: prop.z }, 50, 180, 50);
  for (const b of MINE_DRESSING.timber) reserve(b, b.sx / 2 + 3, b.sy / 2 + 24, b.sz / 2 + 24);
  // Existing freestanding spikes are retained; the new ceiling must not cut through their roots.
  for (const s of MINE_DRESSING.spikes) reserve(s, s.radius + 8, s.height / 2 + 10, s.radius + 8);

  const face = (at: Vec3, u: Vec3, v: Vec3, normal: Vec3, width: number, height: number, ceiling: boolean): void => {
    const columns = Math.ceil(width / ROCK_CELL_WIDTH);
    const rows = Math.ceil(height / (ceiling ? ROCK_CELL_WIDTH : ROCK_CELL_HEIGHT));
    for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
      const w = width / columns;
      const h = height / rows;
      const a = -width / 2 + (col + 0.5) * w;
      const b = -height / 2 + (row + 0.5) * h;
      const center = { x: at.x + u.x * a + v.x * b, y: at.y + u.y * a + v.y * b, z: at.z + u.z * a + v.z * b };
      if (!WALKABLE.some(rect => inside(center.x + normal.x * 2, center.z + normal.z * 2, rect))) continue;
      const patch = { at: center, u, v, normal, width: w, height: h, ceiling, relief: true };
      const bounds = mineRockBounds(patch);
      const reach = Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) / 2;
      const relief = free(center.x, center.z, reach)
        && !clearRects.some(rect => inside(center.x, center.z, rect, reach + 12))
        && !obstacles.some(obstacle => intersects(bounds, obstacle));
      patches.push({ ...patch, relief });
    }
  };
  const roofs: { readonly box: Box; readonly step: number }[] = [];
  for (const box of map.boxes) {
    if (box.visible === false || !box.solid) continue;
    const { min, max } = box;
    const x = (min.x + max.x) / 2, z = (min.z + max.z) / 2;
    if ((min.y === WALL_TOP || min.y === TUNNEL_ROOF) && max.y > min.y) {
      const crossed = roofs.filter(({ box: r }) => r.min.y === min.y && r.min.x < max.x && r.max.x > min.x && r.min.z < max.z && r.max.z > min.z);
      const step = Math.max(-1, ...crossed.map(r => r.step)) + 1;
      roofs.push({ box, step });
      face({ x, y: min.y - step * ROOF_OVERLAP_STEP, z }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: 0, y: -1, z: 0 }, max.x - min.x, max.z - min.z, true);
    }
    if (min.y !== FLOOR_Y || max.y !== WALL_TOP || box.tint !== ROCK_TINT) continue;
    const y = (min.y + max.y) / 2;
    for (const side of [-1, 1]) {
      face({ x: side < 0 ? min.x : max.x, y, z }, { x: 0, y: 0, z: -side }, { x: 0, y: 1, z: 0 }, { x: side, y: 0, z: 0 }, max.z - min.z, max.y - min.y, false);
      face({ x, y, z: side < 0 ? min.z : max.z }, { x: side, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: side }, max.x - min.x, max.y - min.y, false);
    }
  }
  return patches;
}
