import { RELOAD_CUE_AT, type ReloadCursor, type WeaponId } from '@calindra-strike/shared';
import { renderSpec } from './weapon-render-spec.ts';
import { type MoveOffsets, type MovesTrack, NO_MOVES, compileMoves, sampleMoves } from './reload-track.ts';
import {
  type ActionClose, type BeltMechanism, type DrumMechanism, type MagazineMechanism, type ReloadMechanism,
  type ShellMechanism, SPARE_APPEARS_DELAY, reloadStyle,
} from './reload-style.ts';

/**
 * What the viewmodel does at one moment of a reload, as unit amounts the
 * weapon's rig scales to its own size. Pure so it can be tested without WebGL.
 */
export interface ReloadPose extends MoveOffsets {
  /** The gun rolls to open the magazine well, 0..1. */
  tilt: number;
  /** The gun lowers a little, 0..1. */
  dip: number;
  /** The old magazine falls out along its axis, 0 seated .. 1 gone. */
  magDrop: number;
  magGone: boolean;
  /** Pitch away from the seated angle, in radians. */
  magPitch: number;
  /** The fresh magazine below the well, 1 far below .. 0 seated. */
  spareLift: number;
  spareVisible: boolean;
  /** Pitch away from the seated angle, in radians. */
  sparePitch: number;
  /** How far the fresh magazine still stands toward the middle of the view, in model units (see `MagazineMechanism.spareFrom`). */
  spareSide: number;
  /** How far it still stands toward the eye, in model units. */
  spareForward: number;
  /** Short jolt as the fresh magazine seats or a shell drops in, 0..1. */
  seatKick: number;
  /** Slide, handle or pump drawn back, 0..1. */
  boltPull: number;
  /** Bolt handle raised before it is pulled, 0..1. */
  boltLift: number;
  /** Shooting hand off the grip and on the bolt handle, 0..1. Only rigs with a grip on the handle use it. */
  boltHand: number;
  /** Supporting hand moves from the magazine grip to the slide or charging handle, 0..1. */
  supportBolt: number;
  /** Supporting hand moves from the magazine it carries to what the gun is fed through, 0..1: the belt gun's tray and cover. */
  supportFeed: number;
  /** Within the feed, 0 the hand is on the tray end of the belt, 1 on the swinging edge of the cover it throws open and shuts. */
  handOnCover: number;
  /** Supporting hand blends from its last grip on the empty magazine to the fresh one, 0..1. */
  spareHand: number;
  /** The shell below the loading port, 1 far below .. 0 at the port. */
  shellLift: number;
  /** How far the supporting hand is from the loading port along the shell's path, 0..1. */
  shellHandLift: number;
  /** Shells pushed into the port from a pair held in the hand, 0 none .. 2 both. */
  shellPush: number;
  /** How far the glove has followed that push, in shells: unlike `shellPush` it eases back while the next pair is fetched. */
  shellStroke: number;
  /** The spent cartridge thrown from the AWP's port, 0 as it leaves .. 1 when it has fallen out of view, -1 when none is in the air. */
  casing: number;
  shellVisible: boolean;
  /** Supporting hand reaches for the magazine or the loading port, 0..1. */
  hand: number;
  /** Feed cover or launcher drum, 0 shut .. 1 wide open. */
  cover: number;
  /** The ammo belt on the feed tray, 0 lifted off it .. 1 laid in. */
  beltLaid: number;
  /** The tray end of the belt, 0 over the tray .. 1 swung out to the left of the gun. */
  beltClear: number;
  /** The launcher's drum spun while it is loaded: 0 .. 1 is one full turn. */
  drumTurn: number;
  /** How full the drum is while a reload loads it, 0 empty .. 1 full, -1 when the reload is not loading it. */
  drumFill: number;
  /** How far the rounds have fallen out of the open drum, 0 .. 1, -1 when it is not being emptied. */
  drumDump: number;
}

