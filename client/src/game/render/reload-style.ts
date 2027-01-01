import type { MovesTrack } from './reload-track.ts';
import { PISTOL_MOVES } from './reload-moves/pistols.ts';
import { RIFLE_MOVES } from './reload-moves/rifles.ts';
import { SMG_MOVES } from './reload-moves/smgs.ts';
import { LONG_GUN_MOVES } from './reload-moves/long-guns.ts';

/**
 * How each gun is reloaded on screen. Every weapon names one `ReloadStyleId`, and the table below is the only place a
 * mechanism is described: `reload-anim.ts` turns a style into the frame's `ReloadPose`, with no branch on a weapon id.
 *
 * Two guns of the same category never share a style, so the magazine the player sees leaving the gun says which gun is in
 * hand (`client/test/reload-style.test.ts` holds that). Across categories a mechanism may repeat, because nobody mistakes a
 * submachine gun for a sniper rifle.
 */

/** How the slide, handle, pump or bolt is run once the fresh rounds are in. */
export interface ActionClose {
  /** Travel of the moving part, 0 (a catch is thumbed and nothing is drawn back) to 1 (its full stroke). */
  pull: number;
  /** The handle is raised out of its notch before it is drawn, and drops once it is home (a bolt action, an HK slap). */
  lift: boolean;
  /** The support hand leaves the magazine well for the handle, or the shooting hand leaves the grip for it. */
  hand: 'support' | 'shooting';
  /** Shares of the phase: drawn back over the first pair, home over the second. A short way home reads as a slap. */
  work: readonly [drawFrom: number, drawTo: number, homeFrom: number, homeTo: number];
  /** Share of the bolt phase at which the action sounds, for a handle that is drawn later than `RELOAD_CUE_AT.bolt`. */
  soundAt?: number;
}

/** A gun fed by a box magazine: the empty one leaves, a fresh one goes in, the action is closed. */
export interface MagazineMechanism {
  kind: 'magazine';
  /**
   * `drops`: the catch is pressed and the empty falls free while the hand is already fetching the spare.
   * `stripped`: the hand pulls the empty out and brings the spare in its place.
   * `stays`: the magazine is not changed; the gun is topped up through its open action from a stripper clip (`clipPose`).
   */
  release: 'drops' | 'stripped' | 'stays';
  /** The whole choreography of the reload, if the style has one (see `reload-track.ts`); absent, the mechanism runs as it always did. */
  readonly moves?: MovesTrack;
  /** Share of the out phase by which the empty magazine has left the view. */
  clearAt: number;
  /** Share of the out phase between `clearAt` and the spare showing; 0 where both are one object in the hand (the Odin's pair). */
  spareDelay?: number;
  /** How far below the well the spare waits before the push, 0 seated to 1 a full magazine fall. */
  approach: number;
  /** The magazine is rocked nose first into the well by this much (radians): an AK rocks hard, a straight well not at all. */
  rockRad: number;
  /** Where the spare comes from, in model units: toward the middle of the view, then toward the eye. `[0, 0]` is straight up the well. */
  spareFrom: readonly [inward: number, forward: number];
  /**
   * Start and end of one seating clack, as offsets from the seated cue inside the in phase. A second tap follows right behind
   * the first, so the whole slap runs `seatTaps` spans long and must still end inside the phase (`seatingWindow`).
   */
  seat: readonly [number, number];
  /** How often the heel of the hand slaps the magazine home. */
  seatTaps: 1 | 2;
  /** How far the gun is pulled down out of the line of sight while it is reloaded, 0 held up to 1 dropped to the chest. */
  dip: number;
  /** Shares of the bolt phase over which the gun rolls back level. */
  settle: readonly [number, number];
  action: ActionClose;
}

/** A tube-fed gun: one round at a time through a loading port, then the action is closed. */
export interface ShellMechanism {
  kind: 'shells';
  /** The whole choreography of the reload, on the load timeline (see `reload-track.ts`). */
  readonly moves?: MovesTrack;
  /** How far the gun is rolled over while rounds go in, 0 level to 1 a full roll. */
  tilt: number;
  /** Offset from the loading port to where the hand picks a round up, in model units. */
  feedFrom: readonly [number, number, number];
  /**
   * Share of the pump phase spent returning from the loading port to the resting grip. A forend pump waits for the hand
   * before drawing. A release beside the port can move as the hand leaves.
   */
  handLeaves: number;
  close: ActionClose;
  /** Rounds are held and pushed in two at a time, one behind the other, instead of one by one. */
  readonly pairs?: boolean;
}

