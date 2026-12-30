/**
 * Event skins for the one big centred banner. The eruption (3) outranks Black Friday (2), which outranks the others (1 each).
 */
export type EventSkin = 'eruption' | 'alarm' | 'black-friday' | 'lead' | 'round' | 'express' | 'sandbox';

/** A round's result shows at once even over the volcano's banner, which can last longer than the pause and comes back after it. */
const INTERRUPTS: Partial<Record<EventSkin, EventSkin>> = { round: 'eruption' };

const PRIORITY: Record<EventSkin, number> = { eruption: 3, alarm: 2, 'black-friday': 2, lead: 1, round: 1, express: 1, sandbox: 1 };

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
 * A round's end takes the screen from the eruption, which waits. Otherwise it waits, unless a more important banner already waits; the newest of equal rank wins the wait.
 */
export function offerEventBanner<T extends { skin: EventSkin }>(slot: EventBannerSlot<T>, next: T): EventBannerSlot<T> {
  if (!slot.shown) return { shown: next, queued: null };
  // The newest banner of a skin supersedes any older one of that skin, on screen or waiting.
  if (slot.shown.skin === next.skin) return { shown: next, queued: slot.queued && slot.queued.skin !== next.skin ? slot.queued : null };
  if (INTERRUPTS[next.skin] === slot.shown.skin) return { shown: next, queued: slot.shown };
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
