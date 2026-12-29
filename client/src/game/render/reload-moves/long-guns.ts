import type { MoveKey, MovesTrack } from '../reload-track.ts';

/**
 * Long-gun choreography, keyed by reload style. Look only: the reload time, the cues and every rule stay as `reload-style.ts` and
 * `reload-anim.ts` have them. Gun angles are radians, lengths model units (see `reload-track.ts`). The shotguns run on the load
 * timeline (start, load, pump); the others on out, in and bolt.
 */

const key = (k: MoveKey): MoveKey => k;

/** Mjölnir AWP: upright and slow. The bolt is drawn back and stays open, clearly on top, while the gun rests level and the big magazine goes in from below. Then the palm shoves the bolt home and the whole gun jolts forward. */
const mjolnir: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.25, bolt: { pull: 0, lift: 1 } }),
    key({ phase: 'out', at: 0.6, bolt: { pull: 1, lift: 1 } }),
    key({ phase: 'in', at: 0.9, bolt: { pull: 1, lift: 1 } }),
    key({ phase: 'bolt', at: 0.05, bolt: { pull: 1, lift: 1 } }),
    key({ phase: 'bolt', at: 0.22, bolt: { pull: 1, lift: 1 } }),
    key({ phase: 'bolt', at: 0.3, bolt: { pull: 0, lift: 0 } }),
    key({ phase: 'bolt', at: 0.34, gun: { toward: -0.6, pitch: -0.05 } }),
    key({ phase: 'bolt', at: 0.48, gun: { toward: 0, pitch: 0 } }),
  ],
};

/** Where the Ullr is held for its clip: across the middle of the view, muzzle to the left, the open action rolled to the eye. */
const ULLR_SHOWN = { pitch: 0.05, yaw: 1.15, roll: 0.35, side: 4.4, up: 3.9, toward: -3.1 } as const;

/**
 * Ullr Scout: the bolt goes back and stays back. The hand brings a clip of five rounds up, sets it over the open action, the
 * thumb pushes the rounds down (home on the in cue), the empty clip flies off and the bolt shuts.
 */
const ullr: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.12, bolt: { pull: 0, lift: 0 } }),
    key({ phase: 'out', at: 0.2, bolt: { pull: 0, lift: 1 } }),
    key({ phase: 'out', at: 0.42, gun: ULLR_SHOWN, bolt: { pull: 1, lift: 1 } }),
    key({ phase: 'out', at: 0.5, show: 0, clip: { x: -5, y: -7, z: -8 } }),
    key({ phase: 'out', at: 0.66, show: 1, clip: { x: -4, y: -3, z: -6 } }),
    key({ phase: 'out', at: 0.9, clip: { x: -0.5, y: 3, z: 0 } }),
    key({ phase: 'in', at: 0.1, show: 1, clip: { x: 0, y: 0, z: 0 } }),
    key({ phase: 'in', at: 0.34, push: 0, gun: ULLR_SHOWN }),
    key({ phase: 'in', at: 0.55, gun: { ...ULLR_SHOWN, up: ULLR_SHOWN.up - 0.5 } }),
    key({ phase: 'in', at: 0.75, push: 1, gun: { ...ULLR_SHOWN, up: ULLR_SHOWN.up - 1 } }),
    key({ phase: 'in', at: 0.8, fling: 0, gun: ULLR_SHOWN }),
    key({ phase: 'bolt', at: 0.14, show: 1, fling: 1 }),
    key({ phase: 'bolt', at: 0.16, show: 0, gun: ULLR_SHOWN, bolt: { pull: 1, lift: 1 } }),
    key({ phase: 'bolt', at: 0.4, bolt: { pull: 0, lift: 1 } }),
    key({ phase: 'bolt', at: 0.55, gun: ULLR_SHOWN, bolt: { pull: 0, lift: 0 } }),
    key({ phase: 'bolt', at: 0.9, gun: { pitch: 0, yaw: 0, roll: 0, side: 0, up: 0, toward: 0 }, push: 1, fling: 1 }),
  ],
};

/** Fenrir G3: the muzzle is up about 45 degrees the whole change. The hand knocks the handle over the barrel and back into its notch, hooks the magazine in at the front and rocks it back, then slaps the handle down. */
const fenrir: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.3, gun: { pitch: 0.8 }, bolt: { pull: 0, lift: 0 } }),
    key({ phase: 'out', at: 0.5, bolt: { pull: 0, lift: 1 } }),
    key({ phase: 'out', at: 0.8, bolt: { pull: 0, lift: 0 } }),
    key({ phase: 'in', at: 0.3, gun: { pitch: 0.8 }, spare: { rx: -0.25 } }),
    key({ phase: 'in', at: 0.7, spare: { rx: 0 } }),
    key({ phase: 'in', at: 0.9, bolt: { pull: 0, lift: 0 } }),
    key({ phase: 'bolt', at: 0.05, gun: { pitch: 0.8 } }),
    key({ phase: 'bolt', at: 0.1, bolt: { pull: 1, lift: 1 } }),
    key({ phase: 'bolt', at: 0.42, bolt: { pull: 1, lift: 1 } }),
    key({ phase: 'bolt', at: 0.5, bolt: { pull: 0, lift: 0 }, gun: { pitch: 0.8, toward: -0.5 } }),
    key({ phase: 'bolt', at: 0.6, gun: { pitch: 0.2, toward: 0 } }),
  ],
};

