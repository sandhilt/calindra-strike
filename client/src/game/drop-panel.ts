/**
 * The altitude the free-fall panel shows, or null to hide it.
 * An elimination round revives a player into the sky while the "pronto?" weapon list (or the pause menu) is up,
 * and the HUD layer paints above those overlays, so the panel sat in front of the weapon rows. The pointer is free
 * exactly while an overlay is up, and then the panel has nothing to say: the dive is not being steered.
 * The buy menu also frees the pointer, but it docks on the left edge and the panel moves right (`.buying`), so it stays.
 * Pure, so it runs under node:test.
 */
export function dropPanelAltitude(altitudeUnits: number | null, pointerLocked: boolean, buyOpen: boolean): number | null {
  if (altitudeUnits === null) return null;
  return pointerLocked || buyOpen ? altitudeUnits : null;
}
