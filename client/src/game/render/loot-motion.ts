/**
 * Motion of the loot bags, pure so the tests run under node:test without three.js. A bag's gun and pouch rise and sink
 * a little, and the lime ring on the floor pulses; every value is a function of the client clock, never of frame time.
 */

export const LOOT_BOB_UNITS = 1.5; // tuning value, how far a bag rises above the floor and sinks back
export const LOOT_BOB_PERIOD_S = 2.8; // tuning value, one slow rise and fall
export const LOOT_RING_PERIOD_S = 2.2; // tuning value, one pulse of the floor ring

const TAU = Math.PI * 2;

/** A bag's fixed turn on the floor, from its id, so every client lays it the same way. */
export function lootYaw(id: number): number {
  return ((Math.imul(id, 0x9e3779b1) >>> 0) / 0x100000000) * TAU;
}

/** How far the gun and pouch of a bag are lifted, from 0 (on the floor) to LOOT_BOB_UNITS. Bags bob out of step. */
export function lootBobUnits(elapsedS: number, id: number): number {
  const phase = lootYaw(id);
  return LOOT_BOB_UNITS * 0.5 * (1 + Math.sin((TAU * elapsedS) / LOOT_BOB_PERIOD_S + phase));
}

/** The floor ring's pulse, from 0 (faintest) to 1 (brightest). Every bag pulses together. */
export function lootRingPulse(elapsedS: number): number {
  return 0.5 * (1 + Math.sin((TAU * elapsedS) / LOOT_RING_PERIOD_S));
}
