/** What a bullet needs to know about a player to decide it can touch them. */
export interface Untouchability {
  readonly dropping: boolean;
  /** `PlayerState.protect`: ticks of landing protection left. */
  readonly protect: number;
  /** Down with the infection, about to rise as a zombie: out of the fight for both sides. */
  readonly fallen?: boolean;
}

/**
 * A player no bullet can hurt right now: gliding, under landing protection, fallen to the infection, or inside a lift cab. `inCab` is an argument
 * because only the caller knows the map and the clock. The one definition: the server's shot filter, its lag
 * compensation history and the bots (server brain, MCP pilot, dev bots) all read it, so nobody aims at what cannot be hit.
 */
export function isUntouchable(s: Untouchability, inCab: boolean): boolean {
  return s.dropping || s.protect > 0 || inCab || s.fallen === true;
}
