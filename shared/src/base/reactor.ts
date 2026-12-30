import { TICK_RATE } from '../constants.ts';
import { clamp, lerp, type Vec3 } from '../math.ts';
import type { BaseRewards } from '../maps/base/rewards.ts';
import { USE_HEIGHT_UNITS } from './interactions.ts';

export const REACTOR_FIRST_TICKS = 120 * TICK_RATE;
export const REACTOR_REST_SECONDS = 130;
export const REACTOR_COOL_TICKS = 120 * TICK_RATE;
export const REACTOR_IMMUNE_TICKS = 60 * TICK_RATE;
export const REACTOR_BLACKOUT_TICKS = 45 * TICK_RATE;
export const REACTOR_ITEM_REACH_UNITS = 80;
export const REACTOR_REACH_UNITS = 200;
export const REACTOR_LEAVE_UNITS = 215;
export const REACTOR_ZONE = 0.2;
export const REACTOR_HITS = 3;
/** Tuning: accept a press this far before or after the exact green interval. */
export const REACTOR_GRACE_SECONDS = 0.1;
const HEAT_START = 12;
const HEAT_RISE_PER_SECOND = 0.85;
const HEAT_PLAY_SHARE = 0.35;
const HEAT_COOL_PER_SECOND = 2;
const HEAT_MISS = 7;
const HEAT_AFTER_LOSS = 35;
const HEAT_MAX = 100;

export const REACTOR_ITEMS = ['boron', 'reagent', 'sample'] as const;
export type ReactorItem = typeof REACTOR_ITEMS[number];
export type ReactorStation = 'tank' | 'core';
export type ItemHolding =
  | { readonly kind: 'floor'; readonly at: Vec3 }
  | { readonly kind: 'carried'; readonly by: number };

export type ReactorItems = Readonly<Record<ReactorItem, ItemHolding | null>>;

export interface ReactorNeedle {
  readonly station: ReactorStation;
  readonly player: number;
  readonly hits: number;
  readonly green: number;
  /** Server phase in radians, shared by drawing and judging a press. */
  readonly phase: number;
}

interface ReactorGame extends ReactorNeedle {
  readonly elapsed: number;
  readonly pressed: boolean;
}

type ReactorCold = { readonly kind: 'calm'; readonly heat: number; readonly cool: number };
type ReactorHot = { readonly kind: 'hot'; readonly heat: number; readonly items: ReactorItems };
export type ReactorView = ReactorCold | (ReactorHot & { readonly game: ReactorNeedle | null });
export type ReactorState =
  | (ReactorCold & { readonly next: number })
  | (ReactorHot & { readonly game: ReactorGame | null });

export const RESTING_REACTOR: ReactorState = { kind: 'calm', heat: 0, cool: 0, next: REACTOR_FIRST_TICKS };

export function atReactorPlace(user: Vec3, at: Vec3, reach: number): boolean {
  return Math.abs(user.y - at.y) < USE_HEIGHT_UNITS && Math.hypot(user.x - at.x, user.z - at.z) < reach;
}

export const carries = (item: ItemHolding | null, id: number): boolean => item?.kind === 'carried' && item.by === id;

export function takeReactorItem(state: ReactorState, item: ReactorItem, player: number): ReactorState {
  if (state.kind !== 'hot' || state.items[item]?.kind !== 'floor') return state;
  return { ...state, items: { ...state.items, [item]: { kind: 'carried', by: player } } };
}

export function dropReactorItems(state: ReactorState, player: number, at: Vec3): ReactorState {
  if (state.kind !== 'hot') return state;
  let items = state.items;
  for (const item of REACTOR_ITEMS) {
    if (carries(items[item], player)) items = { ...items, [item]: { kind: 'floor', at: { x: at.x, y: at.y, z: at.z } } };
  }
  const game = state.game?.player === player ? null : state.game;
  return items === state.items && game === state.game ? state : { ...state, items, game };
}

const greenZone = (random: () => number): number => 0.05 + random() * (0.9 - REACTOR_ZONE);
const angularRate = (heat: number, hits: number): number => 2.1 + 1.5 * heat / HEAT_MAX + 0.35 * hits;
export const needlePosition = (phase: number): number => 0.5 + 0.5 * Math.sin(phase);

export function startReactorGame(state: ReactorState, station: ReactorStation, player: number, random: () => number): ReactorState {
  if (state.kind !== 'hot' || state.game) return state;
  if (station === 'tank' && (state.items.sample || !carries(state.items.reagent, player))) return state;
  if (station === 'core' && (state.items.sample?.kind !== 'carried' || state.items.boron?.kind !== 'carried')) return state;
  return { ...state, game: { station, player, hits: 0, green: greenZone(random), phase: 0, elapsed: 0, pressed: true } };
}

