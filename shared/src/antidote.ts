import { ANTIDOTE_FLOOR_TOLERANCE_UNITS, ANTIDOTE_RADIUS_UNITS } from './constants.ts';
import type { Infection } from './infection.ts';
import type { Vec3 } from './math.ts';

/**
 * The antidote cabinets of a map in zombie process: a fixed floor point a survivor holds USE at to wash the infection
 * out before it fills. Each cabinet holds one dose and mixes the next over `ANTIDOTE_COOLDOWN_TICKS`.
 */
export type AntidotePoint = Vec3;

/** The cabinet's body, as both the map and the client draw it: it hangs on a wall, its doors facing out (units). */
export const ANTIDOTE_CABINET = { width: 44, height: 70, depth: 14, bottom: 32 } as const;

/** A dose taken: `at` is the index in `MapDef.antidotes`, so the client dims the right cabinet at once. */
export interface AntidoteEvent { k: 'antidote'; id: number; at: number }

/** Who is at a cabinet: a zombie never doses, and a fallen or airborne survivor cannot work the panel. */
export interface AntidoteTaker extends Vec3 {
  readonly alive: boolean;
  readonly zombie: boolean;
  readonly fallen: boolean;
  readonly onGround: boolean;
}

/** A dose washes out a partial meter or a cough caused by radiation. */
export const curableInfection = (infection: Infection): boolean =>
  (infection.kind === 'meter' && infection.percent > 0) || (infection.kind === 'cough' && infection.radiation === true);

export function inAntidoteReach(at: Vec3, point: AntidotePoint): boolean {
  return Math.hypot(at.x - point.x, at.z - point.z) < ANTIDOTE_RADIUS_UNITS && Math.abs(at.y - point.y) <= ANTIDOTE_FLOOR_TOLERANCE_UNITS;
}

/** The cabinet a player stands at, or -1. The nearest one, so two cabinets side by side still answer one each. */
export function antidoteAt(points: readonly AntidotePoint[], at: Vec3): number {
  let best = -1;
  let bestDistance = Infinity;
  points.forEach((point, index) => {
    if (!inAntidoteReach(at, point)) return;
    const distance = Math.hypot(at.x - point.x, at.z - point.z);
    if (distance >= bestDistance) return;
    bestDistance = distance;
    best = index;
  });
  return best;
}

/** Whether this press of USE empties the cabinet: the taker may dose, the infection can still be washed out and a dose is in. */
export function takesAntidote(taker: AntidoteTaker, infection: Infection, ready: boolean): boolean {
  return ready && taker.alive && !taker.zombie && !taker.fallen && taker.onGround && curableInfection(infection);
}
