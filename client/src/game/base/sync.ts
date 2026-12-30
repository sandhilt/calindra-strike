import {
  barriersFromRows, CARD_IDS, parkedTrip, roomsOf, TICK_MS,
  type BarrierState, type BaseSnapshot, type BaseTable, type CardId, type CardItem, type LiftTrip, type MapDef,
} from '@calindra-strike/shared';

/**
 * The base's state as the client holds it from one snapshot: the barriers and called-lift trips it predicts with, the
 * cards on the floor and in hand, and the blackout left. Pure: `client.ts` writes the predicted parts into the collision
 * world and keeps the rest for the HUD, the prompts and the sounds.
 */
export interface BaseView {
  readonly barriers: readonly BarrierState[];
  readonly trips: readonly LiftTrip[];
  /** Blackout milliseconds left, 0 while the power is on. */
  readonly blackoutMs: number;
  readonly lying: readonly CardItem[];
  readonly held: readonly CardId[];
}

/** The places USE reads on a map with base systems, or null on the rest. */
export function baseTableOf(map: MapDef): BaseTable | null {
  if (!map.barriers || !map.access) return null;
  return { barriers: map.barriers, access: map.access, rooms: roomsOf(map.barriers, map.interiors) };
}

/** Every lift starts parked at its top stop; a snapshot names only the trips that are not parked. */
export function liftTripsOf(lifts: MapDef['lifts'], rows: BaseSnapshot['l']): LiftTrip[] {
  const trips = lifts.map(parkedTrip);
  for (const [index, from, to, departsMs] of rows) {
    if (index < trips.length) trips[index] = { from, to, departs: Math.round(departsMs / TICK_MS) };
  }
  return trips;
}

/** Turns one snapshot's `ba` (and the player's own `bc`) into the view. `ba` is absent on the maps without base systems. */
export function baseViewOf(map: MapDef, ba: BaseSnapshot, bc: readonly number[] = []): BaseView {
  return {
    barriers: barriersFromRows(map.barriers ?? [], ba.b),
    trips: liftTripsOf(map.lifts, ba.l),
    blackoutMs: ba.p,
    lying: ba.c.map(([index, x, y, z, seen]) => ({ card: CARD_IDS[index], seen, at: { x, y, z }, holder: null })),
    held: bc.map((index) => CARD_IDS[index]),
  };
}

/**
 * The floor under the whole map: the lowest of its floors and lift stops, and 0 for ground level. Ground probes that find
 * nothing below a body clamp to it, so a body in the base's underground stays down there.
 */
export function lowestFloorOf(map: MapDef): number {
  const levels = [0, ...map.floors.map((floor) => floor.y), ...map.lifts.flatMap((lift) => lift.stops)];
  return Math.min(...levels);
}
