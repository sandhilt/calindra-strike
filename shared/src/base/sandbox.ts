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

/** The creatures of the room, by tube: every specimen but the one in the reactor's tank, in wire order. */
export function sandboxOccupants(inReactor: number): readonly number[] {
  const drawn = specimenIndex(inReactor);
  return SPECIMEN_NAMES.map((_, index) => index).filter((index) => index !== drawn);
}

/** Share a creature is awake, 0 to 1, for its tube: what the view eases toward. */
export function wakefulness(state: SandboxState, tube: number): number {
  switch (state.kind) {
    case 'awake': return 1;
    case 'game': return state.stirring === tube ? 0.6 : 0;
    case 'asleep':
    case 'soothed': return 0;
  }
}
