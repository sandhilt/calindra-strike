/**
 * Lava has no killer: the server sends a kill with `lava: 1` and `by` set to the victim (shared protocol). The feed
 * and the death panel name the burn instead of a player and a weapon.
 */
export const LAVA_FEED_VERB = 'queimou na lava';
export const LAVA_DEATH_BY = 'na lava';

export function isLavaKill(event: { readonly lava?: 1 }): boolean {
  return event.lava === 1;
}

/** The feed line of a lava death: the victim, then the burn, with no killer in front. */
export function lavaFeedLine(victim: string): string {
  return `${victim} ${LAVA_FEED_VERB}`;
}
