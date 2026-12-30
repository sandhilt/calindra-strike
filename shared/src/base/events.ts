import type { EscapeHarm } from './escape-wire.ts';
import type { HazardCause, HazardEvent } from './hazard-wire.ts';
import type { RewardEvent } from './rewards-wire.ts';
import type { BarrierRow, CardId } from './barriers.ts';

/** Why a press or a lift order did nothing. Codes only: the client writes the words. */
export type BaseRefusal = 'power' | 'sealed' | 'doorway' | 'zombie' | 'range' | 'busy' | 'nowhere';

/**
 * What the base tells the wire. `door` and `power` go to everybody; `denied` and `refused` go to the player they name.
 * `door` is a barrier index in `MapDef.barriers`, `lift` one in `MapDef.lifts`, `seen` a spot in `BaseAccess.cardSpots`.
 */
export type BaseEvent =
  | { readonly k: 'door'; readonly index: number }
  | { readonly k: 'power'; readonly on: 0 | 1 }
  | { readonly k: 'denied'; readonly id: number; readonly card: CardId; readonly seen: number; readonly door?: number; readonly lift?: number }
  | { readonly k: 'refused'; readonly id: number; readonly why: BaseRefusal };

/** What of the base hurt somebody, for the damage icon and the kill feed. */
export type BaseHarmCause = EscapeHarm['cause'] | HazardCause | 'dog';

/** What a hazard of the base did, to everybody. */
export interface BaseHazardEvent {
  readonly k: 'hazard';
  readonly ev: HazardEvent;
}

/** What the rewards of the base did: a gun or a cache to the one who took it, the finds, the dog and the reactor to everybody. */
export interface BaseRewardEvent {
  readonly k: 'reward';
  readonly ev: RewardEvent;
}

/** To the hurt player only: what the base did to them, and how many health points it took since the last one. */
export interface BaseHarmEvent {
  readonly k: 'harm';
  readonly cause: BaseHarmCause;
  readonly hp: number;
}

/** A cab order: one stop up or down from inside the cab, or a call to the stop nearest the caller. */
export type LiftOrder = 'up' | 'down' | 'call';

/**
 * The base on the wire, in the snapshot field `ba`: barriers that are not at rest as `barrierRows`, called lifts whose
 * last trip is not parked, the cards lying on the floor, and the milliseconds of blackout left.
 */
export interface BaseSnapshot {
  readonly b: BarrierRow[];
  /** [lift, from, to, departs in server ms]. */
  readonly l: [number, number, number, number][];
  /** [index in `CARD_IDS`, x, y, z, seen spot]. */
  readonly c: [number, number, number, number, number][];
  readonly p: number;
}
