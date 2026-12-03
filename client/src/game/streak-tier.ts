import type { StreakSound } from './sound-packs/types.ts';

export interface StreakTier {
  text: string;
  sound: StreakSound;
}

/**
 * Kill-streak titles and their stingers, keyed by the streak that first earns them. Each title is paired
 * with the Quake / Unreal announcer line it echoes; the sound is synthesized to match.
 */
export const STREAKS: Readonly<Record<number, StreakTier>> = {
  2: { text: 'double kill', sound: 'double' }, // Double Kill
  3: { text: 'triple kill', sound: 'triple' }, // Triple Kill
  4: { text: 'multi kill', sound: 'multi' }, // Multi Kill
  5: { text: 'rampage!', sound: 'rampage' }, // Rampage
  7: { text: 'imparável', sound: 'unstoppable' }, // Unstoppable
  10: { text: 'deus da forja', sound: 'godlike' }, // Godlike
};

const TIER_STARTS = Object.keys(STREAKS).map(Number).toSorted((a, b) => b - a);

/** The tier a streak plays: the highest one reached, so every kill from the second on is announced and no streak goes quiet between tiers. */
export function streakTierOf(streak: number): StreakTier | undefined {
  const start = TIER_STARTS.find((from) => streak >= from);
  return start === undefined ? undefined : STREAKS[start];
}