export const RESTING_RELOAD_POSE: Readonly<ReloadPose> = {
  ...NO_MOVES,
  tilt: 0,
  dip: 0,
  magDrop: 0,
  magGone: false,
  magPitch: 0,
  spareLift: 1,
  spareVisible: false,
  clipX: 0,
  clipY: 0,
  clipZ: 0,
  clipShow: 0,
  sparePitch: 0,
  spareSide: 0,
  spareForward: 0,
  seatKick: 0,
  boltPull: 0,
  boltLift: 0,
  boltHand: 0,
  supportBolt: 0,
  supportFeed: 0,
  handOnCover: 0,
  spareHand: 0,
  shellLift: 1,
  shellHandLift: 0,
  shellVisible: false,
  shellPush: 0,
  shellStroke: 0,
  casing: -1,
  hand: 0,
  cover: 0,
  beltLaid: 1,
  beltClear: 0,
  drumTurn: 0,
  drumFill: -1,
  drumDump: -1,
};

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (v: number): number => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
/** 0 before `from`, 1 after `to`, smooth in between. */
const ramp = (t: number, from: number, to: number): number => smooth((t - from) / (to - from));
const pulse = (t: number, from: number, to: number): number => Math.sin(Math.PI * clamp01((t - from) / (to - from)));

/** How far the handle is raised before it is drawn back, and how long it takes to drop once it is home (shares of the phase). */
const LIFT_LEAD = 0.08;
const LIFT_FALL = 0.14;
/** The second tap of a two-tap seating is this share of the first, over the same span again. */
const SECOND_TAP = 0.6;

/**
 * When the heel of the hand starts and stops slapping the magazine home, as shares of the in phase: one tap over the gun's own
 * `seat`, and a second of the same length right behind it. Every tap has to land inside the phase, or the kick is cut off
 * mid-slap when the bolt phase takes over and the gun snaps (`client/test/reload-style.test.ts` holds every row to it).
 */
export function seatingWindow({ seat, seatTaps }: MagazineMechanism): readonly [from: number, to: number] {
  const from = RELOAD_CUE_AT.in + seat[0];
  return [from, from + (seat[1] - seat[0]) * seatTaps];
}

/** The slap itself at one moment of the in phase: one pulse, or two with the second a little softer. */
function seatingKick(m: MagazineMechanism, t: number): number {
  const [from, to] = seatingWindow(m);
  const tap = (to - from) / m.seatTaps;
  return pulse(t, from, from + tap) + (m.seatTaps === 2 ? SECOND_TAP * pulse(t, from + tap, to) : 0);
}

/**
 * Shares of the out phase: how early a free-dropping gun's fresh magazine is already in the hand, and how long the hand takes
 * to close on it. Both are slow enough that the hand never jumps on the shortest reload in the roster (tuning values).
 */
const SPARE_LEAD = 0.2;
const HAND_GRAB = 0.18;

/** The moving part at one moment of the stroke that closes the action, `t` running over its phase. */
function actionAt(close: ActionClose, t: number): { pull: number; lift: number } {
  const [drawFrom, drawTo, homeFrom, homeTo] = close.work;
  const pull = close.pull * ramp(t, drawFrom, drawTo) * (1 - ramp(t, homeFrom, homeTo));
  const lift = close.lift ? ramp(t, Math.max(0, drawFrom - LIFT_LEAD), drawFrom) * (1 - ramp(t, homeTo, homeTo + LIFT_FALL)) : 0;
  return { pull, lift };
}

/**
 * A gun topped up from a stripper clip: its magazine stays put. The shooting hand works the bolt open at the start and shut at the
 * end, and the supporting hand is away from its grip from the moment it fetches the clip until the clip is empty. The clip itself,
 * the open bolt and the gun's turn are the style's track.
 */
function clipPose({ phase, t }: ReloadCursor, m: MagazineMechanism): ReloadPose {
  const pose = { ...RESTING_RELOAD_POSE };
  if (phase === 'out') {
    pose.boltHand = ramp(t, 0, 0.24) * (1 - ramp(t, 0.44, 0.62));
    pose.hand = ramp(t, 0.42, 0.72);
  }
  if (phase === 'in') {
    pose.hand = 1 - ramp(t, 0.8, 1);
    pose.boltHand = ramp(t, 0.7, 1);
    pose.seatKick = seatingKick(m, t);
  }
  if (phase === 'bolt') pose.boltHand = 1 - ramp(t, 0.6, 0.95);
  return pose;
}