/** A belt-fed gun: the feed cover opens, the belt comes off the tray, a fresh box and belt go on. */
export interface BeltMechanism {
  kind: 'belt';
  /** The whole choreography of the reload, if the style has one (see `reload-track.ts`). */
  readonly moves?: MovesTrack;
  /** Shares of the out phase: the cover swings open, the belt lifts off the tray, its end swings clear of the receiver. */
  coverOpens: readonly [number, number];
  beltLifts: readonly [number, number];
  beltSwingsOut: readonly [number, number];
  /** Shares of the in phase: the belt end swings back, is laid on the tray, and the cover is slapped shut. */
  beltSwingsIn: readonly [number, number];
  beltLays: readonly [number, number];
  coverShutsFrom: number;
  /** The charging handle run once the cover is shut. */
  rack: ActionClose;
}

/** A gun loaded through a swung-out cylinder or drum: the revolver's crane and the launcher's drum. */
export interface DrumMechanism {
  kind: 'drum';
  /** The whole choreography of the reload, if the style has one (see `reload-track.ts`). */
  readonly moves?: MovesTrack;
  /** Share of the out phase by which the cylinder or drum stands wide open. */
  coverOpenAt: number;
  /** The rounds arrive all at once on a speedloader the hand carries (the revolver), instead of one by one as the drum turns. */
  readonly speedloader?: boolean;
}

/** The hammer and the shield: they are carried, never reloaded. */
export interface NoReload { kind: 'none' }

export type ReloadMechanism = MagazineMechanism | ShellMechanism | BeltMechanism | DrumMechanism | NoReload;

/** The spare takes over where the empty left the view, so a belt hanging from it does not jump. */
const SPARE_APPEARS_AFTER = 0.08;

/** A magazine exchange with the parts every gun shares; each row below says only what makes its own mechanism. */
const exchange = (m: Omit<MagazineMechanism, 'kind'>): MagazineMechanism => ({ kind: 'magazine', ...m });

export const SPARE_APPEARS_DELAY = SPARE_APPEARS_AFTER;

