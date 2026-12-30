import { mulberry32, type Vec3 } from '../../math.ts';
import { DOORWAYS } from './doors.ts';
import { scale } from './geometry.ts';
import { BASE_HAZARDS } from './hazards.ts';
import { FLOOR_Y, HALL, SUMPS, TUNNEL_ROOF, TUNNELS } from './mine.ts';
import { footprint, inside, SHAFT, type Footprint } from './underground.ts';

/*
 * Look-only dressing of the mine tunnels and of the dry trenches of their sumps, in game units. Nothing here is solid, so
 * no collision, nav or bounds change; the layout stays in mine.ts and underground.ts. Positions follow the preview
 * (`base3d.html` 8406-8415 and 8683-8690), with the changes the game needs: the timber never reaches the roof, the carts
 * stand against the walls, and the guide rope starts past the stairs and sags over the dry trench.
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

/** An ore cart against a tunnel wall, its length along the tunnel. */
export interface Cart {
  readonly x: number;
  readonly z: number;
  readonly alongX: boolean;
  readonly loaded: boolean;
}
export interface MineDressing {
  readonly timber: readonly Brick[];
  readonly rails: readonly Brick[];
  readonly carts: readonly Cart[];
  readonly rocks: readonly Rock[];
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

const SEED = { rubble: 0x52554242 } as const;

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
  const trenches = [...SUMPS, ...SUMPS.map(mirror)].map(trenchOf);
  return {
    timber: runs.flatMap((run) => [...timberOf(run), ...sleepersOf(run)]),
    rails: runs.flatMap(railsOf),
    carts: cartsOf(runs),
    rocks: [...runs.flatMap((run) => rubbleOf(run, rubbleRng)), ...trenches.flatMap((trench) => trench.rocks)],
    ropes: trenches.map((trench) => trench.rope),
  };
}

export const MINE_DRESSING: MineDressing = build();
