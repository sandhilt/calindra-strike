import type { StreakSound } from './sound-packs/types.ts';

export interface StreakTier {
  text: string;
  sound: StreakSound;
}

/**
 * Kill-streak titles and their stingers, keyed by the streak that first earns them. Each title up to the
 * god of the forge is paired with the Quake / Unreal announcer line it echoes; the ones past it are forge titles
 * of their own, so a long streak keeps getting new words. The sound is synthesized to match.
 */
export const STREAKS: Readonly<Record<number, StreakTier>> = {
  2: { text: 'double kill', sound: 'double' }, // Double Kill
  3: { text: 'triple kill', sound: 'triple' }, // Triple Kill
  4: { text: 'multi kill', sound: 'multi' }, // Multi Kill
  5: { text: 'rampage!', sound: 'rampage' }, // Rampage
  7: { text: 'imparável', sound: 'unstoppable' }, // Unstoppable
  10: { text: 'deus da forja', sound: 'godlike' }, // Godlike
  12: { text: 'ferro em brasa', sound: 'glowing' },
  15: { text: 'mestre ferreiro', sound: 'smith' },
  20: { text: 'lenda da bigorna', sound: 'legend' },
  30: { text: 'fúria do vulcão', sound: 'volcano' },
};

const TIER_STARTS = Object.keys(STREAKS).map(Number).toSorted((a, b) => b - a);

/** The tier a streak plays: the highest one reached, so every kill from the second on is announced and no streak goes quiet between tiers. */
export function streakTierOf(streak: number): StreakTier | undefined {
  const start = TIER_STARTS.find((from) => streak >= from);
  return start === undefined ? undefined : STREAKS[start];
}