export const RELOAD_STYLES = {
  /** The hammer and the shield. */
  none: { kind: 'none' },

  // Pistols. Every one swaps a magazine in the grip, so they are told apart by how the empty leaves and how the slide closes.
  /** Faísca P9: the catch drops the empty, the thumb drops the slide. Nothing is drawn back, so it is the quickest of them. */
  pistolSlideStop: exchange({ moves: PISTOL_MOVES.pistolSlideStop,
    release: 'drops', clearAt: 0.59, approach: 0.34, rockRad: 0, spareFrom: [0, 0],
    seat: [-0.02, 0.15], seatTaps: 1, dip: 0, settle: [0.52, 1],
    action: { pull: 0.22, lift: false, hand: 'support', work: [0.08, 0.2, 0.22, 0.32] },
  }),
  /** Skuld G18: the long magazine is pulled clear by hand, pushed deep into the grip, then the slide is slingshot. */
  pistolLongMag: exchange({ moves: PISTOL_MOVES.pistolLongMag,
    release: 'stripped', clearAt: 0.72, approach: 0.8, rockRad: 0.14, spareFrom: [0, 0],
    seat: [0, 0.22], seatTaps: 1, dip: 0, settle: [0.52, 1],
    action: { pull: 1, lift: false, hand: 'support', work: [0.1, 0.45, 0.48, 0.62] },
  }),
  /** Sindri P2: the empty falls free and the support hand comes over the top of the slide to rack it. */
  pistolSlingshot: exchange({ moves: PISTOL_MOVES.pistolSlingshot,
    release: 'drops', clearAt: 0.55, approach: 0.65, rockRad: 0, spareFrom: [0, 0],
    seat: [-0.04, 0.12], seatTaps: 1, dip: 0, settle: [0.45, 0.9],
    action: { pull: 1, lift: false, hand: 'support', work: [0.06, 0.3, 0.32, 0.42] },
  }),
  /** Gungnir .50: the heavy magazine is stripped out, rocked in and slammed home twice with the heel of the hand. */
  pistolPalmSlam: exchange({ moves: PISTOL_MOVES.pistolPalmSlam,
    release: 'stripped', clearAt: 0.66, approach: 0.5, rockRad: 0.3, spareFrom: [0, 0],
    seat: [-0.05, 0.09], seatTaps: 2, dip: 0, settle: [0.6, 1],
    action: { pull: 0.85, lift: false, hand: 'support', work: [0.12, 0.5, 0.52, 0.64] },
  }),
  /** Huginn 5-7: the spare crosses the view from the inside and is fed on the turn, the slide dropped on the way back. */
  pistolCrossFeed: exchange({ moves: PISTOL_MOVES.pistolCrossFeed,
    release: 'drops', clearAt: 0.5, approach: 0.28, rockRad: 0.22, spareFrom: [6, 5],
    seat: [-0.02, 0.1], seatTaps: 1, dip: 0, settle: [0.4, 0.85],
    action: { pull: 0.5, lift: false, hand: 'support', work: [0.05, 0.22, 0.24, 0.34] },
  }),
  /** Corvos: two guns reloaded one after the other, left first (`pairCursor`), each fresh magazine brought up by the other hand. */
  pistolPair: exchange({ moves: PISTOL_MOVES.pistolPair,
    release: 'drops', clearAt: 0.59, approach: 0.75, rockRad: 0, spareFrom: [0, 0],
    seat: [-0.02, 0.15], seatTaps: 1, dip: 0, settle: [0.52, 1],
    action: { pull: 1, lift: false, hand: 'support', work: [0.08, 0.39, 0.42, 0.54] },
  }),

  // Rifles. All seven take a box magazine in front of the grip or behind it, so the rock, the hand and the stroke tell them apart.
  /** Forja R7: the magazine is stripped and rocked out, and the pin on the left is drawn and let go last, well after the magazine. */
  rifleSideHandle: exchange({ moves: RIFLE_MOVES.rifleSideHandle,
    release: 'stripped', clearAt: 0.69, approach: 0.46, rockRad: 0.55, spareFrom: [0, 0],
    seat: [-0.02, 0.15], seatTaps: 1, dip: 0, settle: [0.66, 1],
    action: { pull: 1, lift: false, hand: 'support', work: [0.3, 0.52, 0.56, 0.62], soundAt: 0.34 },
  }),
  /** Berserker AK: the empty is rocked out nose first, the fresh one hooked on the front lug and rocked back hard. */
  rifleRockLock: exchange({ moves: RIFLE_MOVES.rifleRockLock,
    release: 'stripped', clearAt: 0.74, approach: 0.55, rockRad: 1.05, spareFrom: [0, 0],
    seat: [0.02, 0.24], seatTaps: 1, dip: 0, settle: [0.58, 1],
    action: { pull: 1, lift: false, hand: 'support', work: [0.14, 0.5, 0.52, 0.6] },
  }),
  /** Heimdall M4: the empty drops free and the bolt catch is slapped, so the carrier runs home with no handle drawn. */
  rifleBoltCatch: exchange({ moves: RIFLE_MOVES.rifleBoltCatch,
    release: 'drops', clearAt: 0.58, approach: 0.38, rockRad: 0, spareFrom: [0, 0],
    seat: [-0.04, 0.12], seatTaps: 1, dip: 0, settle: [0.4, 0.8],
    action: { pull: 0.18, lift: false, hand: 'support', work: [0.06, 0.16, 0.18, 0.24] },
  }),
  /** Tyr Galil: the handle is lifted out of its notch, drawn back over the top of the receiver and let go. */
  rifleHandleUp: exchange({ moves: RIFLE_MOVES.rifleHandleUp,
    release: 'stripped', clearAt: 0.7, approach: 0.5, rockRad: 0.72, spareFrom: [0, 0],
    seat: [-0.02, 0.18], seatTaps: 1, dip: 0, settle: [0.5, 1],
    action: { pull: 0.9, lift: true, hand: 'support', work: [0.1, 0.42, 0.44, 0.54] },
  }),
  /** Freyr F2: a bullpup whose empty falls out of the rear well on its side; the support hand then pulls the top handle and lets it snap home. */
  bullpupBehindGrip: exchange({ moves: RIFLE_MOVES.bullpupBehindGrip,
    release: 'drops', clearAt: 0.62, approach: 0.45, rockRad: 0.28, spareFrom: [0, 0],
    seat: [-0.02, 0.16], seatTaps: 1, dip: 0.15, settle: [0.3, 0.75],
    action: { pull: 1, lift: false, hand: 'support', work: [0.14, 0.4, 0.62, 0.68] },
  }),
  /** Vidar AUG: a bullpup too, but the muzzle goes up, the magazine is pulled back out of the butt by hand and slapped in from behind. */
  bullpupLongPull: exchange({ moves: RIFLE_MOVES.bullpupLongPull,
    release: 'stripped', clearAt: 0.78, approach: 0.66, rockRad: 0, spareFrom: [0, 0],
    seat: [0, 0.2], seatTaps: 1, dip: 0.2, settle: [0.55, 1],
    action: { pull: 0.75, lift: false, hand: 'support', work: [0.1, 0.44, 0.46, 0.6] },
  }),
  /** Odin SG: the clamped pair is pulled out, flipped over in the hand and the full side goes in, locked with two taps. */
  rifleClippedMags: exchange({ moves: RIFLE_MOVES.rifleClippedMags,
    release: 'stripped', clearAt: 0.88, spareDelay: 0, approach: 0.42, rockRad: 0.3, spareFrom: [0, 0],
    seat: [-0.02, 0.1], seatTaps: 2, dip: 0, settle: [0.48, 0.95],
    action: { pull: 0.6, lift: true, hand: 'support', work: [0.08, 0.32, 0.34, 0.44] },
  }),

  // Submachine guns.
  /** Brokkr SMG: the empty falls by its own weight, the fresh one is knocked home and the handle on the right is drawn and let go. */
  smgHkSlap: exchange({ moves: SMG_MOVES.smgHkSlap,
    release: 'drops', clearAt: 0.78, approach: 0.5, rockRad: 0.2, spareFrom: [0, 0],
    seat: [-0.02, 0.16], seatTaps: 1, dip: 0, settle: [0.6, 1],
    action: { pull: 1, lift: true, hand: 'support', work: [0.18, 0.4, 0.48, 0.58] },
  }),
  /** Loki M10: the magazine lives in the grip and is swapped fast; the bolt, held open, is let go by a slap on its release. */
  smgGripFed: exchange({ moves: SMG_MOVES.smgGripFed,
    release: 'drops', clearAt: 0.62, approach: 0.45, rockRad: 0, spareFrom: [0, 0],
    seat: [-0.03, 0.13], seatTaps: 1, dip: 0, settle: [0.6, 1],
    action: { pull: 0, lift: false, hand: 'support', work: [0.06, 0.26, 0.28, 0.38] },
  }),
  /** Hel TMP: the handle is locked back first, the magazine is rocked out and in by hand, and the handle is slapped down. */
  smgCloseHold: exchange({ moves: SMG_MOVES.smgCloseHold,
    release: 'stripped', clearAt: 0.64, approach: 0.45, rockRad: 0.6, spareFrom: [0, 0],
    seat: [-0.02, 0.1], seatTaps: 1, dip: 0, settle: [0.6, 1],
    action: { pull: 0, lift: false, hand: 'support', work: [0.05, 0.18, 0.2, 0.28] },
  }),
  /** Valquíria U45: the empty drops free and the handle on the left is drawn its full stroke and released. */
  smgLeftRack: exchange({ moves: SMG_MOVES.smgLeftRack,
    release: 'drops', clearAt: 0.64, approach: 0.48, rockRad: 0.2, spareFrom: [0, 0],
    seat: [-0.02, 0.18], seatTaps: 1, dip: 0, settle: [0.6, 1],
    action: { pull: 1, lift: false, hand: 'support', work: [0.1, 0.44, 0.46, 0.58] },
  }),
  /** Skadi P90: the magazine lies on top, so the empty is lifted off and a fresh one laid on from the front. */
  smgTopPlate: exchange({ moves: SMG_MOVES.smgTopPlate,
    release: 'stripped', clearAt: 0.7, approach: 0.5, rockRad: 0, spareFrom: [0, 0],
    seat: [0, 0.2], seatTaps: 1, dip: 0.3, settle: [0.5, 1],
    action: { pull: 0.7, lift: false, hand: 'support', work: [0.1, 0.4, 0.42, 0.54] },
  }),

  // Sniper rifles.
  /** Mjölnir AWP: the shooting hand lifts the bolt, draws it the full way, drives it home and turns it down. */
  boltTurnDown: exchange({ moves: LONG_GUN_MOVES.boltTurnDown,
    release: 'stripped', clearAt: 0.69, approach: 0.46, rockRad: 0.5, spareFrom: [0, 0],
    seat: [-0.15, 0.25], seatTaps: 1, dip: 0, settle: [0, 0.5],
    action: { pull: 1, lift: true, hand: 'shooting', work: [0.08, 0.39, 0.42, 0.54] },
  }),
  /** Ullr Scout: the magazine stays in; the bolt is held open while five rounds are pushed in from a stripper clip. */
  boltShortThrow: exchange({ moves: LONG_GUN_MOVES.boltShortThrow,
    release: 'stays', clearAt: 0, approach: 0, rockRad: 0, spareFrom: [0, 0],
    seat: [-0.05, 0.14], seatTaps: 1, dip: 0, settle: [0, 0.3],
    action: { pull: 1, lift: true, hand: 'shooting', work: [0.1, 0.26, 0.28, 0.38] },
  }),
  /** Fenrir G3: the handle is pulled up into the notch at the front of its tube and slapped home. */
  sniperSlapHandle: exchange({ moves: LONG_GUN_MOVES.sniperSlapHandle,
    release: 'stripped', clearAt: 0.72, approach: 0.52, rockRad: 0.45, spareFrom: [0, 0],
    seat: [-0.02, 0.2], seatTaps: 1, dip: 0, settle: [0.55, 1],
    action: { pull: 1, lift: true, hand: 'support', work: [0.12, 0.5, 0.52, 0.57] },
  }),
  /** Surtr 550: the empty drops free and the handle on the side is drawn and ridden home, with two taps on the fresh magazine. */
  sniperSideRack: exchange({ moves: LONG_GUN_MOVES.sniperSideRack,
    release: 'drops', clearAt: 0.6, approach: 0.4, rockRad: 0.3, spareFrom: [0, 0],
    seat: [-0.03, 0.1], seatTaps: 2, dip: 0, settle: [0.45, 0.95],
    action: { pull: 0.8, lift: false, hand: 'support', work: [0.08, 0.36, 0.4, 0.6] },
  }),

  // Shotguns.
  /** Trovão 12: rounds pushed up through the port under the receiver, then the forend is worked its full stroke. */
  shellsPumpUnder: {
    kind: 'shells', moves: LONG_GUN_MOVES.shellsPumpUnder, tilt: 0.55, feedFrom: [-2, -16, -6],
    // The forend is ten units ahead of the loading port, so the stroke only starts once the hand has made the trip.
    handLeaves: 0.45,
    close: { pull: 1, lift: false, hand: 'support', work: [0.45, 0.72, 0.72, 0.96] },
  },
  /** Sleipnir: thumb in single rounds, then return directly to the fixed fore-end. */
  shellsThumb: {
    kind: 'shells', moves: LONG_GUN_MOVES.shellsThumb, tilt: 0.5, feedFrom: [-2, -16, -6],
    handLeaves: 0.85,
    close: { pull: 0, lift: false, hand: 'support', work: [0, 0.2, 0.3, 0.5] },
  },
  /** Tempestade X14: laid on its side, rounds are pushed in two at a time and the bolt release shuts it. */
  shellsSideRelease: {
    kind: 'shells', moves: LONG_GUN_MOVES.shellsSideRelease, pairs: true, tilt: 0.1, feedFrom: [13, -3, 3],
    // The release sits on the receiver beside the port, under the thumb that just fed the last round: nothing to reach for.
    handLeaves: 0.9,
    close: { pull: 0.22, lift: false, hand: 'support', work: [0, 0.14, 0.16, 0.3] },
  },

  // Belt, drum and cylinder.
  /** Ragnarök: the feed cover opens, the belt comes off the tray and swings clear, then a fresh box and belt go on. */
  beltBox: {
    kind: 'belt', moves: LONG_GUN_MOVES.beltBox,
    // Leave time between the cover and belt strokes for the hand to cross. The box seats before the hand reaches for the belt.
    coverOpens: [0.08, 0.17], beltLifts: [0.215, 0.3], beltSwingsOut: [0.265, 0.35],
    beltSwingsIn: [0.82, 0.89], beltLays: [0.83, 0.9], coverShutsFrom: 0.93,
    // The draw waits for the hand, which has to come off the cover it just slapped shut before it can take the handle.
    rack: { pull: 1, lift: false, hand: 'support', work: [0.18, 0.46, 0.46, 0.64] },
  },
  /** Azeitadora: the drum swings wide, the spent rounds tip out and fresh ones go in as it turns. */
  drumSwing: { kind: 'drum', moves: LONG_GUN_MOVES.drumSwing, coverOpenAt: 0.85 },
  /** Draupnir .44: the cylinder swings left on its crane, the cases are dumped and six fresh rounds dropped in. */
  cylinderCrane: { kind: 'drum', moves: PISTOL_MOVES.cylinderCrane, coverOpenAt: 0.45, speedloader: true },
} as const satisfies Record<string, ReloadMechanism>;

export type ReloadStyleId = keyof typeof RELOAD_STYLES;

export function reloadStyle(id: ReloadStyleId): ReloadMechanism {
  return RELOAD_STYLES[id];
}