import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/** A mine goes off when a body is this close and at its height, in units (preview). */
export const MINE_TRIGGER_UNITS = 26;
const MINE_RAISE_UNITS = 14;
/** The blast reaches this far, and hurts a body only within this height of the mine. Units. */
export const MINE_BLAST_UNITS = 190;
const MINE_BLAST_RAISE_UNITS = 80;
/** A blast's sight lines start this far above the mine, and end this far above the body's feet. Units (tuning). */
const MINE_BLAST_SOURCE_UNITS = 8;
const MINE_BLAST_FEET_SIGHT_UNITS = 8;
const MINE_BLAST_CHEST_SIGHT_UNITS = 40;
/** Damage at the centre of the blast; it falls off linearly to nothing at the edge (preview). */
export const MINE_PLAYER_HP = 130;
export const MINE_ZOMBIE_HP = 1500;
/** Fuse from a trigger, and from a shot. A player's trigger gives 0.28 s, a zombie's 0.1 s. */
export const MINE_FUSE_PLAYER_TICKS = ticks(0.28);
export const MINE_FUSE_ZOMBIE_TICKS = ticks(0.1);
export const MINE_FUSE_SHOT_TICKS = ticks(0.01);
/** A mine within this distance of a blast goes off after 0.18 to 0.33 s. */
const CHAIN_UNITS = 120;
const CHAIN_FUSE_MIN_TICKS = ticks(0.18);
const CHAIN_FUSE_SPREAD_TICKS = ticks(0.15);
/** A spent mine is hidden for 60 s, then armed again. */
export const MINE_REARM_TICKS = ticks(60);

/** A mine's place: the ground it lies on, world units. */
export type MineSpot = Vec3;

export type MineState =
  | { readonly phase: 'armed' }
  | { readonly phase: 'fuse'; readonly left: number }
  | { readonly phase: 'hidden'; readonly left: number };

export const RESTING_MINE: MineState = { phase: 'armed' };

export interface MineBody extends Vec3 {
  readonly zombie: boolean;
  readonly onFoot: boolean;
  /** A zombie that is up and can act. */
  readonly awake: boolean;
}

export type MineEvent =
  | { readonly kind: 'fused'; readonly mine: number; readonly fuseTicks: number }
  | { readonly kind: 'blast'; readonly mine: number; readonly at: Vec3 }
  | { readonly kind: 'rearmed'; readonly mine: number };

export interface MineHit {
  /** Index into the bodies this tick. */
  readonly body: number;
  readonly hp: number;
}

export interface MineInput {
  readonly bodies: readonly MineBody[];
  /** The base walls: half its width and depth around the origin, in units. Zombies set mines off only beyond them. */
  readonly walls: { readonly halfX: number; readonly halfZ: number };
  /** Whether nothing solid stands between two points. A blast does not reach a body behind a wall. */
  readonly clear: (from: Vec3, to: Vec3) => boolean;
  readonly random: () => number;
}

export interface MineStep {
  readonly states: readonly MineState[];
  readonly events: readonly MineEvent[];
  readonly hits: readonly MineHit[];
}

/** A shot at a mine sets its fuse to a flash. Shots at a mine that is not armed do nothing. */
export function shootMine(states: readonly MineState[], mine: number): readonly MineState[] {
  if (states[mine].phase !== 'armed') return states;
  return states.map((state, i) => (i === mine ? { phase: 'fuse', left: MINE_FUSE_SHOT_TICKS } : state));
}

/** How near an armed mine is when the HUD warns of it, and when it warns that the next step can be the last. Units (preview). */
export const MINE_NEAR_UNITS = 170;
export const MINE_CLOSE_UNITS = 75;

export interface NearMine {
  readonly at: MineSpot;
  readonly distance: number;
}

/** The mines that can still go off within `reach` units of somebody on the ground, nearest first. A spent one is no danger. */
export function minesNear(mines: readonly MineSpot[], states: readonly MineState[], from: Vec3, reach = MINE_NEAR_UNITS): NearMine[] {
  return mines
    .flatMap((at, i): NearMine[] => {
      const distance = Math.hypot(at.x - from.x, at.z - from.z);
      return states[i].phase !== 'hidden' && distance < reach && atHeight(at, from, MINE_RAISE_UNITS) ? [{ at, distance }] : [];
    })
    .toSorted((a, b) => a.distance - b.distance);
}