/** Surtr 550: the gun rolls about 80 degrees so its underside faces the player, the magazine goes in sideways, and it is turned back while the side handle is pulled long. */
const surtr: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.3, gun: { roll: 1.4, side: 1.5 } }),
    key({ phase: 'in', at: 0.25, spare: { rz: 1.2 } }),
    key({ phase: 'in', at: 0.7, spare: { rz: 0 } }),
    key({ phase: 'in', at: 0.9, bolt: { pull: 0 } }),
    key({ phase: 'bolt', at: 0.1, gun: { roll: 1.4, side: 1.5 }, bolt: { pull: 0.8 } }),
    key({ phase: 'bolt', at: 0.6, bolt: { pull: 0.8 } }),
    key({ phase: 'bolt', at: 0.72, gun: { roll: 0, side: 0 }, bolt: { pull: 0 } }),
  ],
};

/** Trovão 12: turned belly up to the eye, muzzle up and to the left, so the loading port under the receiver faces the player in the middle of the view. Each round is thumbed in and the gun nudges on each push; then it is turned back and pumped once, hard. */
const trovao: MovesTrack = {
  keys: [
    key({ phase: 'start', at: 1, gun: { pitch: 0.9, yaw: 0.3, up: 0.3, side: -0.3, toward: -0.5 } }),
    key({ phase: 'load', at: 1, gun: { pitch: 0.9, yaw: 0.3, up: 0.3, side: -0.3, toward: -0.5 } }),
    key({ phase: 'pump', at: 0.2, gun: { pitch: 0.9, yaw: 0.3 } }),
    key({ phase: 'pump', at: 0.6, gun: { pitch: 0.3, yaw: 0.1, up: -0.6, toward: -0.6 } }),
    key({ phase: 'pump', at: 0.9, gun: { pitch: 0, yaw: 0, up: 0, toward: 0 } }),
  ],
};

/** Where the Tempestade is held: on its side in the middle of the view, muzzle to the left, the loading port underneath turned to the eye. */
const TEMPEST_SHOWN = { pitch: 0.05, yaw: 1.05, roll: -1, side: 7.9, up: 7.9, toward: -2.5 } as const;

/** Tempestade X14: laid on its side, pairs of shells are pushed in (`pairPose` rocks the gun), then it is turned back upright. */
const tempestade: MovesTrack = {
  keys: [
    key({ phase: 'start', at: 1, gun: TEMPEST_SHOWN }),
    key({ phase: 'load', at: 1, gun: TEMPEST_SHOWN }),
    key({ phase: 'pump', at: 0.9, gun: { pitch: 0, yaw: 0, roll: 0, side: 0, up: 0, toward: 0 } }),
  ],
};

/** Ragnarök: the cover is thrown open with the gun leaning to it, the old box comes off to the side, the new one goes on from the front, and the cover is patted shut. */
const ragnarok: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.15, gun: { roll: -0.12, pitch: 0.06 } }),
    key({ phase: 'out', at: 0.6, spare: { z: 0 }, support: { z: 0 } }),
    key({ phase: 'out', at: 0.9, spare: { z: 6 }, support: { z: 6 } }),
    key({ phase: 'in', at: 0.7, spare: { z: 0 }, support: { z: 0 } }),
    key({ phase: 'in', at: 0.9, gun: { up: 0 } }),
    key({ phase: 'in', at: 0.94, gun: { up: -0.6 } }),
    key({ phase: 'in', at: 0.965, gun: { up: 0 } }),
    key({ phase: 'in', at: 0.99, gun: { up: -0.6 } }),
    key({ phase: 'bolt', at: 0.1, gun: { roll: 0, pitch: 0, up: 0 } }),
  ],
};

/** Azeitadora: the drum swings wide and the muzzle tips up so the spent rounds tip out; it is brought back level before the drum shuts. */
const azeitadora: MovesTrack = {
  keys: [
    key({ phase: 'out', at: 0.6, gun: { pitch: 0.35 } }),
    key({ phase: 'in', at: 0.3, gun: { pitch: 0.35 } }),
    key({ phase: 'in', at: 0.7, gun: { pitch: 0 } }),
  ],
};

export const LONG_GUN_MOVES: Readonly<Record<string, MovesTrack>> = {
  boltTurnDown: mjolnir,
  boltShortThrow: ullr,
  sniperSlapHandle: fenrir,
  sniperSideRack: surtr,
  shellsPumpUnder: trovao,
  shellsThumb: {
    keys: [
      key({ phase: 'start', at: 1, gun: { pitch: 0.82, yaw: 0.4, side: -0.5, toward: -0.8 } }),
      key({ phase: 'load', at: 1, gun: { pitch: 0.82, yaw: 0.4, side: -0.5, toward: -0.8 } }),
      key({ phase: 'pump', at: 0.9, gun: { pitch: 0, yaw: 0, side: 0, toward: 0 } }),
    ],
  },
  shellsSideRelease: tempestade,
  beltBox: ragnarok,
  drumSwing: azeitadora,
};
