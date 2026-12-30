import {
  BUFF_KINDS, REACTOR_HITS, REACTOR_ITEMS, REACTOR_ZONE,
  carries, needlePosition, readRewards, rewardChoice, ticksToSeconds, weaponDef,
  type BuffKind, type MapDef, type PlayerState, type ReactorItem, type ReactorNeedle,
  type ReactorStation, type RewardChoice, type RewardRows, type RewardUser,
} from '../../shared/src/index.ts';

/**
 * What an agent reads about the base's rewards (get_state `base.rewards`), built from the snapshot's `rw` rows with the
 * same shared rules the server and client use. Only what a person in the same place could see or hear: the one place USE
 * would answer (`use`), the agent's own active buffs and carried reactor items, the reactor heat and (only for the
 * operator) the needle. Empty parts are omitted; null when nothing is present.
 */

/** The reward place a USE press would answer, in the words an agent reads: where it is and what the press does there. */
export interface RewardUse {
  readonly place: string;
  readonly answer: string;
  /** Horizontal distance from the player to the place. */
  readonly distance: number;
}

export interface RewardsView {
  readonly use?: { readonly place: string; readonly answer: string; readonly distance: number };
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

const STATION_NAME: Readonly<Record<ReactorStation, string>> = { tank: 'tanque do reator', core: 'núcleo do reator' };

const SANDBOX_PLACE = 'console do Escalonador';

/** The words for what a reward USE press does: the place, named as the game names it. */
export function rewardUseOf(choice: RewardChoice): RewardUse {
  const { answer, distance } = choice;
  switch (answer.kind) {
    case 'arm': return { place: `armário de ${weaponDef(answer.weapon).name}`, answer: 'arm', distance };
    case 'cache': return { place: `cache de ${answer.reward}`, answer: 'cache', distance };
    case 'boon': return { place: `achado (${answer.reward})`, answer: 'boon', distance };
    case 'take': return { place: `peça do reator (${answer.item})`, answer: 'take', distance };
    case 'start':
    case 'press': return { place: STATION_NAME[answer.station], answer: answer.kind, distance };
    case 'sandbox-start': return { place: SANDBOX_PLACE, answer: 'start', distance };
    case 'sandbox-press': return { place: SANDBOX_PLACE, answer: 'press', distance };
  }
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
    ill: self.coughing,
  };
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
  const choice = self ? rewardChoiceFor(map, rows, self, selfId, zombie) : null;
  const use = choice ? rewardUseOf(choice) : null;
  // Only a living survivor carries buffs, reactor items or works the needle; a zombie reads the heat and the reactor state only.
  const person = self && !zombie ? self : null;
  const buffs: Partial<Record<BuffKind, number>> = {};
  if (person) {
    const own = state.buffs.find((entry) => entry.id === selfId);
    if (own) {
      for (const kind of BUFF_KINDS) {
        if (own.time[kind] > 0) buffs[kind] = roundTenth(ticksToSeconds(own.time[kind]));
      }
    }
  }
  const hot = state.reactor.kind === 'hot' ? state.reactor : null;
  const carried = person && hot
    ? REACTOR_ITEMS.filter((item) => carries(hot.items[item], selfId))
    : [];
  const game = person && state.reactor.kind === 'hot' && state.reactor.game?.player === selfId
    ? state.reactor.game
    : null;
  const hasReactor = state.reactor.kind === 'hot' || state.reactor.heat > 0;
  const hasBuffs = Object.keys(buffs).length > 0;
  if (!use && !hasBuffs && !carried.length && !hasReactor) return null;
  return {
    ...(use ? { use: { ...use, distance: Math.round(use.distance) } } : {}),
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
