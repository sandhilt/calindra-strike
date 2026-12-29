import type { GunMove, MoveKey, MovesTrack, PartMove } from '../reload-track.ts';

/**
 * Submachine gun choreography, keyed by reload style. Look only: the reload time, the cues and every rule stay as `reload-style.ts`
 * and `reload-anim.ts` have them. Gun angles are radians (pitch +: muzzle up, roll about the barrel), lengths model units (see
 * `reload-track.ts`).
 *
 * Each gun is first held out in the middle of the view, seen from its side, so every action is plain. What tells them apart: the
 * Brokkr lets its empty fall, has the fresh magazine knocked home and its handle pulled; the Loki is tipped muzzle up, swaps the
 * magazine in its grip and is slapped on the bolt release; the Hel has its handle locked back first and slapped down last; the
 * Valquíria is turned belly up and fed from above; the Skadi lays its long magazine on top, muzzle down, and presses it flat.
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

/** Muzzle up, so the bottom of the grip, where the magazine goes, faces the middle of the view. */
const LOKI_TILTED: GunMove = { roll: -0.35, yaw: 0.85, pitch: 0.75, side: 6, up: 8, toward: -9 };
/** Where the hand strikes: the release on the left of the receiver, below and ahead of the held handle. */
const LOKI_RELEASE = { x: -0.4, y: -1.8, z: -3.8 } as const;
const LOKI_WINDUP = { x: -6, y: 2.5, z: -6 } as const;

/** Loki M10: tipped muzzle up, the magazine swapped fast through the grip, the held bolt let go by a slap on its release. */
const loki: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0, bolt: { pull: 0 } }),
    key({ phase: 'out', at: 0.1, bolt: { pull: 1 } }),
    key({ phase: 'out', at: 0.3, gun: LOKI_TILTED }),
    key({ phase: 'out', at: 0.35, old: SEATED }),
    key({ phase: 'out', at: 0.62, old: { y: -3, z: 3, rx: -0.4 } }),
    key({ phase: 'out', at: 0.4, spare: { z: -7, rx: 0 } }),
    key({ phase: 'out', at: 0.8, spare: { z: -3 } }),
    key({ phase: 'in', at: 0.25, spare: { y: 0, z: -2, rx: 0.5 } }),
    key({ phase: 'in', at: 0.55, spare: { y: -2.5, z: 0, rx: 0 } }),
    key({ phase: 'in', at: 0.75, spare: { y: 0, z: 0, rx: 0 }, gun: LOKI_TILTED }),
    key({ phase: 'in', at: 0.92, gun: { ...LOKI_TILTED, pitch: 0.35, roll: 0.15 } }),
    key({ phase: 'in', at: 0.8, support: AT_GRIP }),
    key({ phase: 'bolt', at: 0.14, support: LOKI_WINDUP }),
    key({ phase: 'bolt', at: 0.24, support: LOKI_WINDUP }),
    key({ phase: 'bolt', at: 0.32, support: LOKI_RELEASE, bolt: { pull: 1 }, gun: { ...LOKI_TILTED, pitch: 0.35, roll: 0.15 } }),
    key({ phase: 'bolt', at: 0.4, support: { ...LOKI_RELEASE, z: 0 }, bolt: { pull: 0 }, gun: { ...LOKI_TILTED, pitch: 0.2, roll: 0.45, side: 7.5 } }),
    key({ phase: 'bolt', at: 0.52, support: LOKI_WINDUP, gun: { ...LOKI_TILTED, pitch: 0.4, roll: 0.15 } }),
    key({ phase: 'bolt', at: 0.93, support: AT_GRIP }),
    key({ phase: 'bolt', at: 0.97, gun: LEVEL }),
  ],
};

/** Side on and canted a little, the handle on the left facing the eye. */
const HEL_HANDLE_UP: GunMove = { roll: 0.35, yaw: 1.2, pitch: 0.05, side: 6, up: 6, toward: -8 };
const HEL_WELL_UP: GunMove = { roll: -0.6, yaw: 1.15, pitch: 0.4, side: 6, up: 8, toward: -8 };
/** From the resting grip under the barrel to the handle's grip. */
/** The hand under the handle while it is drawn. The stripping hand is already on its way to the magazine under these offsets, so each
 * key carries the share it has to undo (tuning values, checked in the viewer). */
const HEL_TO_HANDLE = { x: -3.4, y: 3.5, z: 4.4 } as const;
const HEL_DRAWN = { x: -2.8, y: 8.6, z: 4.4 } as const;
const HEL_CAUGHT = { x: -2.6, y: 11.4, z: 2.5 } as const;

