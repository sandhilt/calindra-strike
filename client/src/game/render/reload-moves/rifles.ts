import { RELOAD_CUE_AT } from '@calindra-strike/shared';
import type { GunMove, MoveKey, MovesTrack, PartMove } from '../reload-track.ts';

/**
 * Rifle choreography, keyed by reload style. Look only: the reload time, the cues and every rule stay as `reload-style.ts` and
 * `reload-anim.ts` have them. Gun angles are radians (pitch +: muzzle up, roll about the barrel), lengths model units (see `reload-track.ts`).
 *
 * Each track says what makes its gun's reload its own: the Forja stays low and has the pin on its left drawn to the rear, the Berserker knocks the
 * empty out forward and racks from under the gun, the Heimdall throws the magazine with a wrist jerk and slaps the bolt catch,
 * the Tyr sets the barrel on the shoulder and racks from above, the Freyr lies on its side and has its top handle pulled, the Vidar
 * points up and has the magazine slapped in from behind, the Odin flips a clamped pair of magazines.
 */

const key = (k: MoveKey): MoveKey => k;

/** A part back in its seat, and the gun back level. */
const SEATED: PartMove = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
const LEVEL: GunMove = { roll: 0, pitch: 0, yaw: 0, side: 0, up: 0, toward: 0 };

/** Forja R7: held low, out to its own side and a little farther from the eye, so the middle of the view stays clear. */
const R7_LOW: GunMove = { up: -3, side: -4, toward: -6 };
/**
 * Forja R7: the gun rolls left so the well turns to the hand. Once the fresh magazine is in, it turns its left side to the eye and
 * the hand takes the pin there, draws it all the way back and lets it fly home.
 */
const r7: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.15, gun: { roll: 0.35 } }),
    key({ phase: 'out', at: 0.16, gun: R7_LOW }),
    key({ phase: 'in', at: 0.2, gun: { roll: 0.35 } }),
    key({ phase: 'in', at: 0.5, gun: { roll: 0 } }),
    key({ phase: 'in', at: 0.8, gun: { roll: 0, yaw: 0 } }),
    key({ phase: 'bolt', at: 0.26, gun: { yaw: 0.56, roll: -0.06 } }),
    // The gun leans into the pull and rocks back as the pin is let go.
    key({ phase: 'bolt', at: 0.52, gun: { yaw: 0.59, roll: -0.16 } }),
    key({ phase: 'bolt', at: 0.63, gun: { yaw: 0.53, roll: 0.02 } }),
    key({ phase: 'bolt', at: 0.68, gun: R7_LOW }),
    key({ phase: 'bolt', at: 0.72, gun: { yaw: 0.53 } }),
    key({ phase: 'bolt', at: 0.98, gun: LEVEL }),
  ],
};

/** Berserker AK: the fresh magazine knocks the empty out forward, then the hand reaches under the gun to rack the right side. */
const berserker: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.36, old: { x: 0, y: 0, z: 0, rx: 0, rz: 0 } }),
    key({ phase: 'out', at: 0.5, old: { z: -1, rx: -0.2 } }),
    key({ phase: 'out', at: 0.72, old: { z: -6, y: -2, rx: -0.5 } }),
    // Held until the spare appears: the hand stands at the point it let the empty go.
    key({ phase: 'out', at: 1, old: { z: -6, y: -2, rx: -0.5 } }),
    // The hand stays on its own target until the magazine is home, then starts for the handle.
    key({ phase: 'in', at: RELOAD_CUE_AT.in, support: { x: 0, y: 0, z: 0 } }),
    // The muzzle lifts to open the way under the gun, so the racking forearm does not cross the other one.
    key({ phase: 'in', at: 0.9, gun: { pitch: 0, yaw: 0 } }),
    key({ phase: 'bolt', at: 0.3, gun: { pitch: 0.3, yaw: -0.3 } }),
    key({ phase: 'bolt', at: 0.7, gun: { pitch: 0.3, yaw: -0.3 } }),
    key({ phase: 'bolt', at: 0.95, gun: { pitch: 0, yaw: 0 } }),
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
    key({ phase: 'in', at: RELOAD_CUE_AT.in, support: { x: 0, y: 0, z: 0 } }),
    key({ phase: 'bolt', at: 0.5, support: { x: -3, y: -3, z: 3 } }),
    key({ phase: 'bolt', at: 0.6, support: { x: -3, y: -3, z: 3 } }),
    key({ phase: 'bolt', at: 0.7, support: { x: 0, y: 0, z: 0 } }),
  ],
};

/** Freyr F2: the gun lies on its side with its left face up, the empty drops out of the rear well, then the gun comes back over and the top
 * handle is drawn and left to snap home while the hand is already clear of it. */
