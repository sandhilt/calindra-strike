import { DEAL_EXIT_MIN_SHARE, DEAL_EXIT_RADIUS_UNITS, DEAL_NO_LANDING_RADIUS_UNITS, DEAL_SIGN_MS, DEAL_VIP_VEST_PEN, STEP_SIZE } from './constants.ts';
import type { MapDef } from './maps/types.ts';
import type { PlayerState } from './sim.ts';

type Side = 0 | 1;
type Point = { x: number; z: number };
export interface DealRound { escort: Side; vip: number; exit: number }
export type DealSnapshot = [escort: Side, vip: number, exit: number];
export type DealOutcome =
  | { what: 'void'; winner: null }
  | { what: 'lost' | 'late'; winner: Side }
  | { what: 'signed' | 'secured'; winner: Side };
export type DealEvent = { k: 'deal'; what: 'start' | DealOutcome['what']; team: Side; by: number };

export function dealField(row: unknown, count = Infinity): DealRound | undefined {
  if (!Array.isArray(row) || row.length !== 3) return;
  const [escort, vip, exit] = row;
  if ((escort !== 0 && escort !== 1) || !Number.isSafeInteger(vip) || vip <= 0 ||
      !Number.isSafeInteger(exit) || exit < 0 || exit >= count) return;
  return { escort, vip, exit };
}

export function dealRole(round: DealRound, id: number, team: number): 'vip' | 'escort' | 'rival' {
  return id === round.vip ? 'vip' : team === round.escort ? 'escort' : 'rival';
}

interface Candidate { id: number; bot: boolean; identity: string | number }

export function pickVip(candidates: readonly Candidate[], turns: ReadonlyMap<string | number, number>): Candidate {
  return candidates.toSorted((a, b) => Number(a.bot) - Number(b.bot)
    || (turns.get(a.identity) ?? 0) - (turns.get(b.identity) ?? 0) || a.id - b.id)[0];
}

export function exitCandidates(map: Pick<MapDef, 'deliveries'>, base: Point, previous?: number): number[] {
  const distances = map.deliveries.map(p => Math.hypot(p.x - base.x, p.z - base.z));
  const min = Math.max(...distances) * DEAL_EXIT_MIN_SHARE;
  const choices = distances.flatMap((d, i) => d >= min ? [i] : []);
  return choices.length > 1 ? choices.filter(i => i !== previous) : choices;
}

export function pickExit(map: Pick<MapDef, 'deliveries'>, base: Point, roll: number, previous?: number): number {
  const choices = exitCandidates(map, base, previous);
  return choices[Math.floor(roll * choices.length)];
}

type Client = { alive: boolean; state: Pick<PlayerState, 'x' | 'y' | 'z' | 'dropping' | 'onGround'> };

/** The VIP stands on the ground in the signing room, on the exit's floor. */
export function inSigningRoom(state: Client['state'], exit: Point & { y: number }): boolean {
  return state.onGround && !state.dropping && Math.abs(state.y - exit.y) <= STEP_SIZE &&
    Math.hypot(state.x - exit.x, state.z - exit.z) <= DEAL_EXIT_RADIUS_UNITS;
}

/** `heldMs` is how long the VIP has stood in the room without a break (0 when it is not there). */
export function dealOutcome(escort: Side, vip: Client | undefined, exit: Point & { y: number },
  rivalsAlive: boolean, timedOut: boolean, heldMs: number): DealOutcome | undefined {
  const rivals = escort === 0 ? 1 : 0;
  if (!vip) return { what: 'void', winner: null };
  if (!vip.alive) return { what: 'lost', winner: rivals };
  if (heldMs >= DEAL_SIGN_MS) return { what: 'signed', winner: escort };
  if (!rivalsAlive) return { what: 'secured', winner: escort };
  if (timedOut) return { what: 'late', winner: rivals };
}

export function inNoLanding(area: Point | undefined, x: number, z: number): boolean {
  return !!area && Math.hypot(x - area.x, z - area.z) < DEAL_NO_LANDING_RADIUS_UNITS;
}

/** The VIP's vest absorbs more damage; keep every other player's weapon penetration unchanged. */
export function dealArmorPen(armorPen: number, isVip: boolean, vestPen = DEAL_VIP_VEST_PEN): number {
  return isVip ? armorPen * vestPen : armorPen;
}
