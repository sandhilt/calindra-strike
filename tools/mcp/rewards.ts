import {
  BOON_REACH_UNITS, BUFF_KINDS, CACHE_REACH_UNITS, LOCKER_REACH_UNITS, REACTOR_HITS, REACTOR_ITEMS,
  REACTOR_ITEM_REACH_UNITS, REACTOR_REACH_UNITS, REACTOR_ZONE, USE_HEIGHT_UNITS,
  canUseRewards, carries, needlePosition, readRewards, rewardChoice, ticksToSeconds, weaponDef,
  type BaseRewards, type BuffKind, type MapDef, type PlayerState, type ReactorItem, type ReactorNeedle,
  type ReactorStation, type RewardChoice, type RewardRows, type RewardState, type RewardUser,
} from '../../shared/src/index.ts';

/**
 * What an agent reads about the base's rewards (get_state `base.rewards`), built from the snapshot's `rw` rows with the
 * same shared rules the server and client use. Only what a person in the same place could see or hear: USE places within
 * reach, the agent's own active buffs and carried reactor items, the reactor heat and (only for the operator) the needle.
 * Empty parts are omitted; null when nothing is present.
 */

export type RewardPlace =
  | { readonly kind: 'locker'; readonly distance: number; readonly weapon: string }
  | { readonly kind: 'cache'; readonly distance: number; readonly reward: string }
  | { readonly kind: 'boon'; readonly distance: number; readonly reward: string }
  | { readonly kind: 'item'; readonly distance: number; readonly item: ReactorItem }
  | { readonly kind: 'station'; readonly distance: number; readonly station: ReactorStation; readonly action: 'start' | 'press' };

export interface RewardsView {
  readonly places?: readonly RewardPlace[];
  readonly buffs?: Partial<Readonly<Record<BuffKind, number>>>;
  readonly carried?: readonly ReactorItem[];
  readonly reactor?: {
    readonly state: 'calm' | 'hot';
    readonly heat: number;
    readonly needle?: {
      readonly station: ReactorStation;
      readonly position: number;
      readonly green: { readonly start: number; readonly end: number };
      readonly hits: number;
      readonly hitsNeeded: number;
    };
  };
}

const roundTenth = (v: number): number => Math.round(v * 10) / 10;
const roundThousandth = (v: number): number => Math.round(v * 1000) / 1000;

function rewardUser(self: PlayerState, selfId: number, zombie: boolean): RewardUser {
  return {
    id: selfId,
    x: self.x,
    y: self.y,
    z: self.z,
    alive: self.health > 0,
    zombie,
    onFoot: !self.dropping && !self.fallen,
  };
}

/** Places USE would answer for this player right now, sorted nearest first with `rewardChoice`'s tie-break order. */
function placesInReach(places: BaseRewards, state: RewardState, user: RewardUser): RewardPlace[] {
  if (!canUseRewards(user)) return [];
  const found: { place: RewardPlace; exact: number }[] = [];
  const add = (at: { x: number; y: number; z: number }, reach: number, build: (distance: number) => RewardPlace): void => {
    if (Math.abs(user.y - at.y) >= USE_HEIGHT_UNITS) return;
    const exact = Math.hypot(user.x - at.x, user.z - at.z);
    if (exact >= reach) return;
    found.push({ place: build(Math.round(exact)), exact });
  };
  for (const [index, locker] of places.lockers.entries()) {
    if (state.lockers[index] !== 0 || (!state.active && !locker.barracks)) continue;
    add(locker.at, LOCKER_REACH_UNITS, (distance) => ({ kind: 'locker', distance, weapon: weaponDef(locker.weapon).name }));
  }
  for (const [index, cache] of places.caches.entries()) {
    if (state.caches[index] !== 0 || (!state.active && cache.kind !== 'kit')) continue;
    add(cache.at, CACHE_REACH_UNITS, (distance) => ({ kind: 'cache', distance, reward: cache.kind }));
  }
  if (!state.active) return found.sort((a, b) => a.exact - b.exact).map((entry) => entry.place);
  if (state.boon) {
    const { kind, nook } = state.boon;
    add(places.nooks[nook], BOON_REACH_UNITS, (distance) => ({ kind: 'boon', distance, reward: kind }));
  }
  const { reactor } = state;
  if (reactor.kind !== 'hot') return found.sort((a, b) => a.exact - b.exact).map((entry) => entry.place);
  for (const item of REACTOR_ITEMS) {
    const holding = reactor.items[item];
    if (holding?.kind === 'floor') add(holding.at, REACTOR_ITEM_REACH_UNITS, (distance) => ({ kind: 'item', distance, item }));
  }
  const { game, items } = reactor;
  if (game) {
    if (game.player === user.id) {
      const { station } = game;
      add(places[station], REACTOR_REACH_UNITS, (distance) => ({ kind: 'station', distance, station, action: 'press' }));
    }
  } else if (!items.sample && carries(items.reagent, user.id)) {
    add(places.tank, REACTOR_REACH_UNITS, (distance) => ({ kind: 'station', distance, station: 'tank', action: 'start' }));
  } else if (state.coreReady) {
    add(places.core, REACTOR_REACH_UNITS, (distance) => ({ kind: 'station', distance, station: 'core', action: 'start' }));
  }
  return found.sort((a, b) => a.exact - b.exact).map((entry) => entry.place);
}