function magazinePose(cursor: ReloadCursor, m: MagazineMechanism): ReloadPose {
  if (m.release === 'stays') return clipPose(cursor, m);
  const { phase, t } = cursor;
  const pose = { ...RESTING_RELOAD_POSE };
  const { clearAt, approach, rockRad, release, settle, seat, seatTaps, spareFrom, action } = m;
  const [inward, forward] = spareFrom;
  const released = RELOAD_CUE_AT.out;
  const seated = RELOAD_CUE_AT.in;
  const drops = release === 'drops';
  const supportWorks = action.hand === 'support';
  switch (phase) {
    case 'out': {
      // `drops`: the hand comes up with the fresh magazine while the empty is still falling. `stripped`: the same hand pulls
      // the empty out, lets it go and comes back with the fresh one. Either way it is on the magazine the player can see.
      const spareAt = drops ? Math.max(0.02, clearAt - SPARE_LEAD) : clearAt + (m.spareDelay ?? SPARE_APPEARS_DELAY);
      pose.tilt = ramp(t, 0, released);
      pose.magGone = t >= clearAt;
      pose.spareVisible = t >= spareAt;
      pose.spareLift = 1 - (1 - approach) * ramp(t, spareAt, 1);
      pose.magDrop = drops ? ramp(t, released, clearAt) ** 2 : ramp(t, 0.47, clearAt);
      pose.magPitch = rockRad * ramp(t, released, clearAt);
      pose.sparePitch = rockRad;
      pose.hand = drops ? ramp(t, spareAt, spareAt + HAND_GRAB) : ramp(t, 0.05, released);
      // A stripped magazine's drop and pitch stop at clearAt. The hand holds that release point until the spare appears,
      // then crosses to the spare before it starts into the well. A free drop sends the hand straight to the spare.
      pose.spareHand = drops ? 1 : ramp(t, spareAt, 1);
      break;
    }
    case 'in':
      pose.tilt = 1;
      pose.magGone = true;
      pose.spareVisible = true;
      pose.spareHand = 1;
      pose.spareLift = approach * (1 - ramp(t, 0, seated));
      pose.sparePitch = rockRad * (1 - ramp(t, 0.35, seated));
      pose.seatKick = seatingKick(m, t);
      pose.hand = 1;
      pose.supportBolt = supportWorks ? ramp(t, seated + 0.04, 1) : 0;
      // The shooting hand starts for the bolt before the phase begins, so it is already there when the bolt phase opens.
      pose.boltHand = supportWorks ? 0 : ramp(t, 0.6, 1);
      break;
    case 'bolt': {
      pose.tilt = 1 - ramp(t, settle[0], settle[1]);
      pose.magGone = true;
      pose.spareVisible = true;
      pose.spareHand = 1;
      pose.spareLift = 0;
      const worked = actionAt(action, t);
      pose.boltPull = worked.pull;
      pose.boltLift = worked.lift;
      pose.boltHand = supportWorks ? 0 : 1 - ramp(t, 0.65, 0.97);
      pose.hand = 1 - ramp(t, 0.54, 0.93);
      pose.supportBolt = supportWorks ? 1 : 0;
      break;
    }
  }
  pose.spareSide = inward * pose.spareLift;
  pose.spareForward = forward * pose.spareLift;
  pose.dip = m.dip * pose.tilt;
  return pose;
}

function shellPose({ phase, t, shell }: ReloadCursor, m: ShellMechanism, shells: number): ReloadPose {
  const pose = { ...RESTING_RELOAD_POSE };
  if (phase === 'shell' && m.pairs) return pairPose(t, shell, shells, m);
  if (phase === 'pump' && m.pairs) pose.shellStroke = 2;
  switch (phase) {
    case 'start':
      pose.tilt = m.tilt * ramp(t, 0, 1);
      pose.hand = ramp(t, 0, 1);
      pose.shellHandLift = 1;
      break;
    case 'shell':
      pose.tilt = m.tilt;
      pose.hand = 1;
      pose.shellVisible = t < RELOAD_CUE_AT.shell;
      pose.shellLift = 1 - ramp(t, 0, RELOAD_CUE_AT.shell);
      pose.shellHandLift = pose.shellLift;
      if (shell + 1 < shells) pose.shellHandLift += ramp(t, RELOAD_CUE_AT.shell, 1);
      pose.seatKick = 0.5 * pulse(t, RELOAD_CUE_AT.shell, 1);
      break;
    case 'pump': {
      const worked = actionAt(m.close, t);
      pose.tilt = m.tilt * (1 - ramp(t, 0, 0.6));
      // The hand comes off the loading port onto what it works before the stroke draws, so the gun is never pumped from the
      // port with the glove a hand's reach behind the forend.
      pose.hand = 1 - ramp(t, 0, m.handLeaves);
      pose.boltPull = worked.pull;
      pose.boltLift = worked.lift;
      break;
    }
  }
  pose.dip = 0.5 * pose.tilt;
  return pose;
}