/** Hel TMP: the handle is drawn and caught in its notch, the magazine rocked out and in, and the handle slapped down out of it. */
const hel: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0, support: AT_GRIP, bolt: { pull: 0, lift: 0 } }),
    key({ phase: 'out', at: 0.12, gun: HEL_HANDLE_UP, support: HEL_TO_HANDLE, bolt: { pull: 0 } }),
    key({ phase: 'out', at: 0.24, support: HEL_DRAWN, bolt: { pull: 1, lift: 0 } }),
    key({ phase: 'out', at: 0.3, support: HEL_CAUGHT, bolt: { lift: 1 }, gun: HEL_HANDLE_UP }),
    key({ phase: 'out', at: 0.45, support: AT_GRIP, gun: HEL_WELL_UP }),
    key({ phase: 'out', at: 0.47, old: SEATED }),
    key({ phase: 'out', at: 0.55, old: { y: 6, rx: -1, z: 3 } }),
    key({ phase: 'out', at: 0.64, old: { y: 9, rx: -1.2, z: 5 } }),
    // The fresh one shows where the empty was let go, so the hand never leaves a magazine between them.
    key({ phase: 'out', at: 0.72, old: { y: 9, rx: -1.2, z: 5 }, spare: { y: 9, z: 5, rx: -1.2 } }),
    key({ phase: 'out', at: 1, old: { y: 9, rx: -1.2, z: 5 }, spare: { y: 6, z: 0, rx: -0.6 } }),
    key({ phase: 'in', at: 0.2, spare: { y: 4, z: -4 } }),
    key({ phase: 'in', at: 0.45, spare: { y: -1, z: -1, rx: -1 } }),
    key({ phase: 'in', at: 0.75, spare: SEATED }),
    key({ phase: 'in', at: 0.75, gun: HEL_WELL_UP }),
    key({ phase: 'in', at: 0.8, support: AT_GRIP }),
    key({ phase: 'bolt', at: 0.12, gun: HEL_HANDLE_UP, support: { x: -2, y: 2.5, z: -5 } }),
    key({ phase: 'bolt', at: 0.22, support: { x: -2, y: 2.5, z: -5 }, bolt: { pull: 1, lift: 1 } }),
    key({ phase: 'bolt', at: 0.3, support: { x: -1, y: 1.4, z: 0 }, bolt: { lift: 0 }, gun: HEL_HANDLE_UP }),
    key({ phase: 'bolt', at: 0.36, support: { x: -1, y: -2, z: -4.5 }, bolt: { pull: 0 }, gun: { ...HEL_HANDLE_UP, pitch: -0.05, up: 6 } }),
    key({ phase: 'bolt', at: 0.55, support: { x: -5, y: 4, z: 0 }, gun: HEL_HANDLE_UP }),
    key({ phase: 'bolt', at: 0.93, support: AT_GRIP }),
    key({ phase: 'bolt', at: 0.97, gun: LEVEL }),
  ],
};

const VALQ_BELLY_UP: GunMove = { roll: -1.4, yaw: 1.2, pitch: -0.05, side: 5, up: 4, toward: -8 };
/** Back over, side on, for the rack of the handle on the left. */
const VALQ_RACK: GunMove = { roll: 0.3, yaw: 1.25, pitch: 0.1, side: 6, up: 6, toward: -8 };

/**
 * Valquíria U45: the gun is laid on its side, well toward the middle, so the old magazine comes out sideways and the new one is laid
 * in from there, and the gun turns back while the left hand racks it.
 */
const valquiria: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.3, gun: VALQ_BELLY_UP }),
    key({ phase: 'out', at: 0.35, old: SEATED }),
    key({ phase: 'out', at: 0.62, old: { y: -3, z: 5, rz: 0.9, rx: -0.4 } }),
    key({ phase: 'out', at: 0.55, spare: { z: -10, y: -1, rx: 0.9 } }),
    key({ phase: 'out', at: 0.9, spare: { z: -6, y: -3, rx: 0.6 } }),
    key({ phase: 'in', at: 0.4, spare: { z: -1, y: -3.5, rx: 0.2 } }),
    key({ phase: 'in', at: 0.6, spare: { z: 0, y: -2, rx: 0 } }),
    key({ phase: 'in', at: 0.75, spare: SEATED, gun: VALQ_BELLY_UP }),
    key({ phase: 'in', at: 0.84, gun: { ...VALQ_BELLY_UP, pitch: -0.25, up: 3 } }),
    key({ phase: 'in', at: 0.92, gun: VALQ_BELLY_UP, support: AT_GRIP }),
    key({ phase: 'bolt', at: 0.14, gun: VALQ_RACK, support: OVER_HANDLE }),
    key({ phase: 'bolt', at: 0.54, support: OVER_HANDLE }),
    key({ phase: 'bolt', at: 0.66, gun: VALQ_RACK }),
    key({ phase: 'bolt', at: 0.9, support: AT_GRIP }),
    key({ phase: 'bolt', at: 0.97, gun: LEVEL }),
  ],
};

/** Skadi P90: the muzzle goes down, the long magazine on top is drawn off to the side, and the new one is slid in and pressed flat. */
const skadi: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.35, gun: { pitch: -0.3 }, old: { y: 0 } }),
    key({ phase: 'out', at: 0.6, old: { y: 0.6 } }),
    key({ phase: 'out', at: 0.8, old: { y: 0.6 } }),
    key({ phase: 'in', at: 0.5, gun: { pitch: -0.3, up: -0.4 }, spare: { y: 0.6 } }),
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