/** The active reactor needle this player is operating, or null. */
export function reactorNeedleFor(map: MapDef, rows: RewardRows | undefined, selfId: number): ReactorNeedle | null {
  if (!map.rewards || !rows) return null;
  const { reactor } = readRewards(rows, map.rewards);
  return reactor.kind === 'hot' && reactor.game?.player === selfId ? reactor.game : null;
}

/** Whether the needle currently sits inside the visible green band. */
export function needleInGreen(needle: ReactorNeedle): boolean {
  const pos = needlePosition(needle.phase);
  return pos >= needle.green && pos <= needle.green + REACTOR_ZONE;
}

/** What a fresh USE press on a reward place would do for this player right now, or null. */
export function rewardChoiceFor(
  map: MapDef,
  rows: RewardRows | undefined,
  self: PlayerState,
  selfId: number,
  zombie: boolean,
): RewardChoice | null {
  if (!map.rewards || !rows) return null;
  return rewardChoice(map.rewards, readRewards(rows, map.rewards), rewardUser(self, selfId, zombie));
}

export function describeRewards(
  map: MapDef,
  rows: RewardRows | undefined,
  self: PlayerState | null,
  selfId: number,
  zombie: boolean,
): RewardsView | null {
  if (!rows || !map.rewards) return null;
  const state = readRewards(rows, map.rewards);
  const places = self ? placesInReach(map.rewards, state, rewardUser(self, selfId, zombie)) : [];
  const buffs: Partial<Record<BuffKind, number>> = {};
  if (self) {
    const own = state.buffs.find((entry) => entry.id === selfId);
    if (own) {
      for (const kind of BUFF_KINDS) {
        if (own.time[kind] > 0) buffs[kind] = roundTenth(ticksToSeconds(own.time[kind]));
      }
    }
  }
  const carried = self && state.reactor.kind === 'hot'
    ? REACTOR_ITEMS.filter((item) => carries(state.reactor.items[item], selfId))
    : [];
  const game = self && state.reactor.kind === 'hot' && state.reactor.game?.player === selfId
    ? state.reactor.game
    : null;
  const hasReactor = state.reactor.kind === 'hot' || state.reactor.heat > 0;
  const hasBuffs = Object.keys(buffs).length > 0;
  if (!places.length && !hasBuffs && !carried.length && !hasReactor) return null;
  return {
    ...(places.length ? { places } : {}),
    ...(hasBuffs ? { buffs } : {}),
    ...(carried.length ? { carried } : {}),
    ...(hasReactor
      ? {
          reactor: {
            state: state.reactor.kind,
            heat: roundTenth(state.reactor.heat),
            ...(game
              ? {
                  needle: {
                    station: game.station,
                    position: roundThousandth(needlePosition(game.phase)),
                    green: {
                      start: roundThousandth(game.green),
                      end: roundThousandth(game.green + REACTOR_ZONE),
                    },
                    hits: game.hits,
                    hitsNeeded: REACTOR_HITS,
                  },
                }
              : {}),
          },
        }
      : {}),
  };
}