/** Shares of a pair's two steps: the pair is up at the port, the thumb starts pushing and the second shell is home (tuning values). */
const PAIR = { arrived: 0.3, frontHome: 0.48, rearHome: 0.925 } as const;
/** How far the gun rolls and drops as a pair goes in: radians and model units (tuning values). */
const PAIR_ROCK = { roll: 0.16, up: -1.2 } as const;

/**
 * Two shells at a time, one behind the other. A pair lasts two of the sim's shell steps, so each shell goes home on its own
 * click, in one push; an odd last shell comes alone, where the rear one would be.
 */
function pairPose(t: number, shell: number, shells: number, m: ShellMechanism): ReloadPose {
  const pose = { ...RESTING_RELOAD_POSE };
  const second = shell % 2 === 1;
  const single = !second && shell + 1 >= shells;
  const u = single ? t : ((second ? 1 : 0) + t) / 2;
  const from = single ? 1 : 0;
  const rearPush = ramp(u, PAIR.frontHome, PAIR.rearHome);
  const push = single ? 1 + rearPush : ramp(u, PAIR.arrived, PAIR.frontHome) + rearPush;
  const lift = 1 - ramp(u, 0, PAIR.arrived);
  pose.tilt = m.tilt;
  pose.hand = 1;
  pose.shellVisible = push < 2;
  pose.shellPush = push;
  // The glove comes back from the last push while it fetches the next pair.
  const back = shell === 0 ? 0 : 2 - from;
  pose.shellStroke = push + back * (1 - ramp(u, 0, PAIR.arrived));
  pose.shellLift = lift;
  // The first pair comes up with the hand, which the start phase has already sent down to fetch it.
  const fetching = shell === 0 ? lift : pulse(u, 0, PAIR.arrived);
  pose.shellHandLift = fetching;
  const rock = pulse(u, PAIR.arrived, 1);
  pose.gunRoll = PAIR_ROCK.roll * rock;
  pose.gunUp = PAIR_ROCK.up * rock;
  pose.seatKick = 0.5 * rock;
  pose.dip = 0.5 * pose.tilt;
  return pose;
}

/** Share of the machine gun's out phase the ammunition box takes to fall clear, so the belt hanging from it does not jump. */
const BOX_FALL_SPAN = 0.3;

/**
 * Machine gun. Out: the cover opens, the belt end lifts off the tray and is swung out clear of the receiver, and only then does
 * the box fall with it. In: the fresh box seats first (the clack at RELOAD_CUE_AT.in), the belt end swings back over the tray,
 * is set down, and the cover is slapped shut in the last stretch.
 *
 * `supportFeed` says where the glove is through all of it: on the tray and cover while they are worked, and on the box only
 * while it is being carried, so nothing opens, lays itself down or shuts with no hand on it. `handOnCover` splits the feed
 * between the two parts that move, so the glove rides the belt end off and back onto the tray and the cover's edge round its
 * hinge, rather than standing beside the receiver while they move themselves.
 */
