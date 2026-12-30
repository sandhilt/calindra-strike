import { TICK_RATE } from '../constants.ts';
import type { Vec3 } from '../math.ts';
import { SPECIMEN_NAMES, specimenIndex } from './specimens.ts';

/** The Sandbox of the Base Militar: the locked room of Ring 1 where the creatures the reactor did not draw sleep in small containers. */

/** A container on the floor of the room. `yaw` turns its front (the name plate) to the aisle. */
export interface SandboxTube extends Vec3 {
  readonly yaw: number;
  /** It lies on its side on the floor, still closed. */
  readonly lying: boolean;
}

/** The places of the room, in world units. */
export interface BaseSandbox {
  readonly room: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number; readonly y: number; readonly height: number };
  /** One per creature that sleeps here, in the order the lamp of the game visits them. */
  readonly tubes: readonly SandboxTube[];
  /** Broken and empty: a viscous liquid runs out of them. */
  readonly broken: readonly SandboxTube[];
  /** Where the slime trail of the broken ones ends: a duct grille of the room. */
  readonly trailEnd: Vec3;
  /** The console the mini game is played at. */
  readonly console: Vec3 & { readonly yaw: number };
}

/** What the room is doing. Ticks count down to the creatures falling asleep again. */
export type SandboxState =
  | { readonly kind: 'asleep' }
  /** Somebody plays: the lamp is on tube `lamp`, and the creature of tube `stirring` is waking up. */
  | { readonly kind: 'game'; readonly player: number; readonly lamp: number; readonly stirring: number; readonly hits: number; readonly misses: number }
  /** The game was lost: every creature is awake and agitated. */
  | { readonly kind: 'awake'; readonly left: number }
  /** The game was won: they sleep deeply and the console rests. */
  | { readonly kind: 'soothed'; readonly left: number };

export const RESTING_SANDBOX: SandboxState = { kind: 'asleep' };

/*
 * The Escalonador, the game of the Sandbox console. A lamp visits the tubes in order while one creature stirs. A press
 * of USE with the lamp on it puts it back to sleep and another stirs, with the lamp faster. A press anywhere else, or a
 * whole lap of the lamp without one, is a miss. Every number is a tuning value.
 */
export const SANDBOX_HITS = 4;
export const SANDBOX_MISSES = 3;
/** The last tubes of the room lie on the floor, dry, and what is in them is dead: it never wakes and is not in the game. */
export const SANDBOX_DEAD = 4;
/** The living, one tube each, standing and full of liquid: what the lamp visits. */
export const SANDBOX_TUBES = SPECIMEN_NAMES.length - 1 - SANDBOX_DEAD;
/** Ticks the lamp stays on a tube, by the hits so far: 0.45 s down to 0.25 s. */
export const SANDBOX_LAMP_TICKS = [27, 23, 19, 15] as const;
/**
 * The press also counts while the lamp is on the tube right after the stirring one. At the fastest lamp a 250 ms reaction
 * lands there, before any lag (`sandbox.test.ts`).
 */
const LATE_TUBES = 1;
/** A creature starts to stir at least this many tubes ahead of the lamp, so it is seen before the lamp arrives. */
const STIR_LEAD_TUBES = 4;
export const SANDBOX_SOOTHED_TICKS = 120 * TICK_RATE;
export const SANDBOX_AWAKE_TICKS = 45 * TICK_RATE;
/** How near the console a game starts, and how far the player may step while playing (units). */
export const SANDBOX_REACH_UNITS = 90;
export const SANDBOX_LEAVE_UNITS = 150;
/** The heat the reactor's creature gains when it was already hot as a game is lost. */
export const SANDBOX_LOSS_HEAT = 20;

type SandboxGame = Extract<SandboxState, { kind: 'game' }>;

/** The server's state: what is seen, and in a game the ticks on this tube and the tubes passed of this lap. */
export type SandboxClock =
  | Exclude<SandboxState, SandboxGame>
  | (SandboxGame & { readonly ticks: number; readonly lap: number });

export type SandboxResult = 'hit' | 'miss' | 'won' | 'lost';

