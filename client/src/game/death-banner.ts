/** How long the "eliminado" banner stays on screen after a death (ms, tuning). It then fades so it does not sit over the spectator view. */
export const DEATH_BANNER_MS = 4_000;

/**
 * True once the death banner has been up for `DEATH_BANNER_MS`. `diedAt` is 0 when the player is alive (no banner to fade).
 * Pure, so it runs under node:test; the HUD update calls it every frame while dead.
 */
export function deathBannerFaded(diedAt: number, now: number): boolean {
  return diedAt > 0 && now - diedAt >= DEATH_BANNER_MS;
}
