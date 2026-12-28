import type { MoveKey, MovesTrack } from '../reload-track.ts';

/**
 * Rifle choreography, keyed by reload style. Look only: the reload time, the cues and every rule stay as `reload-style.ts` and
 * `reload-anim.ts` have them. Gun angles are radians (pitch +: muzzle up, roll about the barrel), lengths model units (see `reload-track.ts`).
 *
 * Each track says what makes its gun's reload its own: the Forja rolls left and punches its side handle, the Berserker knocks the
 * empty out forward and racks from under the gun, the Heimdall throws the magazine with a wrist jerk and slaps the bolt catch,
 * the Tyr sets the barrel on the shoulder and racks from above, the Freyr tucks its butt under the arm, the Vidar rolls over and
 * lays the magazine in from above, the Odin flips a taped pair of magazines.
 */

const key = (k: MoveKey): MoveKey => k;

/** Forja R7: the gun rolls left so the well turns to the hand, and a fist strikes the side handle once the fresh magazine is in. */
const r7: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.15, gun: { roll: 0.35, side: 2 } }),
    key({ phase: 'out', at: 0.6, gun: { roll: 0.35, side: 2 } }),
    key({ phase: 'in', at: 0.2, gun: { roll: 0.35, side: 2 } }),
    key({ phase: 'in', at: 0.5, gun: { roll: 0, side: 0 } }),
    key({ phase: 'bolt', at: 0.42, support: { x: 0, y: 0, z: 0 } }),
    key({ phase: 'bolt', at: 0.6, support: { x: 4.5, y: -1, z: 11 } }),
    key({ phase: 'bolt', at: 0.68, support: { x: 4.5, y: -1, z: 11 } }),
    key({ phase: 'bolt', at: 0.9, support: { x: 0, y: 0, z: 0 } }),
  ],
};

/** Berserker AK: the fresh magazine knocks the empty out forward, then the hand reaches under the gun to rack the right side. */
const berserker: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.36, old: { x: 0, y: 0, z: 0, rx: 0, rz: 0 } }),
    key({ phase: 'out', at: 0.5, old: { z: -1, rx: -0.2 } }),
    key({ phase: 'out', at: 0.72, old: { z: -6, y: -2, rx: -0.5 } }),
    key({ phase: 'bolt', at: 0.1, support: { y: -2.5, z: 2 } }),
    key({ phase: 'bolt', at: 0.4, support: { x: -4.5, y: -2.5, z: 6 } }),
    key({ phase: 'bolt', at: 0.6, support: { x: -4.5, y: -2.5, z: 6 } }),
    key({ phase: 'bolt', at: 0.8, support: { x: 0, y: 0, z: 0 } }),
  ],
};

/** Heimdall M4: a sharp wrist jerk throws the magazine clear, a palm slap on the bolt catch, a tap on the forward assist. */
const heimdall: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.3, gun: { pitch: 0.08 } }),
    key({ phase: 'out', at: 0.36, old: { x: 0, y: 0, z: 0, rx: 0, rz: 0 } }),
    key({ phase: 'out', at: 0.4, gun: { pitch: -0.12, roll: 0.06 }, old: { x: -2, rx: 0.3 } }),
    key({ phase: 'out', at: 0.5, gun: { pitch: 0 }, old: { x: -6, y: -3, rz: 0.9 } }),
    key({ phase: 'bolt', at: 0.1, support: { x: 0, y: 0, z: 0 } }),
    key({ phase: 'bolt', at: 0.16, support: { x: 3.5, y: 2.5, z: -4 } }),
    key({ phase: 'bolt', at: 0.22, support: { x: 3.5, y: 2.5, z: -4 } }),
    key({ phase: 'bolt', at: 0.3, support: { x: 0, y: 0, z: 0 } }),
    key({ phase: 'bolt', at: 0.64, support: { x: -3, y: 1, z: -8 } }),
    key({ phase: 'bolt', at: 0.7, support: { x: -3, y: 1, z: -8 } }),
    key({ phase: 'bolt', at: 0.88, support: { x: 0, y: 0, z: 0 } }),
  ],
};

/** Tyr Galil: the barrel comes up against the shoulder, the magazine is rocked in, and the handle is racked from above. */
const tyr: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.3, gun: { pitch: 0.9, up: 1.5, toward: 2, side: -2 } }),
    key({ phase: 'in', at: 0.7, gun: { pitch: 0.9, up: 1.5, toward: 2, side: -2 } }),
    key({ phase: 'in', at: 0.95, gun: { pitch: 0, up: 0, toward: 0, side: 0 } }),
    key({ phase: 'bolt', at: 0.5, support: { x: -3, y: -3, z: 3 } }),
    key({ phase: 'bolt', at: 0.6, support: { x: -3, y: -3, z: 3 } }),
    key({ phase: 'bolt', at: 0.7, support: { x: 0, y: 0, z: 0 } }),
  ],
};

/** Freyr F2: the butt is tucked under the arm and the muzzle goes up, and the fresh magazine comes in from behind the grip. */
const freyr: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.2, gun: { pitch: 0.5, toward: 4, side: 4, up: -2 } }),
    key({ phase: 'in', at: 0.6, gun: { pitch: 0.5, toward: 4, side: 4, up: -2 } }),
    key({ phase: 'in', at: 0.95, gun: { pitch: 0, toward: 0, side: 0, up: 0 } }),
    key({ phase: 'out', at: 0.36, spare: { z: 0 } }),
    key({ phase: 'out', at: 0.5, spare: { z: 5 } }),
    key({ phase: 'in', at: 0.5, spare: { z: 5 } }),
    key({ phase: 'in', at: 0.75, spare: { z: 0 } }),
  ],
};

/** About 50 degrees, the butt turned toward the middle of the view, so the magazine rises into the lower part of the frame. */
const VIDAR_ROLL = -0.87;

/** Vidar AUG: the gun rolls over so the rear well faces up, the clear magazine is laid in from above and tapped. */
const vidar: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.3, gun: { roll: VIDAR_ROLL } }),
    key({ phase: 'in', at: 0.6, gun: { roll: VIDAR_ROLL } }),
    key({ phase: 'bolt', at: 0.2, gun: { roll: VIDAR_ROLL } }),
    key({ phase: 'bolt', at: 0.7, gun: { roll: 0 } }),
  ],
};

/** Odin SG: two magazines taped together, the pair is pulled out and flipped over, the fresh one goes back in. */
const odin: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.36, old: { y: 0, z: 0, rx: 0 } }),
    key({ phase: 'out', at: 0.45, old: { y: -1.5 } }),
    key({ phase: 'out', at: 0.45, old: { y: -3, z: -2, rx: 1.6 } }),
    key({ phase: 'out', at: 0.6, old: { y: -4, z: -2, rx: 3.14 } }),
  ],
};

export const RIFLE_MOVES: Readonly<Record<string, MovesTrack>> = {
  rifleSideHandle: r7,
  rifleRockLock: berserker,
  rifleBoltCatch: heimdall,
  rifleHandleUp: tyr,
  bullpupBehindGrip: freyr,
  bullpupLongPull: vidar,
  rifleClippedMags: odin,
};
