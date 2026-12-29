import { STANCE, realmPairFor, teamPair, type BombPoint } from '@calindra-strike/shared';
import type { BombView } from '../game/bomb.ts';
import type { FlagView } from '../game/flags.ts';
import { CAMERA_MODE_LABEL, chasePose, eyePose, overviewPose, type CameraMode, type FollowedPlayer, type Pose, type RayWorld } from '../game/spectate/camera.ts';

/**
 * The explorer's spectator rows: a stand-in holder walks in the scenery, and the camera can watch it the way a match
 * spectator does (`CameraMode`, the match's own pose functions), carrying a backpack or the defusion laptop on its back.
 */

/** `own` is the explorer's camera (voar or andar). The spectator's free camera is the explorer's flight, so it is not repeated. */
export type SpectateChoice = 'own' | Exclude<CameraMode, 'free'>;

export const SPECTATE_CHOICES: readonly { v: SpectateChoice; label: string }[] = [
  { v: 'own', label: 'minha' },
  { v: 'first', label: CAMERA_MODE_LABEL.first },
  { v: 'chase', label: CAMERA_MODE_LABEL.chase },
  { v: 'orbit', label: CAMERA_MODE_LABEL.orbit },
  { v: 'overview', label: CAMERA_MODE_LABEL.overview },
];

/** The two realms the explorer's backpacks and sides use: a fixed pair, so every scenario looks the same. */
export const SCENARIO_TEAMS = teamPair(realmPairFor(0, 0));

/** What the stand-in carries on its back: nothing, one team's backpack (Eu Entrego) or the laptop (debug defusion). */
export type Carrying = 'none' | 'flag-0' | 'flag-1' | 'laptop';

export const CARRYING_CHOICES: readonly { v: Carrying; label: string }[] = [
  { v: 'none', label: 'nada' },
  { v: 'flag-0', label: `mochila ${SCENARIO_TEAMS[0].of}` },
  { v: 'flag-1', label: `mochila ${SCENARIO_TEAMS[1].of}` },
  { v: 'laptop', label: 'laptop' },
];

export function parseSpectate(tag: string | null): SpectateChoice | null {
  return SPECTATE_CHOICES.find((choice) => choice.v === tag)?.v ?? null;
}

export function parseCarrying(tag: string | null): Carrying | null {
  return CARRYING_CHOICES.find((choice) => choice.v === tag)?.v ?? null;
}

/** Radius of the stand-in's walk and its pace, in units and units per second (tuning values: a slow lap that stays in the open). */
export const CARRIER_WALK_RADIUS_UNITS = 80;
export const CARRIER_WALK_SPEED = 110;

export interface CarrierSpot {
  x: number;
  z: number;
  yaw: number;
  /** Ground speed in units per second, what the avatar's legs read. */
  speed: number;
}

/**
 * Where the stand-in is `seconds` after it started. Standing, it stays on `center` facing `yaw`. Walking, it goes round a
 * circle through `center` and always faces where it goes (an avatar looks along (-sin yaw, -cos yaw)).
 */
export function carrierAt(center: { x: number; z: number; yaw: number }, seconds: number, walking: boolean): CarrierSpot {
  if (!walking) return { ...center, speed: 0 };
  const turn = (CARRIER_WALK_SPEED / CARRIER_WALK_RADIUS_UNITS) * seconds;
  return {
    x: center.x + CARRIER_WALK_RADIUS_UNITS * Math.sin(turn),
    z: center.z + CARRIER_WALK_RADIUS_UNITS * (Math.cos(turn) - 1),
    yaw: Math.atan2(-Math.cos(turn), Math.sin(turn)),
    speed: CARRIER_WALK_SPEED,
  };
}

/** The stand-in as the spectator camera follows a player: upright, on the ground, looking where it walks. */
export function followedStandIn(spot: CarrierSpot, y: number): FollowedPlayer {
  return { x: spot.x, y, z: spot.z, yaw: spot.yaw, pitch: 0, stance: STANCE.STAND, onGround: true, sliding: false, lean: 0 };
}

/**
 * The camera pose for a spectator choice, from the match's own functions. `orbit` turns with the mouse (`view`); `first`
 * sits in the stand-in's eyes; `overview` ignores it. Null for `own`, which the explorer places itself.
 */
export function spectatorPose(
  choice: SpectateChoice,
  followed: FollowedPlayer,
  world: RayWorld,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  view: { yaw: number; pitch: number },
): Pose | null {
  if (choice === 'own') return null;
  if (choice === 'first') return eyePose(followed);
  if (choice === 'overview') return overviewPose(bounds);
  return chasePose(followed, world, choice === 'orbit' ? view : undefined);
}

/** In the first-person view the match hides the followed avatar and everything on its back, so the camera is not inside them. */
export function carrierHidden(choice: SpectateChoice): boolean {
  return choice === 'first';
}

/** What the stand-in's carry looks like to the renderers: the backpack as the snapshot sends it, or the laptop as carried. */
export interface CarriedViews {
  flags: FlagView[];
  bomb: BombView | null;
}

/** Any player id: the stand-in is the only one in the scene, and the views only need the same id on the carrier and the pose lookup. */
export const STAND_IN_ID = 0;

export function carriedViews(carrying: Carrying, bases: readonly BombPoint[], laptopSpot: BombPoint, variant: number): CarriedViews {
  if (carrying === 'laptop') {
    return { flags: [], bomb: { ...laptopSpot, variant, attackers: 0, blackFriday: false, plantByAt: 0, state: 'carried', carrier: STAND_IN_ID } };
  }
  if (carrying === 'none') return { flags: [], bomb: null };
  const team = carrying === 'flag-0' ? 0 : 1;
  const base = bases[team];
  return { flags: base ? [{ ...base, team, state: 'carried', carrier: STAND_IN_ID }] : [], bomb: null };
}
