/**
 * Event skins for the one big centred banner. Black Friday (2) beats a lead change and a round end (1 each, the same
 * rank: lead only runs in free-for-all and TDM, round only in LMS and Gincana, so they never meet).
 */
export type EventSkin = 'black-friday' | 'lead' | 'round';

const PRIORITY: Record<EventSkin, number> = { 'black-friday': 2, lead: 1, round: 1 };

export interface EventBannerSlot<T extends { skin: EventSkin }> {
  shown: T | null;
  /** At most one banner waits behind the one on screen, so announcements never stack. */
  queued: T | null;
}

export function emptyEventSlot<T extends { skin: EventSkin }>(): EventBannerSlot<T> {
  return { shown: null, queued: null };
}

/**
 * Offers a banner to the slot. A free slot shows it. A banner of the same skin replaces the one on screen (its timer restarts).
 * Otherwise it waits, unless a more important banner already waits; the newest of equal rank wins the wait.
 */
export function offerEventBanner<T extends { skin: EventSkin }>(slot: EventBannerSlot<T>, next: T): EventBannerSlot<T> {
  if (!slot.shown) return { shown: next, queued: null };
  // The newest banner of a skin supersedes any older one of that skin, on screen or waiting.
  if (slot.shown.skin === next.skin) return { shown: next, queued: slot.queued && slot.queued.skin !== next.skin ? slot.queued : null };
  const keepWaiting = slot.queued !== null && PRIORITY[slot.queued.skin] > PRIORITY[next.skin];
  return { shown: slot.shown, queued: keepWaiting ? slot.queued : next };
}

/** Removes one skin from the slot, shown or waiting; a shown banner that goes makes way for the waiting one. */
export function dropEventBanner<T extends { skin: EventSkin }>(slot: EventBannerSlot<T>, skin: EventSkin): EventBannerSlot<T> {
  const queued = slot.queued?.skin === skin ? null : slot.queued;
  if (slot.shown?.skin !== skin) return { shown: slot.shown, queued };
  return { shown: queued, queued: null };
}

/** The banner on screen ends: the waiting one, if any, takes its place. */
export function finishEventBanner<T extends { skin: EventSkin }>(slot: EventBannerSlot<T>): EventBannerSlot<T> {
  return { shown: slot.queued, queued: null };
}
