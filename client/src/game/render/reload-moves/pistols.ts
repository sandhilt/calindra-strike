import type { MoveKey, MovesTrack } from '../reload-track.ts';

/**
 * Sidearm choreography, keyed by reload style. Look only: the reload time, the cues and every rule stay as `reload-style.ts` and
 * `reload-anim.ts` have them. Gun angles are radians, lengths model units (see `reload-track.ts`).
 *
 * Each track says what makes its gun's reload its own: the Faísca flicks the old magazine out to the side, the Skuld lies on its
 * side, the Sindri comes up to the face muzzle to the sky, the Gungnir sags under its weight, the Huginn turns over, the Corvos
 * feed one gun after the other, the Draupnir dumps its cases from the muzzle up.
 */

const key = (k: MoveKey): MoveKey => k;
/** Where the out phase releases the empty, so the old magazine's keys start there. */
const RELOAD_CUE_AT_OUT = 0.35;

/** Faísca P9: a sharp wrist flick to the outside throws the empty magazine clear sideways, the thumb drops the slide. */
const faisca: MovesTrack = {
  keys: [
    // Turned a little to the middle, so the well faces the hand that brings the magazine and the forearms stay apart.
    key({ phase: 'out', at: 0.3, gun: { roll: 0.36, yaw: -0.7, pitch: 0.4, side: 8 } }),
    key({ phase: 'out', at: 0.35, old: { x: 0, y: 0, z: 0, rz: 0 } }),
    key({ phase: 'out', at: 0.5, gun: { roll: 0.16 }, old: { x: -4.5, rz: 0.9 } }),
    key({ phase: 'out', at: 0.59, gun: { roll: 0.02 }, old: { x: -9, y: -1.5, rz: 1.7 } }),
    key({ phase: 'out', at: 0.75, gun: { roll: -0.6, yaw: -0.7, pitch: 0.4, side: 8 } }),
    key({ phase: 'in', at: 0.85, gun: { roll: -0.6 } }),
    key({ phase: 'bolt', at: 0.3, gun: { pitch: 0.05 } }),
    key({ phase: 'bolt', at: 0.4, gun: { roll: -0.36, yaw: -0.7, side: 8 } }),
    key({ phase: 'bolt', at: 0.9, gun: { roll: 0, yaw: 0, side: 0 } }),
  ],
};

/**
 * Skuld G18: the gun comes up side on, muzzle to the middle, so the long magazine hangs in full view while the hand pulls it
 * straight down and pushes the fresh one up. It rolls on its side for the slide.
 */
const skuld: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.8, spare: { y: -2.5, rz: 0.35 } }),
    key({ phase: 'in', at: 0.45, spare: { y: 0, rz: 0 } }),
    key({ phase: 'out', at: 0.22, gun: { pitch: 0.1, yaw: 0.35, side: 4, up: 4, toward: 4 } }),
    key({ phase: 'in', at: 0.85, gun: { pitch: 0.1, yaw: 0.35, roll: 0, side: 4, up: 4, toward: 4 } }),
    key({ phase: 'bolt', at: 0.3, gun: { pitch: 0, yaw: 0, roll: 1.3, side: 5, up: 3, toward: 3 } }),
    key({ phase: 'bolt', at: 0.95, gun: { pitch: 0, yaw: 0, roll: 0, side: 0, up: 0, toward: 0 } }),
  ],
};

/**
 * Sindri P2: the gun rolls flat with the well toward the middle of the view, the magazine goes in sideways from there, then it
 * stands up with the muzzle high and is racked over the top.
 */
const sindri: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.75, spare: { x: 3.5, rz: -0.7 } }),
    key({ phase: 'in', at: 0.5, spare: { x: 0, rz: 0 } }),
    key({ phase: 'out', at: 0.2, gun: { roll: -0.85, pitch: 0.35, yaw: -0.15, side: 4, up: 3, toward: 3 } }),
    key({ phase: 'in', at: 0.85, gun: { roll: -0.85, pitch: 0.35, yaw: -0.15, side: 4, up: 3, toward: 3 } }),
    key({ phase: 'bolt', at: 0.35, gun: { roll: 0, pitch: 0.55, yaw: 0, side: 4, up: 2, toward: 3 } }),
    key({ phase: 'bolt', at: 0.7, gun: { roll: 0, pitch: 0.55, yaw: 0, side: 4, up: 2, toward: 3 } }),
    key({ phase: 'bolt', at: 0.95, gun: { roll: 0, pitch: 0, yaw: 0, side: 0, up: 0, toward: 0 } }),
  ],
};