export interface SandboxStep {
  readonly state: SandboxClock;
  readonly result: SandboxResult | null;
}

/** The server's state at rest: `RESTING_SANDBOX`, typed for the clock. */
export const SANDBOX_IDLE: SandboxClock = { kind: 'asleep' };

/** A tube the lamp has yet to reach, never the one it is on or just left. */
const stirAhead = (lamp: number, random: () => number): number =>
  (lamp + STIR_LEAD_TUBES + Math.floor(random() * (SANDBOX_TUBES - STIR_LEAD_TUBES - LATE_TUBES))) % SANDBOX_TUBES;

export function startSandbox(state: SandboxClock, player: number, random: () => number): SandboxClock {
  if (state.kind !== 'asleep') return state;
  return { kind: 'game', player, lamp: 0, stirring: stirAhead(0, random), hits: 0, misses: 0, ticks: 0, lap: 0 };
}

const LOST: SandboxStep = { state: { kind: 'awake', left: SANDBOX_AWAKE_TICKS }, result: 'lost' };

function missed(state: Extract<SandboxClock, SandboxGame>): SandboxStep {
  const misses = state.misses + 1;
  if (misses >= SANDBOX_MISSES) return LOST;
  return { state: { ...state, misses }, result: 'miss' };
}

/** A fresh USE press of the player at the console. */
export function pressSandbox(state: SandboxClock, player: number, random: () => number): SandboxStep {
  if (state.kind !== 'game' || state.player !== player) return { state, result: null };
  const late = (state.lamp - state.stirring + SANDBOX_TUBES) % SANDBOX_TUBES;
  if (late > LATE_TUBES) return missed(state);
  const hits = state.hits + 1;
  if (hits >= SANDBOX_HITS) return { state: { kind: 'soothed', left: SANDBOX_SOOTHED_TICKS }, result: 'won' };
  return { state: { ...state, hits, stirring: stirAhead(state.lamp, random), lap: 0 }, result: 'hit' };
}

/** One tick. `playing` is whether the player still stands at the console, fit to play: else the game ends, with no penalty while there was no miss. */
export function stepSandbox(state: SandboxClock, playing: boolean): SandboxStep {
  if (state.kind === 'asleep') return { state, result: null };
  if (state.kind !== 'game') {
    return { state: state.left > 1 ? { ...state, left: state.left - 1 } : SANDBOX_IDLE, result: null };
  }
  // Leaving after a miss is a loss, or stepping back would wipe the misses for free.
  if (!playing) return state.misses > 0 ? LOST : { state: SANDBOX_IDLE, result: null };
  const ticks = state.ticks + 1;
  if (ticks < SANDBOX_LAMP_TICKS[state.hits]) return { state: { ...state, ticks }, result: null };
  const moved = { ...state, ticks: 0, lamp: (state.lamp + 1) % SANDBOX_TUBES, lap: state.lap + 1 };
  return moved.lap < SANDBOX_TUBES ? { state: moved, result: null } : missed({ ...moved, lap: 0 });
}

/** The state as it goes on the wire, without the server's clocks. */
export function sandboxView(state: SandboxClock): SandboxState {
  if (state.kind !== 'game') return state;
  const { player, lamp, stirring, hits, misses } = state;
  return { kind: 'game', player, lamp, stirring, hits, misses };
}

/** The creatures of the room, by tube: every specimen but the one in the reactor's tank. They start after it in wire order, so each round leaves other ones dead on the floor. */
export function sandboxOccupants(inReactor: number): readonly number[] {
  const drawn = specimenIndex(inReactor);
  return Array.from({ length: SPECIMEN_NAMES.length - 1 }, (_, step) => (drawn + 1 + step) % SPECIMEN_NAMES.length);
}

/** Share a creature is awake, 0 to 1, for its tube: what the view eases toward. */
export function wakefulness(state: SandboxState, tube: number): number {
  if (tube >= SANDBOX_TUBES) return 0;
  switch (state.kind) {
    case 'awake': return 1;
    case 'game': return state.stirring === tube ? 0.6 : 0;
    case 'asleep':
    case 'soothed': return 0;
  }
}