function beltPose({ phase, t }: ReloadCursor, m: BeltMechanism): ReloadPose {
  const pose = { ...RESTING_RELOAD_POSE };
  const spareAppears = RELOAD_CUE_AT.out + BOX_FALL_SPAN;
  switch (phase) {
    case 'out': {
      const dropped = clamp01((t - RELOAD_CUE_AT.out) / BOX_FALL_SPAN);
      pose.tilt = ramp(t, 0, 0.3);
      // The hand leaves the handguard for the cover first: it is on it before the cover starts to swing.
      pose.hand = ramp(t, 0, m.coverOpens[0]);
      pose.magDrop = dropped * dropped;
      pose.magGone = dropped >= 1;
      pose.spareVisible = t >= spareAppears;
      pose.spareLift = 1 - 0.75 * ramp(t, spareAppears, 1);
      pose.cover = ramp(t, m.coverOpens[0], m.coverOpens[1]);
      pose.beltLaid = 1 - ramp(t, m.beltLifts[0], m.beltLifts[1]);
      pose.beltClear = ramp(t, m.beltSwingsOut[0], m.beltSwingsOut[1]);
      // The hand opens the cover and takes the belt off the tray; it leaves only once the fresh box is in view to be carried,
      // so it never follows the empty one down.
      pose.supportFeed = 1 - ramp(t, spareAppears, 1);
      pose.handOnCover = 1 - ramp(t, m.coverOpens[1], m.beltLifts[0]);
      pose.spareHand = 1;
      break;
    }
    case 'in':
      pose.magGone = true;
      pose.spareVisible = true;
      pose.spareHand = 1;
      pose.tilt = 1 - 0.2 * ramp(t, RELOAD_CUE_AT.in, 1);
      // The hand stays on the gun right through: it carries the box in, then lays the belt and slaps the cover shut.
      pose.hand = 1;
      pose.spareLift = 0.25 * (1 - ramp(t, 0, RELOAD_CUE_AT.in));
      pose.seatKick = pulse(t, RELOAD_CUE_AT.in, 1);
      pose.beltClear = 1 - ramp(t, m.beltSwingsIn[0], m.beltSwingsIn[1]);
      pose.beltLaid = ramp(t, m.beltLays[0], m.beltLays[1]);
      pose.cover = 1 - ramp(t, m.coverShutsFrom, 1);
      // Once the box has clacked home the hand goes back to the belt end, lays it on the tray and slaps the cover down.
      pose.supportFeed = ramp(t, RELOAD_CUE_AT.in, m.beltSwingsIn[0]);
      // Having set the belt down it sweeps on to the cover's edge and takes it with it.
      pose.handOnCover = ramp(t, m.beltLays[1], m.coverShutsFrom);
      break;
    case 'bolt': {
      pose.magGone = true;
      pose.spareVisible = true;
      pose.spareHand = 1;
      // It leaves the cover for the handle, so it is still on the cover where the in phase left it.
      pose.handOnCover = 1;
      pose.spareLift = 0;
      pose.tilt = 0.8 * (1 - ramp(t, 0, 0.5));
      const worked = actionAt(m.rack, t);
      pose.boltPull = worked.pull;
      pose.boltLift = worked.lift;
      // The same hand slides off the shut cover onto the charging handle, draws it, and comes back to the handguard.
      pose.supportFeed = 1;
      pose.supportBolt = ramp(t, 0, m.rack.work[0]);
      pose.hand = 1 - ramp(t, 0.7, 0.95);
      break;
    }
  }
  pose.dip = 0.5 * pose.tilt;
  return pose;
}

/**
 * Shares of the revolver's in phase: the speedloader travels to the cylinder, lets go of the rounds on the clack
 * (`RELOAD_CUE_AT.in`) and is pulled away again.
 */
const LOADER_PATH = { from: 0.25, seated: RELOAD_CUE_AT.in, away: 0.8, gone: 0.97 } as const;

/** The revolver's in phase: `spareLift` is the speedloader's distance, `supportFeed` how far the hand is on it. */
function speedloaderIn(pose: ReloadPose, t: number): void {
  const { from, seated, away, gone } = LOADER_PATH;
  pose.spareVisible = t < gone;
  pose.spareLift = t < away ? 1 - ramp(t, from, seated) : ramp(t, away, gone);
  pose.drumFill = t >= seated ? 1 : 0;
  pose.supportFeed = ramp(t, 0, from) * (1 - ramp(t, away, 1));
  pose.seatKick = 0.5 * pulse(t, seated, 1);
}

function drumPose({ phase, t }: ReloadCursor, m: DrumMechanism): ReloadPose {
  const pose = { ...RESTING_RELOAD_POSE };
  if (phase === 'out') {
    pose.cover = ramp(t, m.speedloader ? 0.1 : RELOAD_CUE_AT.out, m.coverOpenAt);
    pose.drumDump = ramp(t, 0.45, 1);
  }
  if (phase === 'in') {
    pose.cover = 1;
    if (m.speedloader) speedloaderIn(pose, t);
    else {
      pose.drumFill = ramp(t, 0.1, 0.9);
      pose.drumTurn = pose.drumFill;
    }
  }
  if (phase === 'bolt') {
    pose.cover = 1 - ramp(t, RELOAD_CUE_AT.bolt, 0.45);
    pose.drumFill = 1;
    // The revolver's cylinder never turned while it was fed, so it stays where it is.
    pose.drumTurn = m.speedloader ? 0 : 1;
  }
  pose.hand = phase === 'out' ? ramp(t, 0, RELOAD_CUE_AT.out)
    : phase === 'bolt' ? 1 - ramp(t, 0.45, 1) : 1;
  pose.tilt = pose.hand * 0.7;
  pose.dip = pose.tilt * 0.5;
  return pose;
}