/** Gungnir .50: the weight sags the gun, the palm slams the magazine home twice so the muzzle jumps, a slow heavy rack. */
const gungnir: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.1, gun: { pitch: -0.1, up: -2.5 } }),
    // Carried toward the middle, so the magazine hand reaches it without its forearm crossing the other.
    key({ phase: 'out', at: 0.3, gun: { roll: -0.3, yaw: -0.5, side: 6 } }),
    key({ phase: 'bolt', at: 0.4, gun: { roll: -0.3, yaw: -0.5, side: 6 } }),
    key({ phase: 'bolt', at: 0.9, gun: { roll: 0, yaw: 0, side: 0 } }),
    key({ phase: 'in', at: 0.7, gun: { pitch: -0.1, up: -2.5 } }),
    key({ phase: 'in', at: 0.74, gun: { pitch: 0.09, up: -2.5 } }),
    key({ phase: 'in', at: 0.8, gun: { pitch: 0.02, up: -2.5 } }),
    key({ phase: 'in', at: 0.85, gun: { pitch: 0.07, up: -2.5 } }),
    key({ phase: 'bolt', at: 0.5, gun: { pitch: -0.1, up: -1 } }),
    key({ phase: 'bolt', at: 0.9, gun: { pitch: 0, up: 0 } }),
  ],
};

/** Huginn 5-7: the gun is turned over to the middle, the empty is pulled out sideways, the fresh one goes in from there, it turns back on the slide. */
const huginn: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.4, gun: { roll: -0.6, yaw: -0.2, side: 6, up: 2 } }),
    key({ phase: 'bolt', at: 0.4, gun: { roll: -0.6, yaw: -0.2, side: 6, up: 2 } }),
    key({ phase: 'bolt', at: 0.9, gun: { roll: 0, yaw: 0, side: 0, up: 0 } }),
  ],
};

/**
 * Corvos: one gun at a time, the left one first (`pairCursor`). The gun being loaded comes to the middle of the view, muzzle a
 * little up and in, grip turned down and inward, while the other one drops out of the way. The empty falls free and the other
 * hand brings the fresh magazine up by its base, seats it and lets the slide go. `side` and `yaw` are toward the middle, so
 * each gun takes its own sign.
 */
const corvoKeys = (lane: 0 | 1): MoveKey[] => {
  const mirror = lane === 0 ? 1 : -1;
  const held = { pitch: 0.25, yaw: 0.4 * mirror, roll: 0.25, side: 6 * mirror, up: 3, toward: 4 };
  return [
    key({ phase: 'out', at: 0.25, lane, gun: held }),
    key({ phase: 'out', at: RELOAD_CUE_AT_OUT, lane, old: { y: 0 } }),
    key({ phase: 'out', at: 0.59, lane, old: { y: -8 } }),
    key({ phase: 'out', at: 0.99, lane, old: { y: -8 } }),
    key({ phase: 'bolt', at: 0.55, lane, gun: held }),
    key({ phase: 'bolt', at: 0.95, lane, gun: { pitch: 0, yaw: 0, roll: 0, side: 0, up: 0, toward: 0 } }),
  ];
};
const corvos: MovesTrack = { keys: [...corvoKeys(0), ...corvoKeys(1)] };

/**
 * Draupnir .44: muzzle up and a slap on the ejector rod drops the cases out of the open cylinder, then the muzzle dips and the gun
 * turns side on so the cylinder faces the eye while the speedloader goes in from behind, and a flick of the wrist shuts it.
 */
const draupnir: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.25, gun: { pitch: 0.9, yaw: 0.7, roll: -0.2, side: 4, up: 1.5, toward: 4 }, support: { x: -1, z: -3 } }),
    key({ phase: 'out', at: 0.45, gun: { pitch: 0.9, yaw: 0.7, roll: -0.2, side: 4, up: 1.5, toward: 4 }, support: { x: -1, z: -3 } }),
    key({ phase: 'out', at: 0.52, gun: { pitch: 0.65, yaw: 0.7, roll: -0.2, side: 4, up: 1.5, toward: 4 }, support: { x: -0.5, z: -1 } }),
    key({ phase: 'out', at: 0.6, gun: { pitch: 1.05, yaw: 0.7, roll: -0.2, side: 4, up: 1.5, toward: 4 }, support: { x: -1, z: -3 } }),
    key({ phase: 'out', at: 0.99, gun: { pitch: 0.9, yaw: 0.7, roll: -0.2, side: 4, up: 1.5, toward: 4 }, support: { x: 0, z: 0 } }),
    key({ phase: 'in', at: 0.15, gun: { pitch: -0.3, yaw: 1.05, roll: -0.25, side: 5, up: 2.5, toward: 4 } }),
    key({ phase: 'in', at: 0.95, gun: { pitch: -0.3, yaw: 1.05, roll: -0.25, side: 5, up: 2.5, toward: 4 } }),
    key({ phase: 'bolt', at: 0.12, gun: { pitch: 0, yaw: 0.8, roll: -0.7, side: 5, up: 3, toward: 3 }, support: { x: -1.5, y: -5 } }),
    key({ phase: 'bolt', at: 0.4, gun: { pitch: 0.1, yaw: 0.2, roll: 0.55, side: 3, up: 2, toward: 2 }, support: { x: -0.5, y: -3 } }),
    key({ phase: 'bolt', at: 0.8, gun: { pitch: 0, yaw: 0, roll: 0, side: 0, up: 0, toward: 0 } }),
  ],
};

export const PISTOL_MOVES: Readonly<Record<string, MovesTrack>> = {
  pistolSlideStop: faisca,
  pistolLongMag: skuld,
  pistolSlingshot: sindri,
  pistolPalmSlam: gungnir,
  pistolCrossFeed: huginn,
  pistolPair: corvos,
  cylinderCrane: draupnir,
};