/** Check both crossings of the green zone, including an interval that straddles a turn of the needle. */
export function reactorPressHits(needle: ReactorNeedle, heat: number): boolean {
  const grace = angularRate(heat, needle.hits) * REACTOR_GRACE_SECONDS;
  const lo = Math.max(0, needle.phase - grace);
  const hi = needle.phase + grace;
  const turnInside = (turn: number): boolean => Math.ceil((lo - turn) / (2 * Math.PI)) <= (hi - turn) / (2 * Math.PI);
  const min = turnInside(-Math.PI / 2) ? 0 : Math.min(needlePosition(lo), needlePosition(hi));
  const max = turnInside(Math.PI / 2) ? 1 : Math.max(needlePosition(lo), needlePosition(hi));
  return max >= needle.green && min <= needle.green + REACTOR_ZONE;
}

function settle(heat: number, cool: number, random: () => number): ReactorState {
  return { kind: 'calm', heat, cool, next: Math.ceil((REACTOR_REST_SECONDS + random() * 60) * TICK_RATE) };
}

/** The creature calms at once, and stays cool for a while. */
export const calmReactor = (random: () => number): ReactorState => settle(0, REACTOR_COOL_TICKS, random);

/** The creature wakes hot, with its items on their spots. */
function wake(heat: number, places: BaseRewards): ReactorState {
  return {
    kind: 'hot', heat: Math.max(HEAT_START, heat), game: null,
    items: { boron: { kind: 'floor', at: places.boron }, reagent: { kind: 'floor', at: places.reagent }, sample: null },
  };
}

/** Something shakes the creature: calm, it wakes hot at once; hot, it gains `heat`, short of overheating by it alone. */
export function agitateReactor(
  state: ReactorState, places: BaseRewards, heat: number,
): { readonly state: ReactorState; readonly event: 'hot' | null } {
  if (state.kind === 'calm') return { state: wake(state.heat, places), event: 'hot' };
  return { state: { ...state, heat: Math.min(HEAT_MAX - 1, state.heat + heat) }, event: null };
}

export type ReactorPress = 'hit' | 'miss' | 'sample' | 'stable';

export function pressReactor(
  state: ReactorState, player: number, random: () => number,
): { readonly state: ReactorState; readonly result: ReactorPress | null } {
  if (state.kind !== 'hot' || state.game?.player !== player || state.game.pressed) return { state, result: null };
  const { game } = state;
  const hit = reactorPressHits(game, state.heat);
  const hits = game.hits + Number(hit);
  if (hits < REACTOR_HITS) {
    return {
      state: { ...state, heat: hit ? state.heat : Math.min(99, state.heat + HEAT_MISS), game: { ...game, hits, green: greenZone(random), pressed: true } },
      result: hit ? 'hit' : 'miss',
    };
  }
  if (game.station === 'core') return { state: calmReactor(random), result: 'stable' };
  return {
    state: {
      ...state, heat: Math.max(5, state.heat - 25), game: null,
      items: { ...state.items, reagent: null, sample: { kind: 'carried', by: player } },
    },
    result: 'sample',
  };
}

export function stepReactor(
  state: ReactorState, places: BaseRewards, keepGame: boolean, random: () => number,
): { readonly state: ReactorState; readonly event: 'hot' | 'overheated' | null } {
  if (state.kind === 'calm') {
    if (state.next > 1) {
      return { state: { ...state, next: state.next - 1, cool: Math.max(0, state.cool - 1), heat: Math.max(0, state.heat - HEAT_COOL_PER_SECOND / TICK_RATE) }, event: null };
    }
    return { state: wake(state.heat, places), event: 'hot' };
  }
  const game = keepGame ? state.game : null;
  const heat = state.heat + HEAT_RISE_PER_SECOND * (game ? HEAT_PLAY_SHARE : 1) / TICK_RATE;
  if (heat >= HEAT_MAX) return { state: settle(HEAT_AFTER_LOSS, 0, random), event: 'overheated' };
  if (!game) return { state: { ...state, heat, game: null }, event: null };
  const elapsed = game.elapsed + 1;
  const phase = elapsed / TICK_RATE * angularRate(heat, game.hits);
  return { state: { ...state, heat, game: { ...game, elapsed, phase, pressed: false } }, event: null };
}

/* Tuning: the disasters' countdowns run this many times faster while the being is hot, from the heat it wakes at to the limit. */
export const DISASTER_PACE_AT_WAKE = 1.5;
export const DISASTER_PACE_AT_LIMIT = 3;

/** How much faster the base's disaster countdowns run now. 1 while the being sleeps, also while its heat falls after a loss. */
export function disasterPace(view: ReactorView): number {
  if (view.kind !== 'hot') return 1;
  const share = clamp((view.heat - HEAT_START) / (HEAT_MAX - HEAT_START), 0, 1);
  return lerp(DISASTER_PACE_AT_WAKE, DISASTER_PACE_AT_LIMIT, share);
}
