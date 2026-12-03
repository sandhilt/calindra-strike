/**
 * The round clock's seconds, or null when it would show the same whole second as the total clock.
 * The HUD then shows the total alone. The last round is capped at the match end, so its two clocks always match.
 * Pure, so it runs under node:test; the HUD calls it once a frame.
 */
export function roundClockSeconds(roundEndsAt: number, matchEndsAt: number, now: number): number | null {
  const roundLeft = Math.ceil((roundEndsAt - now) / 1000);
  const totalLeft = Math.ceil((matchEndsAt - now) / 1000);
  if (roundLeft === totalLeft) return null;
  return Math.max(0, roundLeft);
}
