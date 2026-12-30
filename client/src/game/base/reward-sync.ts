import {
  needlePosition, readRewards, sandboxOccupants, REACTOR_HITS, REACTOR_ZONE, SANDBOX_HITS, SANDBOX_MISSES, SPECIMEN_NAMES, TICK_RATE,
  type BaseRewards, type RewardEvent, type RewardRows, type RewardState,
} from '@calindra-strike/shared';

/** Client-side rewards snapshot with a server-phase needle sample. */
export class RewardSync {
  private from: RewardState | null = null;
  private to: RewardState | null = null;
  private fromAt = 0;
  private toAt = 0;
  private pendingEvents: RewardEvent[] = [];

  /** Store a snapshot at `now` (ms), decoding only through the shared wire reader. */
  push(rows: RewardRows, places: BaseRewards, now: number): void {
    const view = readRewards(rows, places);
    this.from = this.to ?? view;
    this.fromAt = this.to ? this.toAt : now;
    this.to = view;
    this.toAt = now;
    if (!view.active) this.pendingEvents = [];
  }

  /** Record the reward events received since the last snapshot. */
  event(event: RewardEvent): void {
    this.pendingEvents.push(event);
  }

  /** Events received since the previous sample; sampling drains the queue. */
  takeEvents(): readonly RewardEvent[] {
    const events = this.pendingEvents;
    this.pendingEvents = [];
    return events;
  }

  /** Forget the round and map snapshots. Call when either identity changes. */
  reset(): void {
    this.from = null;
    this.to = null;
    this.fromAt = 0;
    this.toAt = 0;
    this.pendingEvents = [];
  }

  get latest(): RewardState | null { return this.to; }

  /** Blend the active reactor needle phase between server snapshots; other state holds the newest snapshot. */
  sample(now: number): RewardState | null {
    if (!this.to) return null;
    if (!this.from || this.fromAt >= this.toAt || now >= this.toAt) return this.to;
    const previous = this.from.reactor.kind === 'hot' ? this.from.reactor.game : null;
    const latestReactor = this.to.reactor;
    const current = latestReactor.kind === 'hot' ? latestReactor.game : null;
    if (!previous || !current || previous.player !== current.player || previous.station !== current.station) return this.to;
    const fraction = Math.max(0, (now - this.fromAt) / (this.toAt - this.fromAt));
    const phase = previous.phase + (current.phase - previous.phase) * fraction;
    if (latestReactor.kind !== 'hot') return this.to;
    return { ...this.to, reactor: { ...latestReactor, game: { ...current, phase } } };
  }
}

/**
 * What the viewer sees of the rewards: their buffs in whole remaining seconds (rounded up, so an active buff never shows
 * zero), the reactor's heat while hot, the items they carry, and the needle or the Escalonador's counts only while they
 * play. Empty at rest.
 */
export function rewardHud(state: RewardState | null, viewer: number): RewardHudData {
  if (!state?.active) return { buffs: [], dog: null, heat: null, carrying: [], needle: null, scheduler: null };
  const buffs = state.buffs.find((entry) => entry.id === viewer)?.time;
  const activeBuffs = buffs ? (Object.entries(buffs) as [keyof typeof buffs, number][])
    .filter(([, ticks]) => ticks > 0)
    .map(([kind, ticks]) => ({ kind, seconds: Math.ceil(ticks / TICK_RATE) })) : [];
  const ownDog = state.dogs.find((dog) => dog.owner === viewer && dog.left > 0);
  const dog = ownDog ? Math.ceil(ownDog.left / TICK_RATE) : null;
  const carrying = state.reactor.kind === 'hot'
    ? (Object.entries(state.reactor.items) as [keyof typeof state.reactor.items, (typeof state.reactor.items)[keyof typeof state.reactor.items]][])
      .filter(([, holding]) => holding?.kind === 'carried' && holding.by === viewer)
      .map(([item]) => item)
    : [];
  const game = state.reactor.kind === 'hot' ? state.reactor.game : null;
  const needle = game?.player === viewer
    ? { at: needlePosition(game.phase), green: game.green, zone: REACTOR_ZONE, hits: game.hits, needed: REACTOR_HITS }
    : null;
  const { sandbox } = state;
  // Which creature sleeps in the tube under the lamp; whether it is the one stirring is for the eyes, in the room.
  const scheduler = sandbox.kind === 'game' && sandbox.player === viewer
    ? {
        creature: SPECIMEN_NAMES[sandboxOccupants(state.specimen)[sandbox.lamp]],
        hits: sandbox.hits, needed: SANDBOX_HITS, misses: sandbox.misses, allowed: SANDBOX_MISSES,
      }
    : null;
  return { buffs: activeBuffs, dog, heat: state.reactor.kind === 'hot' ? state.reactor.heat : null, carrying, needle, scheduler };
}

export interface SchedulerHud {
  /** The creature of the tube under the lamp. */
  readonly creature: string;
  readonly hits: number;
  readonly needed: number;
  readonly misses: number;
  readonly allowed: number;
}

export interface RewardNeedleHud {
  /** Where the needle points, 0 to 1 along the bar. */
  readonly at: number;
  /** Where the green zone starts, 0 to 1 along the bar, and how wide it is. */
  readonly green: number;
  readonly zone: number;
  readonly hits: number;
  readonly needed: number;
}

export interface RewardHudData {
  readonly buffs: readonly { readonly kind: 'ammo' | 'immune' | 'vest' | 'pace'; readonly seconds: number }[];
  /** Seconds the viewer's own dog stays with them, or null without one. */
  readonly dog: number | null;
  readonly heat: number | null;
  readonly carrying: readonly ('boron' | 'reagent' | 'sample')[];
  readonly needle: RewardNeedleHud | null;
  readonly scheduler: SchedulerHud | null;
}