/** The mechanism a weapon's reload shows, from its render spec's `reload` style. */
export function reloadMechanism(weapon: WeaponId): ReloadMechanism {
  return reloadStyle(renderSpec(weapon).reload);
}

/** Adds a style's own track to the pose it already has, for the gun in `lane` (0, or 1 for the Corvos' second gun). */
function withMoves(pose: ReloadPose, track: MovesTrack | undefined, cursor: ReloadCursor, lane: 0 | 1, shells = 1): ReloadPose {
  if (track) sampleMoves(compileMoves(track, lane), cursor, pose, shells);
  return pose;
}

export function reloadPose(cursor: ReloadCursor | null, weapon: WeaponId, reloadShells = 0, lane: 0 | 1 = 0): ReloadPose {
  if (!cursor) return RESTING_RELOAD_POSE;
  const mechanism = reloadMechanism(weapon);
  switch (mechanism.kind) {
    case 'magazine': return withMoves(magazinePose(cursor, mechanism), mechanism.moves, cursor, lane);
    case 'shells': return withMoves(shellPose(cursor, mechanism, reloadShells), mechanism.moves, cursor, lane, reloadShells);
    case 'belt': return withMoves(beltPose(cursor, mechanism), mechanism.moves, cursor, lane);
    case 'drum': return withMoves(drumPose(cursor, mechanism), mechanism.moves, cursor, lane);
    case 'none': return RESTING_RELOAD_POSE;
  }
}

/** Offset from the loading port to where the hand picks a round up, for a gun fed one round at a time; null for every other gun. */
export function shellPickupOf(weapon: WeaponId): readonly [number, number, number] | null {
  const mechanism = reloadMechanism(weapon);
  return mechanism.kind === 'shells' ? mechanism.feedFrom : null;
}

/** Shares of the AWP bolt cycle after a shot, CS 1.6 style: the kick settles, the gun rolls, the bolt is worked, it returns. */
const BOLT_CYCLE = {
  rollFrom: 0.08,
  rollIn: 0.22,
  reachFrom: 0.08,
  workFrom: 0.2,
  releaseFrom: 0.72,
  releaseTo: 0.86,
  workTo: 0.82,
  rollOut: 0.84,
  roll: 0.55,
  /** Share of the bolt's work when the spent cartridge is thrown, from the draw back until the handle is on its way home. */
  casingFrom: 0.22,
  casingTo: 0.8,
} as const;

/** The stroke the shooting hand works between two bolt-action shots: the same lift, draw and drive as a reload's. */
const SHOT_BOLT: ActionClose = { pull: 1, lift: true, hand: 'shooting', work: [0.1, 0.4, 0.4, 0.58] };

/** How far the spent cartridge has flown, 0..1, for the bolt's work `u` (0..1), or -1 while none is in the air. */
function casingFlight(u: number): number {
  const { casingFrom, casingTo } = BOLT_CYCLE;
  return u >= casingFrom && u < casingTo ? (u - casingFrom) / (casingTo - casingFrom) : -1;
}

/**
 * The gun between two AWP shots, t running 0..1 over the bolt cycle: it rolls to show the action, the shooting hand takes
 * the handle, lifts it, draws it back and pushes it home, goes back to the grip, then the gun settles. Null outside the cycle.
 */
export function boltCyclePose(t: number): ReloadPose | null {
  if (t < 0 || t >= 1) return null;
  const c = BOLT_CYCLE;
  const roll = ramp(t, c.rollFrom, c.rollIn) * (1 - ramp(t, c.rollOut, 1));
  const u = (t - c.workFrom) / (c.workTo - c.workFrom);
  const worked = actionAt(SHOT_BOLT, u);
  return {
    ...RESTING_RELOAD_POSE,
    tilt: c.roll * roll,
    dip: 0.35 * roll,
    boltPull: t < c.workFrom ? 0 : worked.pull,
    boltLift: t < c.workFrom ? 0 : worked.lift,
    boltHand: ramp(t, c.reachFrom, c.workFrom) * (1 - ramp(t, c.releaseFrom, c.releaseTo)),
    casing: casingFlight(u),
  };
}
