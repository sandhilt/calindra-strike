import { readRewards, TICK_RATE, type BaseRewards, type RewardEvent, type RewardRows, type RewardState } from '@calindra-strike/shared';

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

/** Buffs are displayed as whole remaining seconds, rounded up to avoid showing zero while active. */
export function rewardHud(state: RewardState | null, viewer: number): RewardHudData {
  if (!state?.active) return { buffs: [], heat: null, carrying: [] };
  const buffs = state.buffs.find((entry) => entry.id === viewer)?.time;
  const activeBuffs = buffs ? (Object.entries(buffs) as [keyof typeof buffs, number][])
    .filter(([, ticks]) => ticks > 0)
    .map(([kind, ticks]) => ({ kind, seconds: Math.ceil(ticks / TICK_RATE) })) : [];
  const carrying = state.reactor.kind === 'hot'
    ? (Object.entries(state.reactor.items) as [keyof typeof state.reactor.items, (typeof state.reactor.items)[keyof typeof state.reactor.items]][])
      .filter(([, holding]) => holding?.kind === 'carried' && holding.by === viewer)
      .map(([item]) => item)
    : [];
  return { buffs: activeBuffs, heat: state.reactor.kind === 'hot' ? state.reactor.heat : null, carrying };
}

export interface RewardHudData {
  readonly buffs: readonly { readonly kind: 'ammo' | 'immune' | 'vest' | 'pace'; readonly seconds: number }[];
  readonly heat: number | null;
  readonly carrying: readonly ('boron' | 'reagent' | 'sample')[];
}