const FREYR_ON_SIDE: GunMove = { roll: -1.3, yaw: 0.7, pitch: 0.5, side: 6, up: 6, toward: -9 };
const FREYR_HANDLE_UP: GunMove = { roll: 0.45, yaw: 0.5, pitch: 0.25, side: 5, up: 6, toward: -9 };
const freyr: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.3, gun: FREYR_ON_SIDE }),
    key({ phase: 'out', at: 0.42, spare: { x: 0, y: 0, z: 0 } }),
    key({ phase: 'out', at: 0.9, spare: { y: 3, z: 2 } }),
    key({ phase: 'in', at: 0.3, spare: { y: 2, z: 1 } }),
    key({ phase: 'in', at: 0.75, gun: FREYR_ON_SIDE, spare: SEATED }),
    key({ phase: 'bolt', at: 0.08, gun: FREYR_HANDLE_UP }),
    key({ phase: 'bolt', at: 0.42, support: { x: 0, y: 0, z: 0 } }),
    key({ phase: 'bolt', at: 0.55, support: { x: -6, y: -1.5, z: 1 } }),
    key({ phase: 'bolt', at: 0.66, gun: FREYR_HANDLE_UP }),
    key({ phase: 'bolt', at: 0.75, support: { x: -6, y: -1.5, z: 1 } }),
    key({ phase: 'bolt', at: 0.95, gun: LEVEL, support: { x: 0, y: 0, z: 0 } }),
  ],
};

/** Vidar AUG: the muzzle goes up and the whole butt comes into view. The old magazine is drawn back and out, the fresh one comes in
 * from behind, stops short, and the palm drops away and slaps it home under the butt. */
const VIDAR_MUZZLE_UP: GunMove = { pitch: 0.45, yaw: 0.5, roll: -0.6, side: 6, up: 7, toward: -11 };
const vidar: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.3, gun: VIDAR_MUZZLE_UP }),
    key({ phase: 'out', at: 0.47, old: { y: 0, z: 0 } }),
    key({ phase: 'out', at: 0.62, old: { y: 3, z: 4 } }),
    key({ phase: 'out', at: 0.78, old: { y: 12, z: 9 } }),
    key({ phase: 'out', at: 0.9, old: { y: 12, z: 9 }, spare: { y: 5, z: 9 } }),
    key({ phase: 'out', at: 1, old: { y: 12, z: 9 }, spare: { y: 5, z: 9 } }),
    key({ phase: 'in', at: 0.15, spare: { y: 4.5, z: 9 } }),
    key({ phase: 'in', at: 0.45, spare: { y: 1, z: 4 } }),
    key({ phase: 'in', at: 0.56, support: { y: 0, z: 0 } }),
    key({ phase: 'in', at: 0.62, gun: VIDAR_MUZZLE_UP, spare: { y: -2.4, z: 0.8 } }),
    key({ phase: 'in', at: 0.66, support: { y: -4.5, z: 2 }, spare: { y: -2.4, z: 0.8 } }),
    key({ phase: 'in', at: 0.75, support: { y: 1.2, z: 1.5 }, spare: SEATED }),
    key({ phase: 'in', at: 0.8, support: { y: 1.2, z: 1.5 }, gun: { ...VIDAR_MUZZLE_UP, pitch: 0.52, up: 8 } }),
    key({ phase: 'in', at: 0.95, support: { y: 0, z: 0 }, gun: VIDAR_MUZZLE_UP }),
    key({ phase: 'bolt', at: 0.55, gun: VIDAR_MUZZLE_UP }),
    key({ phase: 'bolt', at: 0.95, gun: LEVEL }),
  ],
};

/** Odin SG: the clamped pair is pulled out, turned half a circle in the hand so the full one is up, and pushed back in. The fresh
 * pair is the same object to the eye, so it takes over exactly where the turned one stands. */
const ODIN_PRESENTED: GunMove = { roll: -0.5, yaw: 0.45, pitch: 0.3, side: 7, up: 8, toward: -10 };
const HALF_TURN = Math.PI;
/** Where the turned pair waits under the well. */
const FLIPPED: PartMove = { x: 3, y: 8, z: 3, rz: HALF_TURN };
const odin: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.3, gun: ODIN_PRESENTED }),
    key({ phase: 'out', at: 0.42, old: { x: 0, y: 0, z: 0, rz: 0 } }),
    key({ phase: 'out', at: 0.55, old: { x: 3, y: -0.5, z: 3, rz: 0 } }),
    key({ phase: 'out', at: 0.66, old: { y: 3, rz: 0.7 } }),
    key({ phase: 'out', at: 0.76, old: { y: 6, rz: 2.2 } }),
    key({ phase: 'out', at: 0.86, old: FLIPPED }),
    key({ phase: 'out', at: 0.88, old: FLIPPED, spare: { x: 3, y: 8, z: 3 } }),
    key({ phase: 'out', at: 1, old: FLIPPED, spare: { x: 3, y: 1, z: 3 } }),
    key({ phase: 'in', at: 0.35, spare: { x: 1.5, y: 0, z: 1 } }),
    key({ phase: 'in', at: 0.75, gun: ODIN_PRESENTED, spare: SEATED }),
    key({ phase: 'bolt', at: 0.2, gun: ODIN_PRESENTED }),
    key({ phase: 'bolt', at: 0.8, gun: LEVEL }),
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
