import type { GunMove, MoveKey, MovesTrack, PartMove } from '../reload-track.ts';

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

const LEVEL: GunMove = { roll: 0, pitch: 0, yaw: 0, side: 0, up: 0, toward: 0 };
const SEATED: PartMove = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
const AT_GRIP = { x: 0, y: 0, z: 0 } as const;

const BROKKR_PRESENTED: GunMove = { roll: -0.15, yaw: 1.2, pitch: 0.12, side: 6, up: 8, toward: -8 };
/** Level on its side, the handle on the left facing the eye. */
const BROKKR_RACK: GunMove = { roll: 0.3, yaw: 1.25, pitch: 0.05, side: 6, up: 6, toward: -8 };
/** The glove takes the handle from underneath, so the handle shows above it from the eye. */
const OVER_HANDLE = { x: -1.2, y: -2.8, z: 0 } as const;

/** Brokkr SMG: the empty tumbles out under its own weight, the fresh one stops short and is knocked home, then the handle is pulled. */
const brokkr: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.3, gun: BROKKR_PRESENTED }),
    key({ phase: 'out', at: 0.35, old: SEATED }),
    key({ phase: 'out', at: 0.75, old: { rz: 1.1, rx: 0.5, z: 4, y: -2 } }),
    key({ phase: 'out', at: 0.55, spare: { z: -8 } }),
    key({ phase: 'out', at: 0.85, spare: { z: -7 } }),
    key({ phase: 'in', at: 0.3, spare: { y: -2, z: -4 } }),
    key({ phase: 'in', at: 0.62, spare: { y: -4, z: 0 } }),
    key({ phase: 'in', at: 0.75, spare: { y: 0, z: 0 }, gun: BROKKR_PRESENTED }),
    key({ phase: 'in', at: 0.82, gun: { ...BROKKR_PRESENTED, pitch: 0.5, roll: 0.15 } }),
    key({ phase: 'in', at: 0.92, gun: BROKKR_PRESENTED }),
    key({ phase: 'in', at: 0.92, support: AT_GRIP }),
    key({ phase: 'bolt', at: 0.15, gun: BROKKR_RACK, support: OVER_HANDLE }),
    // The handle is let go: the hand stays where it was as it flies home under it.
    key({ phase: 'bolt', at: 0.48, support: OVER_HANDLE }),
    key({ phase: 'bolt', at: 0.52, gun: BROKKR_RACK }),
    key({ phase: 'bolt', at: 0.58, support: { ...OVER_HANDLE, z: 4.5 } }),
    key({ phase: 'bolt', at: 0.62, gun: { ...BROKKR_RACK, pitch: 0.4, roll: 0.55 } }),
    key({ phase: 'bolt', at: 0.74, gun: BROKKR_RACK }),
    key({ phase: 'bolt', at: 0.9, support: AT_GRIP }),
    key({ phase: 'bolt', at: 0.97, gun: LEVEL }),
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