const near = (a: Vec3, b: Vec3, units: number): boolean => Math.hypot(a.x - b.x, a.z - b.z) < units;
const atHeight = (mine: Vec3, at: Vec3, units: number): boolean => Math.abs(at.y - mine.y) < units;

/** What sets a mine off this tick: a body on it, with the fuse its kind gives. Null when nothing does. */
function triggerFuse(mine: MineSpot, input: MineInput): number | null {
  const stepped = input.bodies.find((body) => {
    if (!near(body, mine, MINE_TRIGGER_UNITS) || !atHeight(mine, body, MINE_RAISE_UNITS)) return false;
    if (!body.zombie) return body.onFoot;
    return body.awake && (Math.abs(body.x) > input.walls.halfX || Math.abs(body.z) > input.walls.halfZ);
  });
  if (!stepped) return null;
  return stepped.zombie ? MINE_FUSE_ZOMBIE_TICKS : MINE_FUSE_PLAYER_TICKS;
}

/** One tick of every mine. Triggers arm a fuse, a fuse that runs out blasts, and blasts set off close neighbours. */
export function stepMinefield(mines: readonly MineSpot[], states: readonly MineState[], input: MineInput): MineStep {
  const events: MineEvent[] = [];
  const hits: MineHit[] = [];
  const next: MineState[] = states.map((state, i) => {
    if (state.phase === 'hidden') {
      if (state.left > 1) return { phase: 'hidden', left: state.left - 1 };
      events.push({ kind: 'rearmed', mine: i });
      return { phase: 'armed' };
    }
    if (state.phase === 'armed') {
      const fuse = triggerFuse(mines[i], input);
      if (fuse === null) return state;
      events.push({ kind: 'fused', mine: i, fuseTicks: fuse });
      return { phase: 'fuse', left: fuse };
    }
    return state.left > 1 ? { phase: 'fuse', left: state.left - 1 } : { phase: 'hidden', left: MINE_REARM_TICKS };
  });

  // The mines that ran out this tick blast, and set off the armed mines close to them.
  const blasting = states.flatMap((state, i) => (state.phase === 'fuse' && state.left <= 1 ? [i] : []));
  for (const i of blasting) {
    events.push({ kind: 'blast', mine: i, at: mines[i] });
    hits.push(...blastHits(mines[i], input));
    for (let j = 0; j < mines.length; j++) {
      const neighbour = next[j];
      if (blasting.includes(j) || neighbour.phase !== 'armed' || !near(mines[i], mines[j], CHAIN_UNITS)) continue;
      const fuseTicks = CHAIN_FUSE_MIN_TICKS + Math.round(input.random() * CHAIN_FUSE_SPREAD_TICKS);
      events.push({ kind: 'fused', mine: j, fuseTicks });
      next[j] = { phase: 'fuse', left: fuseTicks };
    }
  }
  return { states: next, events, hits };
}

/** Damage each body takes from a blast: people on foot, zombies that are awake, within the blast, its height and a sight line. */
function blastHits(mine: MineSpot, input: MineInput): MineHit[] {
  return input.bodies.flatMap((body, index): MineHit[] => {
    const distance = Math.hypot(body.x - mine.x, body.z - mine.z);
    if (distance >= MINE_BLAST_UNITS || !atHeight(mine, body, MINE_BLAST_RAISE_UNITS)) return [];
    const share = 1 - distance / MINE_BLAST_UNITS;
    if (body.zombie) return body.awake && blastReaches(mine, body, input.clear) ? [{ body: index, hp: MINE_ZOMBIE_HP * share }] : [];
    return body.onFoot && blastReaches(mine, body, input.clear) ? [{ body: index, hp: MINE_PLAYER_HP * share }] : [];
  });
}

/** A blast reaches a body when one sight line from just above the mine is clear: to its feet or to its chest. Low cover does not stop it, a wall does. */
function blastReaches(mine: MineSpot, body: MineBody, clear: MineInput['clear']): boolean {
  const from = { x: mine.x, y: mine.y + MINE_BLAST_SOURCE_UNITS, z: mine.z };
  return [MINE_BLAST_FEET_SIGHT_UNITS, MINE_BLAST_CHEST_SIGHT_UNITS].some((height) => clear(from, { x: body.x, y: body.y + height, z: body.z }));
}
