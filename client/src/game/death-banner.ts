import { DEATH_BANNER_SECONDS } from '@calindra-strike/shared';

/** How long the "eliminado" banner stays up when the server does not say (ms). It then fades so it does not sit over the spectator view. */
export const DEATH_BANNER_MS = DEATH_BANNER_SECONDS * 1000;

/**
 * True once the death banner has been up for `bannerMs` (the server's `MatchInfo.deathBannerMs`) with nothing to count down to.
 * `diedAt` is 0 when the player is alive (no banner to fade). While a respawn countdown is shown the banner stays until the player is back.
 * Pure, so it runs under node:test; the HUD update calls it every frame while dead.
 */
export function deathBannerFaded(diedAt: number, now: number, bannerMs: number, respawnCountdown: boolean): boolean {
  return diedAt > 0 && !respawnCountdown && now - diedAt >= bannerMs;
}
