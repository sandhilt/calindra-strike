import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/** Every strike glows for 0.9 s first, as a warning (tuning). */
export const LIGHTNING_GLOW_TICKS = ticks(0.9);
/** In a storm a strike comes 4 to 8 s after the last one (preview). */
export const LIGHTNING_INTERVAL_MIN_TICKS = ticks(4);
export const LIGHTNING_INTERVAL_SPREAD_TICKS = ticks(4);
/** Every fourth strike goes to the ground, the rest to the rods. */
export const LIGHTNING_GROUND_EVERY = 4;
/** A ground strike lands within this far of a body, and is tried this many times before it falls back to a rod. */
export const LIGHTNING_GROUND_SPREAD_UNITS = 310;
export const LIGHTNING_GROUND_TRIES = 30;
/** The blast reaches this far. Damage here is the preview's; the design leaves the numbers open. */
export const LIGHTNING_BLAST_UNITS = 150;
export const LIGHTNING_PLAYER_HP = 85;
export const LIGHTNING_PLAYER_EDGE_HP = 10;
export const LIGHTNING_ZOMBIE_HP = 900;
/** Only people and zombies between these heights are hit. Units. */
const HIT_BELOW_UNITS = -20;
const HIT_ABOVE_UNITS = 150;

export type LightningTarget =
  | { readonly kind: 'ground'; readonly at: Vec3 }
  | { readonly kind: 'rod'; readonly rod: number; readonly at: Vec3 };

export type LightningState =
  | { readonly phase: 'quiet'; readonly next: number; readonly strikes: number }
  | { readonly phase: 'glow'; readonly age: number; readonly target: LightningTarget; readonly strikes: number };

export const RESTING_LIGHTNING: LightningState = { phase: 'quiet', next: LIGHTNING_INTERVAL_MIN_TICKS, strikes: 0 };

export interface LightningBody extends Vec3 {
  readonly zombie: boolean;
  readonly onFoot: boolean;
  readonly awake: boolean;
}

export interface LightningInput {
  /** Whether the weather is a storm this tick. Lightning comes only in a storm. */
  readonly storm: boolean;
  readonly bodies: readonly LightningBody[];
  readonly rods: readonly Vec3[];
  /** Whether a roof covers the point. Roofed bodies and spots are safe. */
  readonly roofed: (at: Vec3) => boolean;
  readonly random: () => number;
}

export type LightningEvent =
  | { readonly kind: 'glow'; readonly target: LightningTarget }
  | { readonly kind: 'struck'; readonly target: LightningTarget };

export interface LightningHit {
  /** Index into the bodies. */
  readonly body: number;
  readonly hp: number;
}

export interface LightningStep {
  readonly state: LightningState;
  readonly events: readonly LightningEvent[];
  readonly hits: readonly LightningHit[];
}

const intervalTicks = (random: () => number): number =>
  LIGHTNING_INTERVAL_MIN_TICKS + Math.round(random() * LIGHTNING_INTERVAL_SPREAD_TICKS);

/** A ground spot near a random body, not under a roof, or null after the tries run out. */
function groundSpot(input: LightningInput): Vec3 | null {
  if (input.bodies.length === 0) return null;
  const anchor = input.bodies[Math.floor(input.random() * input.bodies.length)];
  for (let tries = 0; tries < LIGHTNING_GROUND_TRIES; tries++) {
    const at = {
      x: anchor.x + (input.random() * 2 - 1) * LIGHTNING_GROUND_SPREAD_UNITS,
      y: anchor.y,
      z: anchor.z + (input.random() * 2 - 1) * LIGHTNING_GROUND_SPREAD_UNITS,
    };
    if (!input.roofed(at)) return at;
  }
  return null;
}

/** The place a strike goes: every fourth one to the ground, the rest, and any ground strike without a spot, to a rod. */
function chooseTarget(strikes: number, input: LightningInput): LightningTarget | null {
  if ((strikes + 1) % LIGHTNING_GROUND_EVERY === 0) {
    const at = groundSpot(input);
    if (at) return { kind: 'ground', at };
  }
  if (input.rods.length === 0) return null;
  const rod = Math.floor(input.random() * input.rods.length);
  return { kind: 'rod', rod, at: input.rods[rod] };
}

/** Damage each body takes from a strike: none from a rod, and under a roof none at all. */
function strikeHits(target: LightningTarget, input: LightningInput): LightningHit[] {
  if (target.kind === 'rod') return [];
  return input.bodies.flatMap((body, index): LightningHit[] => {
    const distance = Math.hypot(body.x - target.at.x, body.z - target.at.z);
    if (distance >= LIGHTNING_BLAST_UNITS || body.y <= HIT_BELOW_UNITS || body.y >= HIT_ABOVE_UNITS) return [];
    if (input.roofed(body)) return [];
    if (body.zombie) return body.awake ? [{ body: index, hp: LIGHTNING_ZOMBIE_HP }] : [];
    if (!body.onFoot) return [];
    const share = 1 - distance / LIGHTNING_BLAST_UNITS;
    return [{ body: index, hp: LIGHTNING_PLAYER_HP * share + LIGHTNING_PLAYER_EDGE_HP }];
  });
}

/**
 * One tick. In a storm the timer draws a target and a glow starts; when the glow runs out the strike lands. Leaving the
 * storm cancels a glow without a strike, and the next strike comes after the storm returns.
 */
export function stepLightning(state: LightningState, input: LightningInput): LightningStep {
  if (!input.storm) {
    return { state: state.phase === 'glow' ? { phase: 'quiet', next: intervalTicks(input.random), strikes: state.strikes } : state, events: [], hits: [] };
  }
  if (state.phase === 'quiet') {
    if (state.next > 1) return { state: { ...state, next: state.next - 1 }, events: [], hits: [] };
    const target = chooseTarget(state.strikes, input);
    if (!target) return { state: { ...state, next: intervalTicks(input.random) }, events: [], hits: [] };
    return { state: { phase: 'glow', age: 0, target, strikes: state.strikes }, events: [{ kind: 'glow', target }], hits: [] };
  }
  if (state.age + 1 < LIGHTNING_GLOW_TICKS) {
    return { state: { ...state, age: state.age + 1 }, events: [], hits: [] };
  }
  return {
    state: { phase: 'quiet', next: intervalTicks(input.random), strikes: state.strikes + 1 },
    events: [{ kind: 'struck', target: state.target }],
    hits: strikeHits(state.target, input),
  };
}
