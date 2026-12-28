import type { MoveKey, MovesTrack } from '../reload-track.ts';

/**
 * Submachine gun choreography, keyed by reload style. Look only: the reload time, the cues and every rule stay as `reload-style.ts`
 * and `reload-anim.ts` have them. Gun angles are radians, lengths model units (see `reload-track.ts`).
 *
 * Each track says what makes its gun's reload its own: the Brokkr locks its handle back before the magazine change and slaps it
 * home after, the Loki is rolled onto its side to feed its stick magazine through the grip, the Hel is clamped to the chest and
 * fed in one hand, the Valquíria swings its magazine in from the front and racks it canted right, and the Skadi lays its long
 * magazine on top, muzzle down, and presses the new one flat.
 */

const key = (k: MoveKey): MoveKey => k;

/**
 * Brokkr SMG: the handle is held back by its catch while the arm comes down in one hard slap on it: a pause, then the handle is let
 * go and the gun jolts. Nothing is drawn back during the magazine change, which the base reload invariant keeps.
 */
const brokkr: MovesTrack = {
  keys: [
    key({ phase: 'in', at: 0.85, bolt: { pull: 0 } }),
    key({ phase: 'bolt', at: 0, bolt: { pull: 1 } }),
    key({ phase: 'bolt', at: 0.46, bolt: { pull: 1 } }),
    key({ phase: 'bolt', at: 0.56, gun: { pitch: 0.09, up: -0.6 } }),
    key({ phase: 'bolt', at: 0.68, bolt: { pull: 0 } }),
    key({ phase: 'bolt', at: 0.8, gun: { pitch: 0, up: 0 } }),
  ],
};

/**
 * Loki M10: the gun lies flat on its left side, the stick magazine is pushed in horizontally from the left of the view, and the
 * gun is stood back up once the knob, now facing sideways, has been pulled.
 */
const loki: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.35, gun: { roll: 1.48 } }),
    key({ phase: 'out', at: 0.6, spare: { y: 6 } }),
    key({ phase: 'in', at: 0.75, spare: { y: 0 } }),
    key({ phase: 'bolt', at: 0.45, gun: { roll: 1.48 } }),
    key({ phase: 'bolt', at: 0.9, gun: { roll: 0 } }),
  ],
};

/**
 * Hel TMP: the gun comes up close to the face with the muzzle to the upper left, a blind feed by one hand, and a flick of the
 * wrist that closes it; nothing is held on the bolt.
 */
const hel: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.18, gun: { toward: 4, up: 1, pitch: 0.25, yaw: 0.35 } }),
    key({ phase: 'in', at: 0.95, gun: { toward: 4, up: 1, pitch: 0.25, yaw: 0.35 } }),
    key({ phase: 'bolt', at: 0.12, gun: { roll: 0.2, toward: 4, up: 1, pitch: 0.25, yaw: 0.35 } }),
    key({ phase: 'bolt', at: 0.3, gun: { roll: 0, toward: 0, up: 0, pitch: 0, yaw: 0 } }),
  ],
};

/**
 * Valquíria U45: the gun is turned belly up so the old magazine comes out upward, the new one is laid in from above, and the gun
 * turns back over while the left hand racks it.
 */
const valquiria: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.4, gun: { roll: 3.1 } }),
    key({ phase: 'in', at: 0.6, gun: { roll: 3.1 } }),
    key({ phase: 'bolt', at: 0.0, gun: { roll: 3.1 } }),
    key({ phase: 'bolt', at: 0.85, gun: { roll: 0 } }),
  ],
};

/** Skadi P90: the muzzle goes down, the long magazine on top is lifted clear, and the new one is pressed flat on the receiver. */
const skadi: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.35, gun: { pitch: -0.3 }, old: { y: 0 } }),
    key({ phase: 'out', at: 0.6, old: { y: 3 } }),
    key({ phase: 'out', at: 0.8, old: { y: 3 } }),
    key({ phase: 'in', at: 0.5, gun: { pitch: -0.3, up: -0.4 }, spare: { y: 1.5 } }),
    key({ phase: 'in', at: 0.75, gun: { pitch: -0.3, up: -0.6 }, spare: { y: 0 } }),
    key({ phase: 'bolt', at: 0.3, gun: { pitch: 0, up: 0 } }),
  ],
};

export const SMG_MOVES: Readonly<Record<string, MovesTrack>> = {
  smgHkSlap: brokkr,
  smgGripFed: loki,
  smgCloseHold: hel,
  smgLeftRack: valquiria,
  smgTopPlate: skadi,
};
