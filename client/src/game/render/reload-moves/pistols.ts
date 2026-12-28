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

/** Faísca P9: a sharp wrist flick to the outside throws the empty magazine clear sideways, the thumb drops the slide. */
const faisca: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.3, gun: { roll: 0.36 } }),
    key({ phase: 'out', at: 0.35, old: { x: 0, y: 0, z: 0, rz: 0 } }),
    key({ phase: 'out', at: 0.5, gun: { roll: 0.16 }, old: { x: -4.5, rz: 0.9 } }),
    key({ phase: 'out', at: 0.59, gun: { roll: 0.02 }, old: { x: -9, y: -1.5, rz: 1.7 } }),
    key({ phase: 'in', at: 0.12, gun: { roll: 0 } }),
    key({ phase: 'bolt', at: 0.3, gun: { pitch: 0.05 } }),
  ],
};

/** Skuld G18: the gun lies on its side, the long magazine comes out and goes back in along the side, the slide goes on its side. */
const skuld: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.22, gun: { roll: 0.9, side: 0 } }),
    key({ phase: 'in', at: 0.2, gun: { roll: 0.9, side: 0 } }),
    key({ phase: 'bolt', at: 0.3, gun: { roll: 1.45, side: 4 } }),
    key({ phase: 'bolt', at: 0.95, gun: { roll: 0, side: 0 } }),
  ],
};

/** Sindri P2: up close to the face with the muzzle to the sky, the magazine drops, racked over the top, a short press check. */
const sindri: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.2, gun: { pitch: 1.05, toward: 3, up: -1, side: 3 } }),
    key({ phase: 'in', at: 0.9, gun: { pitch: 1.05, toward: 3, up: -1, side: 3 } }),
    key({ phase: 'bolt', at: 0.55, gun: { pitch: -0.4, toward: 1, up: -1 } }),
    key({ phase: 'bolt', at: 0.8, gun: { pitch: -0.5, toward: 0, up: -1.5 } }),
    key({ phase: 'bolt', at: 0.92, gun: { pitch: 0, toward: 0, up: 0 } }),
  ],
};

/** Gungnir .50: the weight sags the gun, the palm slams the magazine home twice so the muzzle jumps, a slow heavy rack. */
const gungnir: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.1, gun: { pitch: -0.1, up: -2.5 } }),
    key({ phase: 'in', at: 0.7, gun: { pitch: -0.1, up: -2.5 } }),
    key({ phase: 'in', at: 0.74, gun: { pitch: 0.09, up: -2.5 } }),
    key({ phase: 'in', at: 0.8, gun: { pitch: 0.02, up: -2.5 } }),
    key({ phase: 'in', at: 0.85, gun: { pitch: 0.07, up: -2.5 } }),
    key({ phase: 'bolt', at: 0.5, gun: { pitch: -0.1, up: -1 } }),
    key({ phase: 'bolt', at: 0.9, gun: { pitch: 0, up: 0 } }),
  ],
};

/** Huginn 5-7: the gun turns upside down, the empty is pulled out upwards, the fresh one drops in from above, it turns over on the slide. */
const huginn: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.4, gun: { roll: 2.3, up: -2 } }),
    key({ phase: 'bolt', at: 0.4, gun: { roll: 2.3, up: -2 } }),
    key({ phase: 'bolt', at: 0.9, gun: { roll: 0, up: 0 } }),
  ],
};

/**
 * Corvos: one gun at a time. `pairCursor` gives each gun its own exchange in turn. The gun being loaded tips its muzzle up and
 * turns its grip toward the middle of the view, so the empty drops out downwards. Its own grip hand takes the fresh magazine from
 * below (the glove is held under it, `support` lowers the glove a little while the magazine rises into the well) and then goes
 * back to the grip. The other gun waits at rest, and both slides close together in the bolt phase.
 */
const corvos: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.2, gun: { pitch: 1.1, roll: -0.6, side: 6, toward: 2 } }),
    key({ phase: 'out', at: 0.35, old: { y: 0 } }),
    key({ phase: 'out', at: 0.59, old: { y: -8 } }),
    key({ phase: 'out', at: 0.99, old: { y: -8 } }),
    key({ phase: 'in', at: 0, support: { y: -4 } }),
    key({ phase: 'in', at: 0.75, support: { y: -4 } }),
    key({ phase: 'in', at: 0.9, gun: { pitch: 1.1, roll: -0.6, side: 6, toward: 2 }, support: { y: 0 } }),
    key({ phase: 'in', at: 1, gun: { pitch: 0, roll: 0, side: 0, toward: 0 } }),
  ],
};

/** Draupnir .44: muzzle up and a slap on the ejector rod dumps the cases, muzzle down for the rounds, the wrist flicks it shut. */
const draupnir: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.2, gun: { pitch: 1.25, up: 3, side: -2 } }),
    key({ phase: 'out', at: 0.44, gun: { pitch: 1.25, up: 3, side: -2 } }),
    key({ phase: 'out', at: 0.47, gun: { pitch: 1.05, up: 3, side: -2 } }),
    key({ phase: 'out', at: 0.53, gun: { pitch: 1.3, up: 3, side: -2 } }),
    key({ phase: 'out', at: 0.62, gun: { pitch: 0.4, up: 2, side: -1 } }),
    key({ phase: 'in', at: 0.2, gun: { pitch: -0.25, up: 1, side: 0 } }),
    key({ phase: 'in', at: 0.7, gun: { pitch: -0.25, up: 1, side: 0 } }),
    key({ phase: 'bolt', at: 0.3, gun: { pitch: 0, roll: 0.25, up: 0 } }),
    key({ phase: 'bolt', at: 0.6, gun: { pitch: 0, roll: 0, up: 0 } }),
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
