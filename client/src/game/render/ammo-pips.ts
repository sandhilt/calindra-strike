/**
 * The ammo indicator on a gun's receiver: a row of lit pips, one for each round a magazine holds up to `AMMO_PIP_MAX`. Pure, no
 * three.js, so the rules run under the test runner; `weapons3d.ts` builds the pips and `showAmmoPips` lights them.
 */

/** Most pips one indicator shows. A bigger magazine shares these pips out, so a pip stands for several rounds. Tuning value. */
export const AMMO_PIP_MAX = 10;

/** Width of the dark track the pips sit in, across the gun (model units). Tuning value. */
export const AMMO_PIP_WIDTH_UNITS = 0.5;
/** Thickness of the track and the pips into the gun, from its top face down (model units). Tuning value. */
export const AMMO_PIP_DEPTH_UNITS = 0.3;
/** Share of a pip's slot and of the track's width that a lit pip fills; the rest is the gap between pips. Tuning value. */
export const AMMO_PIP_FILL_SHARE = 0.6;

/** Pips an indicator shows for a magazine of `capacity` rounds: one per round, up to `AMMO_PIP_MAX`. */
export function ammoPipCount(capacity: number): number {
  return Math.max(0, Math.min(capacity, AMMO_PIP_MAX));
}

/**
 * Pips lit for `mag` rounds in a magazine of `capacity`, out of `count` pips. A single round left lights a pip and a full magazine
 * lights all of them; rounds past the capacity (a halved magazine that was filled before) light them all too.
 */
export function litAmmoPips(mag: number, capacity: number, count: number): number {
  if (capacity <= 0 || count <= 0) return 0;
  return Math.min(count, Math.max(0, Math.ceil((mag * count) / capacity)));
}

/** Where pip `index` of `count` sits along a row of `length`, centred on 0: its centre and its size along the row. */
export function ammoPipSpan(index: number, count: number, length: number): { centre: number; size: number } {
  const slot = length / count;
  return { centre: -length / 2 + slot * (index + 0.5), size: slot * AMMO_PIP_FILL_SHARE };
}
