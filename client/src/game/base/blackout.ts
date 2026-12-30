/**
 * The lamps through a blackout. The base's emergency lamps are red and stay lit; every other light and glow drops to this
 * share of its level (the preview's 5%). Pure: the renderer multiplies its glows by the share it is given.
 */
export const EMERGENCY_LIGHT_COLOUR = '#ed252b';
export const BLACKOUT_LIGHT_SHARE = 0.05;
/** The ambient light left in a blackout: the rooms go dark, and a player next to you still reads as one (tuning value). */
export const BLACKOUT_AMBIENT_SHARE = 0.35;

/** The share of the ordinary lights and glows that stays on: all of them with the power, a twentieth in a blackout. */
export function lightShare(blackoutMs: number): number {
  return blackoutMs > 0 ? BLACKOUT_LIGHT_SHARE : 1;
}

/** Whether a map light is one of the emergency lamps, which keep their level through a blackout. */
export function isEmergencyLight(colour: string): boolean {
  return colour.toLowerCase() === EMERGENCY_LIGHT_COLOUR;
}

/** The share of the ambient light that stays on. The sun and the moon do not run on the base's power. */
export function ambientLightShare(blackoutMs: number): number {
  return blackoutMs > 0 ? BLACKOUT_AMBIENT_SHARE : 1;
}
