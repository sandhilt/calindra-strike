import { WEAPON, WEAPONS, shotGain, weaponDef, type WeaponId } from '@calindra-strike/shared';
import { TRACER_EVERY } from './belt-anim.ts';
import {
  BELT_ROUND, BELT_TRACER, BUCKSHOT, CASING_BRASS, CASING_SHELL, SINGLE_TRACER,
  SNIPER_ROUND, SNIPER_VAPOR, SUPPRESSED_FLASH_SCALE, SUPPRESSED_TRACER, type ProjectileRule,
} from './fx-tuning.ts';
import type { KickFeel } from './kick-anim.ts';
import type { GunPlacement } from './weapon-placement.ts';
import type { RuneId } from './runes.ts';
import type { ReloadStyleId } from './reload-style.ts';
import { AMMO_PIP_WIDTH_UNITS } from './ammo-pips.ts';
import type { ShotVoice } from '../sound-packs/voices.ts';

type Point = readonly [x: number, y: number, z: number];
type Box = readonly [width: number, height: number, length: number, y: number, z: number];
type Cylinder = readonly [radius: number, length: number, y: number, z: number];
type Furniture = 'poly' | 'wood' | 'gun2' | 'steel';
type Stock = { shape: Box; finish: Furniture; pitch?: number; kind: 'fixed' | 'skeleton' };
type CurvedMagazine = {
  kind: 'curved'; y: number; z: number; pitch: number; curve: number;
  /** Two magazines clamped side by side, the second one upside down, pivoting about the pair's middle (the Odin's). */
  clamped?: true;
};
type StraightMagazine = { kind: 'straight'; shape: Magazine };
type Magazine = readonly [width: number, height: number, length: number, y: number, z: number, pitch: number];
type SmgMagazine = StraightMagazine | { kind: 'top'; shape: Magazine; sight: Box };
type FrameSegment = readonly [...Box, x?: number];
type SmgStock = Stock | { frame: readonly FrameSegment[]; finish: Furniture };

interface CasingSpec {
  variant: number;
  scale: number;
  port: Point;
  /** The pooled world effect projects its origin back from the rendered muzzle. */
  backFromMuzzleUnits: number;
}

/** The finishes a gun part can take; `weapons3d.ts` maps each to its material. */
export type Finish = 'gun' | 'gun2' | 'poly' | 'steel' | 'wood' | 'bronze' | 'bone' | 'ash' | 'raven' | 'lime';
/** A box on the gun: width, height, depth, then its centre, in model units. `rot` turns it about x, y and z (radians). */
type Box3D = readonly [width: number, height: number, depth: number, x: number, y: number, z: number];
/** A box part. `sight` marks the sight parts, whose top is the gun's `sightTop`. */
export interface Block { finish: Finish; box: Box3D; rot?: Point; sight?: true }
export type PistolPlace = 'slide' | 'frame' | 'magazine';
/** A four-sided point (its base radius and length, then its centre) that points at the muzzle. */
type ConePart = { place: PistolPlace; finish: Finish; cone: readonly [radius: number, length: number, x: number, y: number, z: number] };
/** The glyph's thin box is this deep (model units), and sits centred on the face plane, so half of it stands proud. */
export const RUNE_DEPTH_UNITS = 0.12;

/** A rune engraved in a side face of the gun: `x` is the centre plane of its thin box, `side` 1 for the right face and -1 for the left. */
export type EngraveMark = { engrave: RuneId; size: number; x: number; y: number; z: number; side: 1 | -1 };

/**
 * A rune flush on a side face: its outer surface sits on the face at `face` (x, the face's plane), so it adds nothing to the model's
 * bounds. `size` is the glyph's height, `y` and `z` its centre.
 */
export function engraveOn(face: number, side: 1 | -1, engrave: RuneId, size: number, y: number, z: number): EngraveMark {
  return { engrave, size, x: face - side * RUNE_DEPTH_UNITS / 2, y, z, side };
}

export type PistolPart = (Block & { place: PistolPlace }) | ConePart | EngraveMark;

export interface GeometryByFamily {
  revolver: {
    frame: Box; barrel: Cylinder; underlug: Box; grip: Box;
    cylinder: { chambers: number; radius: number; length: number; y: number; z: number };
  };
  pistol: {
    receiver: Box; barrel: Cylinder; magazine: Magazine;
    /** The slide's finish when it is not the gunmetal of the others (the Huginn's raven slide). */
    slideFinish?: Finish;
    /** The named parts that dress the pistol: the slide, the frame and the magazine each take some. */
    style: Readonly<Record<string, PistolPart>>;
  };
  smg: {
    receiver: Box; barrel: Box; stock: SmgStock; magazine: SmgMagazine;
    /** The charging handle stands on the left of the receiver, facing the eye and the supporting hand, at this height (HK style). */
    leftHandleY?: number;
  };
  rifle: {
    receiver: Box; barrel: Box; stock: Stock; handguard: Box; furniture: Furniture;
    /** 'none' leaves the sight to the spec's `dot`, the reflex sight on the receiver. */
    optic: 'none' | 'iron' | { kind: 'carry'; span: number; z: number } | { kind: 'scope'; shape: Cylinder };
    magazine: CurvedMagazine | StraightMagazine;
    foregrip?: Box;
    handguardTrim?: Box;
    /** A slotted flat-top rail along the receiver and handguard with a front sight post on the barrel (the M4's look). */
    flatTop?: FlatTop;
    /** A stripper clip the supporting hand presses in from above: its seat on the receiver, in model units. */
    clip?: [number, number, number];
    /** A T-shaped charging handle on top of the receiver at this z, instead of the side handle (the Freyr's). */
    topHandle?: number;
    /** A round pin in a slot on the left of the receiver at this height, instead of the side handle (the Forja R7's). */
    leftPinY?: number;
  };
  shotgun: { receiver: Box; barrel: Box; stock: Stock | { kind: 'folded' }; handguard: Box; furniture: Furniture; magazine: Box; /** A side-loading port under the receiver, fed two shells at a time. */ loadingPort?: boolean };
  sniper: {
    receiver: Box; barrel: Box; stock: Stock; optic: Cylinder; magazine: Magazine;
    /** How the scope's glass is drawn: `ScopeGlass`. */
    glass: ScopeGlass;
    action?: 'self-loading'; handguard?: Box; floorplate?: Box;
    /** A stripper clip the supporting hand presses in from above: its seat on the receiver, in model units. */
    clip?: [number, number, number];
  };
  lmg: { receiver: Box; barrel: Box; stock: Stock; handguard: Box; magazine: Magazine };
}

/** The slotted rail runs from z `from` (rear) to z `to` (front); the front sight post stands on the barrel at z `sightZ`. */
export interface FlatTop {
  from: number;
  to: number;
  sightZ: number;
}

/**
 * The glass of a scope. `coated` is the dark blue-green lens over a solid tube (the rifles' scopes). The two green ones leave the tube open, so
 * the scene shows through, tinted: `green` is the deeper tint, `green-ringed` the lighter one with a lime ring round each lens.
 */
export type ScopeGlass = 'coated' | 'green' | 'green-ringed';

type GeometrySpec = {
  [Family in keyof GeometryByFamily]: { family: Family; geometry: GeometryByFamily[Family] }
    & (Family extends 'pistol' ? { dual?: { leftOffset: Point } } : { dual?: never })
}[keyof GeometryByFamily];

/**
 * A reflex sight standing on the gun: `rail` is the model height it stands on, `z` its middle along the gun, `scale` its size
 * next to the rifle's (1), and `rune` the rune drawn as its reticle. `reflex` builds it together with the `sightTop` that puts the
 * rune's origin, the aim point, on the eye line.
 */
export interface ReflexMount {
  rail: number;
  z: number;
  scale: number;
  /** The lit rune that is the sight's reticle. */
  rune: RuneId;
}

/** How far the aim point sits above its rail at scale 1 (model units): the R7's rune is 6.2 up on a receiver that tops out at 4. */
export const REFLEX_RISE_UNITS = 2.2;

export function reflex(rail: number, z: number, scale: number, rune: RuneId): { dot: ReflexMount; sightTop: number } {
  return { dot: { rail, z, scale, rune }, sightTop: rail + REFLEX_RISE_UNITS * scale };
}

export type RenderSpec = (GeometrySpec | { family: 'melee' | 'special'; dual?: never }) & {
  muzzle: Point;
  /** Model units above the weapon origin, at the top of the sight or centre of the dot. */
  sightTop: number;
  /** The reflex sight on the gun, when it has one: its `ads.kind` is then 'dot'. Set with `reflex`, which also gives `sightTop`. */
  dot?: ReflexMount;
  /** Iron sights of a gun whose sight is not on the pistol slide: built on the gun's root, so they stay still. The top of the `sight` parts is `sightTop`. */
  sights?: readonly Block[];
  /** Runes engraved on the gun's side faces, built on its root (so they stay still): `engraveOn` puts one flush on a face. A pistol's runes go in its slide's `style` instead. */
  runes?: readonly EngraveMark[];
  /** The ammo indicator's place, when the default spot (`ammoPipsOf`) is covered by a sight, scope or handle. */
  ammoPips?: AmmoPipsMount;
  casing: CasingSpec | null;
  smoke: { heatPerShot: number; sizeScale: number } | null;
  tracer: ProjectileRule;
  voice: ShotVoice | null;
  placement: GunPlacement;
  kick: KickFeel;
  /** The mechanism its reload shows, from `RELOAD_STYLES`: no two guns of a category share one. */
  reload: ReloadStyleId;
  reloadFraming?: { roll: number; dip: number };
  reloadRiseUnits?: number;
  shotMotion?: 'slide' | 'bolt';
  exchangeFraming?: { left: number; up: number; yaw: number; roll: number };
  supportGrip?: Point;
  magazineGrip?: Point;
  magazineDropRoll?: number;
  flashSize?: number;
};

export type RenderFamily = RenderSpec['family'];

const HAMMER: GunPlacement = { position: [7.5, -5.5, -19.5], rotation: [0.12, -0.3, 0.25], scale: 0.5 };
const PISTOL: GunPlacement = { position: [5.2, -5.6, -15], rotation: [0, 0.05, 0], scale: 0.62 };
const MGL: GunPlacement = { position: [6.5, -7.6, -15.5], rotation: [0, 0.06, 0], scale: 0.62 };
/** The shield is held out to the left, so the sidearm in the right hand has the right half of the view. Tuning values. */
const SHIELD: GunPlacement = { position: [-6.5, -4.5, -14], rotation: [0, 0.2, 0], scale: 0.62 };
export const LONG_GUN: GunPlacement = { position: [6, -6.4, -13], rotation: [0, 0.045, 0], scale: 0.62 };

/** The shield's grip (the back hub, where the left hand closes) and its top edge, in model units. */
const SHIELD_GRIP: Point = [0, 0, 2.6];
const SHIELD_TOP_UNITS = 14.7;

const THUMP_MAX = 1.8;
const THUMP_FALL_PER_S = 7;

const jolt = (perShot: number): KickFeel => ({
  thumpPerShot: perShot,
  thumpMax: THUMP_MAX,
  thumpFallPerS: THUMP_FALL_PER_S,
  pushPerShot: 0,
  pushMax: 0,
  pushEasePerS: 1,
});

/**
 * The machine gun fires twelve rounds a second. The thump is small and dies out within one shot interval (about 3 frames at 60 fps),
 * so each round still shows, and the push climbs to about 0.35 over the first second of a burst and holds there.
 */
const MACHINE_GUN_THUMP_FALL_PER_S = 3.6;
const MACHINE_GUN: KickFeel = {
  thumpPerShot: 0.18,
  thumpMax: 0.4,
  thumpFallPerS: MACHINE_GUN_THUMP_FALL_PER_S,
  pushPerShot: 0.08,
  pushMax: 0.5,
  pushEasePerS: 2.4,
};

/**
 * Burst weapons (Skuld G18, Freyr F2) fire three rounds `BURST_ROUND_GAP_MS` (60 ms) apart via `ShotFx`.
 * A small thump that dies inside one gap plus a rolling push that builds across the three rounds and eases
 * off after makes the burst flow smoothly instead of snapping three full jolts in a row. Tuning values.
 */
const BURST_THUMP_FALL_PER_S = 3;
const BURST_PUSH_EASE_PER_S = 4.5;
const burstKick = (thumpPerShot: number, pushPerShot: number, pushMax: number): KickFeel => ({
  thumpPerShot,
  thumpMax: thumpPerShot * 1.5,
  thumpFallPerS: BURST_THUMP_FALL_PER_S,
  pushPerShot,
  pushMax,
  pushEasePerS: BURST_PUSH_EASE_PER_S,
});

export const DEFAULT_KICK = jolt(0.7);
const HEAVY_KICK = jolt(1.6);
const LONG_GUN_EXCHANGE = { left: 0.5, up: 3, yaw: 0.5, roll: 0.3 };
/** The Forja R7 is not raised for its reload, so it stays out of the middle of the view (tuning values). */
const LOW_EXCHANGE = { left: -1, up: 0, yaw: 0.3, roll: 0.3 };
export const RIFLE_DOT_HEIGHT_UNITS = 4 + REFLEX_RISE_UNITS;
/** The ring sight is a little smaller on a submachine gun than on the rifle (scale 1). Tuning value. */
const SMG_REFLEX_SCALE = 0.9;
/** The top of the lime rail along the straight-magazine submachine guns, which the sight stands on (model units). */
const SMG_RAIL_TOP = 4.1;
/** The sight line of the submachine guns with iron sights, in model units (their rear notch and front post top out here). */
const SMG_SIGHT_TOP_UNITS = 5.3;

/** Iron sights for a straight-magazine submachine gun: a rear notch on the lime rail and a front post with a lime insert, topped at the sight line. */
function smgSights(frontZ: number): readonly Block[] {
  const height = SMG_SIGHT_TOP_UNITS - SMG_RAIL_TOP;
  const mid = (SMG_SIGHT_TOP_UNITS + SMG_RAIL_TOP) / 2;
  return [
    { finish: 'gun', box: [0.5, height, 2.2, -0.7, mid, 0], sight: true },
    { finish: 'gun', box: [0.5, height, 2.2, 0.7, mid, 0], sight: true },
    { finish: 'gun', box: [0.5, height - 0.25, 0.6, 0, mid - 0.125, frontZ], sight: true },
    { finish: 'lime', box: [0.5, 0.25, 0.6, 0, SMG_SIGHT_TOP_UNITS - 0.125, frontZ], sight: true },
  ];
}

/** The feather ribs on the sides of a raven slide: a pair at each z, slanted back in the side plane. */
function featherRibs(zs: readonly number[]): Record<string, PistolPart> {
  const ribs: Record<string, PistolPart> = {};
  zs.forEach((z, i) => {
    ribs[`featherLeft${i}`] = { place: 'slide', finish: 'raven', box: [0.12, 0.8, 0.3, -0.85, 2.2, z], rot: [0.4, 0, 0] };
    ribs[`featherRight${i}`] = { place: 'slide', finish: 'raven', box: [0.12, 0.8, 0.3, 0.85, 2.2, z], rot: [0.4, 0, 0] };
  });
  return ribs;
}

const CASING_WORLD_BACK_UNITS = 10;
function casing(variant: number, scale: number, port: Point): CasingSpec {
  return { variant, scale, port, backFromMuzzleUnits: CASING_WORLD_BACK_UNITS };
}

const SINGLE_ROUND: ProjectileRule = { standard: SINGLE_TRACER };
const TRACER = {
  melee: { standard: { ...SINGLE_TRACER, pelletsPerShot: 0 } },
  shotgun: (pelletsPerShot: number): ProjectileRule => ({
    standard: { ...SINGLE_TRACER, pelletsPerShot: 3 },
    high: { pelletsPerShot, style: BUCKSHOT, aim: 'shot' },
  }),
  sniper: {
    standard: SINGLE_TRACER,
    high: { ...SINGLE_TRACER, style: SNIPER_ROUND, trail: SNIPER_VAPOR },
  },
  lmg: {
    standard: SINGLE_TRACER,
    high: { ...SINGLE_TRACER, style: BELT_ROUND },
    accent: { everyNthShot: TRACER_EVERY, pattern: { ...SINGLE_TRACER, style: BELT_TRACER } },
  },
};

const SMG_PRESENTATION = {
  family: 'smg',
  tracer: SINGLE_ROUND,
  placement: LONG_GUN,
  sightTop: SMG_SIGHT_TOP_UNITS,
  flashSize: 9,
} satisfies Partial<RenderSpec>;

const RENDER_PISTOL = {
  family: 'pistol',
  muzzle: [0, 2, -6.8],
  sightTop: 3.4,
  casing: casing(CASING_BRASS.variant, 1, [0.8, 2, -1.5]),
  smoke: { heatPerShot: 0.3, sizeScale: 1 },
  voice: { noiseFreq: 2400, noiseQ: 0.9, decay: 0.09, thump: 140, thumpDecay: 0.06, tail: 0.25, gain: 0.55, crack: 3200 },
  tracer: SINGLE_ROUND,
  shotMotion: 'slide',
  reload: 'pistolSlideStop',
  geometry: {
    receiver: [1.6, 1.8, 8, 2, -2.5],
    barrel: [0.56, 4, 2, -4.12],
    magazine: [1.1, 4.4, 1.8, -2.4, 0.9, -0.25],
    style: {
      frontSight: { place: 'slide', finish: 'lime', box: [0.5, 0.5, 0.5, 0, 3.1, -6.1] },
      stripe: { place: 'slide', finish: 'lime', box: [1.7, 0.35, 5, 0, 1.4, -3] },
      frame: { place: 'frame', finish: 'poly', box: [1.5, 1.2, 6.9, 0, 0.6, -2.05] },
      grip: { place: 'frame', finish: 'poly', box: [1.5, 4.6, 2.3, 0, -1.8, 0.8], rot: [-0.25, 0, 0] },
      trigger: { place: 'frame', finish: 'gun', box: [0.4, 1.6, 2.4, 0, -0.2, -1.4] },
      magazinePlate: { place: 'magazine', finish: 'lime', box: [1.6, 0.5, 2.4, 0, -2.3, 0] },
      // Above the slide's stripe and behind it, where the rear of the slide is clear.
      sowiloLeft: engraveOn(-0.8, -1, 'sowilo', 1.2, 2.05, 0.9),
      sowiloRight: engraveOn(0.8, 1, 'sowilo', 1.2, 2.05, 0.9),
    },
  },
  exchangeFraming: { left: 2.2, up: 3.5, yaw: 0.95, roll: -0.2 },
  magazineGrip: [1.25, -3.9, 2.2],
  placement: PISTOL,
  kick: DEFAULT_KICK,
  supportGrip: [-2.2, -2.6, 0.4],
  flashSize: 9,
} satisfies RenderSpec;

const RIFLE_PRESENTATION = {
  family: 'rifle',
  tracer: SINGLE_ROUND,
  placement: LONG_GUN,
  smoke: { heatPerShot: 0.22, sizeScale: 1.2 },
  exchangeFraming: LONG_GUN_EXCHANGE,
  magazineDropRoll: 0,
} satisfies Partial<RenderSpec>;

const SNIPER_PRESENTATION = {
  family: 'sniper',
  tracer: TRACER.sniper,
  placement: LONG_GUN,
  smoke: { heatPerShot: 0.35, sizeScale: 1.3 },
  exchangeFraming: LONG_GUN_EXCHANGE,
} satisfies Partial<RenderSpec>;

const RENDER_SPECS: Record<WeaponId, RenderSpec> = {
  [WEAPON.HAMMER]: {
    runes: [engraveOn(7, 1, 'thurisaz', 4.6, 16, 0), engraveOn(-7, -1, 'thurisaz', 4.6, 16, 0)],
    family: 'melee',
    muzzle: [0, 16, -3.5],
    sightTop: 5,
    casing: null,
    smoke: null,
    voice: null,
    tracer: TRACER.melee,
    reload: 'none',
    placement: HAMMER,
    kick: DEFAULT_KICK,
  },
  [WEAPON.MGL]: {
    // On the flat side of the fore-end block (x ±2, y 0.2..2.6, z -20..-14), which never moves. The drum is a round shell that turns, so a rune on its lugs floats off it.
    runes: [engraveOn(2, 1, 'gebo', 1.8, 1.4, -17), engraveOn(-2, -1, 'gebo', 1.8, 1.4, -17)],
    family: 'special',
    muzzle: [0, 4.6, -25],
    sightTop: 9.5,
    casing: null,
    smoke: null,
    voice: { noiseFreq: 530, noiseQ: 0.65, decay: 0.13, thump: 62, thumpDecay: 0.16, tail: 0.36, gain: 0.85, crack: 1700 },
    tracer: SINGLE_ROUND,
    reload: 'drumSwing',
    placement: MGL,
    kick: jolt(1.8),
  },
  [WEAPON.SHIELD]: {
    runes: [engraveOn(9.1, 1, 'berkanan', 4.4, 0, -1.1), engraveOn(-9.1, -1, 'berkanan', 4.4, 0, -1.1)],
    family: 'special',
    // It never fires, so the muzzle, tracer and kick are placeholders: the front face and a single round.
    muzzle: [0, 0, -3],
    sightTop: SHIELD_TOP_UNITS,
    casing: null,
    smoke: null,
    voice: null,
    tracer: SINGLE_ROUND,
    reload: 'none',
    placement: SHIELD,
    kick: jolt(0),
    supportGrip: SHIELD_GRIP,
  },
  [WEAPON.DRAUPNIR]: {
    family: 'revolver',
    muzzle: [0, 2.02, -11],
    sightTop: 3.31,
    casing: null,
    smoke: { heatPerShot: 0.24, sizeScale: 1 },
    voice: { noiseFreq: 1250, noiseQ: 0.8, decay: 0.12, thump: 78, thumpDecay: 0.09, tail: 0.45, gain: 0.85, crack: 2600 },
    tracer: SINGLE_ROUND,
    reload: 'cylinderCrane',
    reloadRiseUnits: 5,
    exchangeFraming: { left: 1.6, up: 0.8, yaw: 0.24, roll: 0.62 },
    placement: { ...PISTOL, position: [5, -5.4, -15], scale: 0.70 },
    kick: jolt(1.7),
    shotMotion: 'slide',
    supportGrip: [-0.82, -2.15, 0.8],
    geometry: {
      frame: [2.18, 3.36, 2.08, 1.05, 0.52],
      barrel: [0.57, 6.99, 2.02, -7.505],
      underlug: [1.14, 1.36, 6.73, 1.34, -7.405],
      grip: [1.2, 3.9, 1.65, -1.92, 0.81],
      cylinder: { chambers: weaponDef(WEAPON.DRAUPNIR).mag, radius: 1.13, length: 3.32, y: 1.32, z: -2.22 },
    },
  },
  [WEAPON.PISTOL]: RENDER_PISTOL,
  [WEAPON.RIFLE]: {
    runes: [engraveOn(1.5, 1, 'raidho', 2.2, 1.5, -9.5), engraveOn(-1.5, -1, 'raidho', 2.2, 1.5, -9.5)],
    family: 'rifle',
    muzzle: [0, 1.8, -34],
    ...reflex(4, -2, 1, 'naudiz'),
    casing: casing(CASING_BRASS.variant, 1.3, [1.5, 2.6, -5]),
    smoke: { heatPerShot: 0.22, sizeScale: 1.2 },
    voice: { noiseFreq: 1500, noiseQ: 0.7, decay: 0.13, thump: 95, thumpDecay: 0.09, tail: 0.45, gain: 0.75, crack: 2600 },
    tracer: SINGLE_ROUND,
    reload: 'rifleSideHandle',
    geometry: {
      receiver: [3, 5, 16, 1.5, -4],
      barrel: [1.2, 1.2, 10, 1.8, -27],
      stock: { kind: 'fixed', shape: [2.6, 4.4, 11, 0.8, 9], finish: 'poly' },
      furniture: 'poly',
      handguard: [3.2, 4, 10, 1.5, -17],
      handguardTrim: [3.3, 0.6, 8, 2.7, -17],
      optic: 'none',
      leftPinY: 1.8,
      magazine: { kind: 'curved', y: -0.9, z: -8, pitch: 0.16, curve: 1 },
    },
    exchangeFraming: LOW_EXCHANGE,
    magazineGrip: [-0.4, -7.2, -0.9],
    placement: LONG_GUN,
    kick: DEFAULT_KICK,
    magazineDropRoll: 0,
  },
  [WEAPON.SMG]: {
    ammoPips: { x: -1.25, y: 4.1, z: -3, length: 6 },
    runes: [engraveOn(1.5, 1, 'hagalaz', 2.2, 1.5, -4), engraveOn(-1.5, -1, 'hagalaz', 2.2, 1.5, -4)],
    family: 'smg',
    sights: [{ finish: 'gun', box: [1, 1.4, 2.4, 0, 4.6, 0], sight: true }],
    muzzle: [0, 1.6, -14.5],
    sightTop: 5.3,
    casing: casing(CASING_BRASS.variant, 1.1, [1.5, 2.6, -2]),
    smoke: { heatPerShot: 0.2, sizeScale: 1.1 },
    voice: { noiseFreq: 2100, noiseQ: 0.8, decay: 0.08, thump: 120, thumpDecay: 0.05, tail: 0.3, gain: 0.55, crack: 3000 },
    tracer: SINGLE_ROUND,
    reload: 'smgHkSlap',
    geometry: {
      receiver: [3, 4.5, 12, 1.5, -3],
      leftHandleY: 3.3,
      barrel: [1.1, 1.1, 5, 1.6, -11.5],
      stock: { kind: 'skeleton', shape: [0.8, 3, 9, 1.2, 7], finish: 'steel' },
      magazine: { kind: 'straight', shape: [2, 9, 2.6, -4, -5.5, 0.08] },
    },
    placement: LONG_GUN,
    kick: DEFAULT_KICK,
    supportGrip: [-0.4, -1.4, -9],
    flashSize: 9,
  },
  [WEAPON.SHOTGUN]: {
    runes: [engraveOn(1.5, 1, 'laguz', 2, 1.2, -2), engraveOn(-1.5, -1, 'laguz', 2, 1.2, -2)],
    family: 'shotgun',
    muzzle: [0, 2.1, -29.5],
    sightTop: 3.5,
    casing: casing(CASING_SHELL.variant, 1.6, [1.5, 1.2, -4]),
    smoke: { heatPerShot: 0.45, sizeScale: 1.4 },
    voice: { noiseFreq: 900, noiseQ: 0.5, decay: 0.22, thump: 70, thumpDecay: 0.16, tail: 0.6, gain: 0.95, crack: 1800 },
    tracer: TRACER.shotgun(weaponDef(WEAPON.SHOTGUN).pellets),
    reload: 'shellsPumpUnder',
    geometry: {
      receiver: [3, 4.5, 12, 1.2, -2],
      barrel: [1.6, 1.6, 22, 2.1, -18],
      stock: { kind: 'fixed', shape: [2.6, 4.5, 13, -0.2, 10], finish: 'wood', pitch: 0.12 },
      furniture: 'wood',
      handguard: [2.8, 2.8, 7, 0.3, -17],
      magazine: [1.4, 1.4, 16, 0.3, -15],
    },
    placement: LONG_GUN,
    kick: HEAVY_KICK,
    supportGrip: [-0.4, -1.4, -17],
    reloadRiseUnits: 7,
  },
  [WEAPON.SNIPER]: {
    runes: [engraveOn(1.5, 1, 'hagall', 2.2, 1.5, -4), engraveOn(-1.5, -1, 'hagall', 2.2, 1.5, -4)],
    family: 'sniper',
    muzzle: [0, 1.8, -42],
    sightTop: 5,
    casing: casing(CASING_BRASS.variant, 1.5, [2.2, 2.4, 1]),
    smoke: { heatPerShot: 0.5, sizeScale: 1.4 },
    voice: { noiseFreq: 1100, noiseQ: 0.6, decay: 0.25, thump: 60, thumpDecay: 0.2, tail: 1.1, gain: 1.0, crack: 4200 },
    tracer: TRACER.sniper,
    shotMotion: 'bolt',
    reload: 'boltTurnDown',
    geometry: {
      receiver: [3, 4.5, 16, 1.5, -4],
      barrel: [1.5, 1.5, 26, 1.8, -25],
      stock: { kind: 'fixed', shape: [2.9, 5.2, 13, 0.6, 10], finish: 'gun2' },
      glass: 'green', optic: [1.5, 15, 5.7, -4],
      magazine: [2.4, 6.6, 4.6, -3.6, -6, 0],
      floorplate: [2.5, 0.5, 4.7, -3.4, 0],
    },
    exchangeFraming: LONG_GUN_EXCHANGE,
    magazineGrip: [-1.2, -4.3, 1],
    placement: LONG_GUN,
    kick: HEAVY_KICK,
  },
  [WEAPON.LMG]: {
    ammoPips: { x: -2.05, y: 4.5, z: 1.55, length: 8.5 },
    runes: [engraveOn(2.3, 1, 'jera', 2.6, 1.5, -3), engraveOn(-2.3, -1, 'jera', 2.6, 1.5, -3)],
    family: 'lmg',
    muzzle: [0, 2, -34],
    sightTop: 6.7,
    casing: casing(CASING_BRASS.variant, 1.3, [2.3, 3, -1]),
    smoke: { heatPerShot: 0.2, sizeScale: 1.3 },
    voice: { noiseFreq: 1300, noiseQ: 0.7, decay: 0.12, thump: 85, thumpDecay: 0.1, tail: 0.5, gain: 0.75, crack: 2400 },
    tracer: TRACER.lmg,
    reload: 'beltBox',
    geometry: {
      receiver: [4.6, 6, 18, 1.5, -3],
      barrel: [1.3, 1.3, 6, 2, -30.5],
      stock: { kind: 'fixed', shape: [3, 4.6, 10, 1, 10], finish: 'poly' },
      handguard: [2.8, 2.8, 16, 2, -20],
      magazine: [4.2, 6.5, 6.5, -3.8, -4, 0],
    },
    placement: LONG_GUN,
    kick: MACHINE_GUN,
    reloadFraming: { roll: 0.7, dip: 0.35 },
  },
  [WEAPON.SKULD]: {
    ammoPips: { x: -0.65, y: 2.9, z: -1.85, length: 3.9 },
    ...RENDER_PISTOL,
    reload: 'pistolLongMag',
    muzzle: [0, 2, -7.5],
    sightTop: 3.6,
    voice: { noiseFreq: 2250, noiseQ: 0.9, decay: 0.09, thump: 148, thumpDecay: 0.06, tail: 0.25, gain: 0.55, crack: 3350 },
    kick: burstKick(0.1, 0.11, 0.36),
    geometry: {
      receiver: [1.8, 1.8, 7.8, 2, -2.5],
      barrel: [0.53, 3.9, 2, -4.4],
      magazine: [1.2, 7, 1.85, -3.5, 0.9, -0.25],
      style: {
        compensator: { place: 'slide', finish: 'gun', box: [1.7, 1.6, 1.6, 0, 2.1, -6.6] },
        portLeft: { place: 'slide', finish: 'poly', box: [0.45, 0.3, 1, -0.42, 2.95, -6.6] },
        portRight: { place: 'slide', finish: 'poly', box: [0.45, 0.3, 1, 0.42, 2.95, -6.6] },
        selector: { place: 'slide', finish: 'lime', box: [0.25, 0.4, 0.8, -0.95, 2.1, 0.4] },
        rearSightLeft: { place: 'slide', finish: 'gun', box: [0.35, 0.7, 0.9, -0.5, 3.25, 0.6], sight: true },
        rearSightRight: { place: 'slide', finish: 'gun', box: [0.35, 0.7, 0.9, 0.5, 3.25, 0.6], sight: true },
        frontSight: { place: 'slide', finish: 'gun', box: [0.6, 0.4, 0.9, 0, 3.1, -5.6], sight: true },
        frontInsert: { place: 'slide', finish: 'lime', box: [0.5, 0.3, 0.95, 0, 3.45, -5.6], sight: true },
        naudizLeft: { engrave: 'naudiz', size: 1, x: -0.9, y: 2.1, z: -2.5, side: -1 },
        naudizRight: { engrave: 'naudiz', size: 1, x: 0.9, y: 2.1, z: -2.5, side: 1 },
        frame: { place: 'frame', finish: 'poly', box: [1.5, 1.4, 7, 0, 0.7, -2] },
        grip: { place: 'frame', finish: 'poly', box: [1.6, 4.6, 2.4, 0, -1.8, 0.8], rot: [-0.25, 0, 0] },
        panelLeft: { place: 'frame', finish: 'bone', box: [0.08, 3.8, 2, -0.79, -1.8, 0.8], rot: [-0.25, 0, 0] },
        panelRight: { place: 'frame', finish: 'bone', box: [0.08, 3.8, 2, 0.79, -1.8, 0.8], rot: [-0.25, 0, 0] },
        trigger: { place: 'frame', finish: 'gun', box: [0.4, 1.6, 2.4, 0, -0.2, -1.4] },
        magazinePlate: { place: 'magazine', finish: 'bronze', box: [1.4, 0.4, 2.1, 0, -3.4, 0] },
      },
    },
    magazineGrip: [0, -6, 0],
  },
  [WEAPON.SINDRI]: {
    ammoPips: { x: -0.72, y: 3.7, z: -3.52, length: 4.45 },
    ...RENDER_PISTOL,
    reload: 'pistolSlingshot',
    muzzle: [0, 2, -7.35],
    sightTop: 4.3,
    voice: { noiseFreq: 2050, noiseQ: 0.9, decay: 0.09, thump: 120, thumpDecay: 0.06, tail: 0.25, gain: 0.55, crack: 3000 },
    kick: jolt(0.89),
    geometry: {
      receiver: [1.95, 2.05, 8.9, 1.875, -2.8],
      barrel: [0.64, 4.7, 2, -5],
      magazine: [1.25, 4.6, 2.05, -2.45, 0.85, -0.21],
      style: {
        topBand: { place: 'slide', finish: 'gun', box: [1.5, 0.8, 8.4, 0, 3.3, -2.8] },
        hammer: { place: 'slide', finish: 'bronze', box: [0.7, 0.8, 0.5, 0, 2.7, 1.5] },
        rearSightLeft: { place: 'slide', finish: 'gun', box: [0.3, 0.6, 0.9, -0.45, 4, 0.4], sight: true },
        rearSightRight: { place: 'slide', finish: 'gun', box: [0.3, 0.6, 0.9, 0.45, 4, 0.4], sight: true },
        frontSight: { place: 'slide', finish: 'gun', box: [0.5, 0.4, 0.9, 0, 3.9, -5.6], sight: true },
        frontInsert: { place: 'slide', finish: 'lime', box: [0.5, 0.2, 0.95, 0, 4.2, -5.6], sight: true },
        kaunanLeft: { engrave: 'kaunan', size: 1, x: -0.975, y: 1.5, z: -2.8, side: -1 },
        kaunanRight: { engrave: 'kaunan', size: 1, x: 0.975, y: 1.5, z: -2.8, side: 1 },
        frame: { place: 'frame', finish: 'poly', box: [1.5, 1.4, 7, 0, 0.7, -2] },
        grip: { place: 'frame', finish: 'poly', box: [1.5, 4.6, 2.3, 0, -1.8, 0.8], rot: [-0.25, 0, 0] },
        panelLeft: { place: 'frame', finish: 'ash', box: [0.08, 3.8, 2, -0.79, -1.8, 0.8], rot: [-0.25, 0, 0] },
        panelRight: { place: 'frame', finish: 'ash', box: [0.08, 3.8, 2, 0.79, -1.8, 0.8], rot: [-0.25, 0, 0] },
        rivetLeftHigh: { place: 'frame', finish: 'bronze', box: [0.12, 0.12, 0.12, -0.85, -1.2, 0.65] },
        rivetLeftLow: { place: 'frame', finish: 'bronze', box: [0.12, 0.12, 0.12, -0.85, -2.4, 0.95] },
        rivetRightHigh: { place: 'frame', finish: 'bronze', box: [0.12, 0.12, 0.12, 0.85, -1.2, 0.65] },
        rivetRightLow: { place: 'frame', finish: 'bronze', box: [0.12, 0.12, 0.12, 0.85, -2.4, 0.95] },
        guard: { place: 'frame', finish: 'bronze', box: [0.4, 1.6, 2.4, 0, -0.2, -1.4] },
        guardFront: { place: 'frame', finish: 'bronze', box: [1.1, 0.35, 0.35, 0, -1, -2.6] },
      },
    },
  },
  [WEAPON.GUNGNIR]: {
    ...RENDER_PISTOL,
    reload: 'pistolPalmSlam',
    muzzle: [0, 2, -12.9],
    sightTop: 4,
    casing: casing(CASING_BRASS.variant, 1.35, [1.16, 2, -1.5]),
    smoke: { heatPerShot: 0.42, sizeScale: 1.2 },
    flashSize: 12,
    voice: { noiseFreq: 1350, noiseQ: 0.9, decay: 0.09, thump: 85, thumpDecay: 0.06, tail: 0.25, gain: 0.78, crack: 2500 },
    kick: jolt(1.5),
    geometry: {
      receiver: [2.35, 2.2, 11.8, 1.8, -3.8],
      barrel: [0.88, 6, 2, -6.9],
      magazine: [1.35, 4.9, 2.2, -2.6, 0.95, -0.19],
      style: {
        brake: { place: 'slide', finish: 'bronze', box: [1.2, 1.2, 1.2, 0, 2, -10.3] },
        spearPoint: { place: 'slide', finish: 'bronze', cone: [0.7, 2, 0, 2, -11.9] },
        rib: { place: 'slide', finish: 'gun2', box: [1, 0.5, 6, 0, 3.15, -7.5] },
        ventFront: { place: 'slide', finish: 'poly', box: [0.5, 0.2, 0.7, 0, 3.4, -6.3] },
        ventRear: { place: 'slide', finish: 'poly', box: [0.5, 0.2, 0.7, 0, 3.4, -5.2] },
        rearSightLeft: { place: 'slide', finish: 'gun', box: [0.4, 1.1, 0.9, -0.5, 3.45, 1.2], sight: true },
        rearSightRight: { place: 'slide', finish: 'gun', box: [0.4, 1.1, 0.9, 0.5, 3.45, 1.2], sight: true },
        frontSight: { place: 'slide', finish: 'gun', box: [0.5, 0.4, 0.8, 0, 3.6, -8], sight: true },
        frontInsert: { place: 'slide', finish: 'lime', box: [0.4, 0.2, 0.8, 0, 3.9, -8], sight: true },
        garLeft: { engrave: 'gar', size: 1.5, x: -1.175, y: 1.8, z: -3.8, side: -1 },
        garRight: { engrave: 'gar', size: 1.5, x: 1.175, y: 1.8, z: -3.8, side: 1 },
        frame: { place: 'frame', finish: 'poly', box: [1.5, 1.4, 7, 0, 0.7, -2] },
        grip: { place: 'frame', finish: 'poly', box: [1.6, 4.6, 2.4, 0, -1.8, 0.8], rot: [-0.25, 0, 0] },
        bandHigh: { place: 'frame', finish: 'wood', box: [1.7, 0.45, 2.5, 0, -0.7, 0.53], rot: [-0.25, 0, 0] },
        bandMid: { place: 'frame', finish: 'wood', box: [1.7, 0.45, 2.5, 0, -2.2, 0.9], rot: [-0.25, 0, 0] },
        bandLow: { place: 'frame', finish: 'wood', box: [1.7, 0.45, 2.5, 0, -3.6, 1.24], rot: [-0.25, 0, 0] },
        buttCap: { place: 'frame', finish: 'bronze', box: [1.7, 0.4, 2.5, 0, -4.22, 1.42], rot: [-0.25, 0, 0] },
        trigger: { place: 'frame', finish: 'gun', box: [0.4, 1.6, 2.4, 0, -0.2, -1.4] },
      },
    },
    magazineGrip: [1.25, -5.1, 2.2],
  },
  [WEAPON.HUGINN]: {
    ammoPips: { x: -0.57, y: 2.9, z: -2.3, length: 4.9 },
    ...RENDER_PISTOL,
    reload: 'pistolCrossFeed',
    muzzle: [0, 2, -8.7],
    sightTop: 3.6,
    voice: { noiseFreq: 2700, noiseQ: 0.9, decay: 0.09, thump: 155, thumpDecay: 0.06, tail: 0.25, gain: 0.55, crack: 3700 },
    kick: jolt(0.62),
    geometry: {
      receiver: [1.65, 1.6, 9.8, 2.1, -3.4],
      barrel: [0.49, 5.2, 2, -5.8],
      magazine: [1.12, 5, 2.45, -2.65, 0.85, -0.26],
      slideFinish: 'raven',
      style: {
        beak: { place: 'slide', finish: 'raven', box: [1.4, 1.1, 1.6, 0, 2.2, -7.7], rot: [0.45, 0, 0] },
        ...featherRibs([-2.6, -1.8, -1, -0.2]),
        frame: { place: 'frame', finish: 'raven', box: [1.5, 1.4, 7, 0, 0.7, -2] },
        grip: { place: 'frame', finish: 'raven', box: [1.2, 4.8, 2, 0, -2, 0.6], rot: [-0.2, 0, 0] },
        guard: { place: 'frame', finish: 'raven', box: [0.35, 1.5, 2.2, 0, -0.4, -1.3] },
        hook: { place: 'frame', finish: 'raven', box: [0.35, 0.9, 0.35, 0, -1.2, -2.4] },
        rearSightLeft: { place: 'slide', finish: 'gun', box: [0.3, 0.7, 0.8, -0.4, 3.25, 0.6], sight: true },
        rearSightRight: { place: 'slide', finish: 'gun', box: [0.3, 0.7, 0.8, 0.4, 3.25, 0.6], sight: true },
        frontSight: { place: 'slide', finish: 'gun', box: [0.4, 0.4, 0.8, 0, 3.1, -6], sight: true },
        frontInsert: { place: 'slide', finish: 'lime', box: [0.35, 0.3, 0.85, 0, 3.45, -6], sight: true },
        mannazLeft: { engrave: 'mannaz', size: 1, x: -0.825, y: 2.1, z: -3.4, side: -1 },
        mannazRight: { engrave: 'mannaz', size: 1, x: 0.825, y: 2.1, z: -3.4, side: 1 },
      },
    },
    magazineGrip: [0, -4.8, 0],
  },
  [WEAPON.CORVOS]: {
    ammoPips: { x: -0.7, y: 2.9, z: -0.55, length: 2 },
    ...RENDER_PISTOL,
    dual: { leftOffset: [-16.8, 0, 0] },
    // Both guns rise so the magazine exchange happens in view, not below the screen edge (tuning value).
    reloadRiseUnits: 5,
    reload: 'pistolPair',
    muzzle: [0, 2, -8.05],
    sightTop: 3.55,
    voice: { noiseFreq: 2200, noiseQ: 0.9, decay: 0.09, thump: 127, thumpDecay: 0.06, tail: 0.25, gain: 0.55, crack: 3150 },
    kick: jolt(0.81),
    geometry: {
      receiver: [1.9, 1.8, 4, 2, -0.4],
      barrel: [0.63, 5.4, 2, -5.2],
      magazine: [1.34, 6.5, 2.1, -3.35, 0.85, -0.24],
      style: {
        railLeft: { place: 'slide', finish: 'gun', box: [0.3, 1.8, 4.6, -0.8, 2, -4.7] },
        railRight: { place: 'slide', finish: 'gun', box: [0.3, 1.8, 4.6, 0.8, 2, -4.7] },
        bridge: { place: 'slide', finish: 'gun', box: [1.9, 0.4, 0.5, 0, 2.75, -6.9] },
        frontSight: { place: 'slide', finish: 'gun', box: [0.45, 0.4, 0.5, 0, 3.15, -6.9], sight: true },
        frontInsert: { place: 'slide', finish: 'lime', box: [0.45, 0.2, 0.5, 0, 3.45, -6.9], sight: true },
        rearSightLeft: { place: 'slide', finish: 'gun', box: [0.3, 0.7, 0.6, -0.5, 3.2, 0.8], sight: true },
        rearSightRight: { place: 'slide', finish: 'gun', box: [0.3, 0.7, 0.6, 0.5, 3.2, 0.8], sight: true },
        hammer: { place: 'slide', finish: 'bronze', box: [0.7, 0.8, 0.5, 0, 2.6, 1.85] },
        daganLeft: { engrave: 'dagaz', size: 1.1, x: -0.95, y: 2, z: -0.4, side: -1 },
        daganRight: { engrave: 'dagaz', size: 1.1, x: 0.95, y: 2, z: -0.4, side: 1 },
        frame: { place: 'frame', finish: 'raven', box: [1.4, 1.4, 7, 0, 0.7, -2] },
        grip: { place: 'frame', finish: 'poly', box: [1.5, 4.6, 2.3, 0, -1.8, 0.8], rot: [-0.25, 0, 0] },
        panelLeft: { place: 'frame', finish: 'bone', box: [0.08, 3.8, 2, -0.79, -1.8, 0.8], rot: [-0.25, 0, 0] },
        panelRight: { place: 'frame', finish: 'bone', box: [0.08, 3.8, 2, 0.79, -1.8, 0.8], rot: [-0.25, 0, 0] },
        trigger: { place: 'frame', finish: 'gun', box: [0.4, 1.6, 2.4, 0, -0.2, -1.4] },
      },
    },
    magazineGrip: [0, -5.7, 0],
  },
  [WEAPON.TEMPESTADE]: {
    runes: [engraveOn(1.7, 1, 'eihwaz', 2.4, 1.2, -2), engraveOn(-1.7, -1, 'eihwaz', 2.4, 1.2, -2)],
    family: 'shotgun',
    muzzle: [0, 2.1, -26],
    sightTop: 4.6,
    sights: [
      { finish: 'gun', box: [0.4, 0.65, 0.5, -0.9, 3.925, 3.2], sight: true },
      { finish: 'gun', box: [0.4, 0.65, 0.5, 0.9, 3.925, 3.2], sight: true },
      { finish: 'gun', box: [2.2, 0.35, 0.5, 0, 4.425, 3.2], sight: true },
      { finish: 'gun', box: [0.35, 1.475, 0.35, 0, 3.5625, -24.5], sight: true },
      { finish: 'lime', box: [0.45, 0.3, 0.45, 0, 4.45, -24.5], sight: true },
    ],
    casing: casing(CASING_SHELL.variant, 1.6, [1.7, 1.5, -4]),
    smoke: { heatPerShot: 0.36, sizeScale: 1.3 },
    voice: { noiseFreq: 1030, noiseQ: 0.55, decay: 0.17, thump: 88, thumpDecay: 0.12, tail: 0.5, gain: 0.88, crack: 2200 },
    tracer: TRACER.shotgun(weaponDef(WEAPON.TEMPESTADE).pellets),
    reload: 'shellsSideRelease',
    geometry: {
      receiver: [3.4, 4.8, 13, 1.2, -2],
      barrel: [1.45, 1.45, 18, 2.1, -16.5],
      stock: { kind: 'skeleton', shape: [1.2, 2.5, 11, 0.7, 10], finish: 'steel', pitch: 0.08 },
      furniture: 'poly',
      handguard: [3.05, 2.8, 9, 0.3, -16.5],
      magazine: [1.55, 1.55, 18, 0.3, -15.5],
      loadingPort: true,
    },
    placement: LONG_GUN,
    kick: jolt(1.15),
    supportGrip: [-0.4, -1.4, -17],
    reloadRiseUnits: 7,
  },
  [WEAPON.SLEIPNIR]: {
    runes: [engraveOn(1.7, 1, 'ehwaz', 2.4, 1.2, -2), engraveOn(-1.7, -1, 'ehwaz', 2.4, 1.2, -2)],
    family: 'shotgun',
    muzzle: [0, 2.1, -26],
    sightTop: 4.6,
    ammoPips: { x: -0.76, y: 3.92, z: -0.5, length: 6 },
    sights: [
      { finish: 'gun', box: [0.36, 0.76, 0.5, -0.62, 4.22, 3.2], sight: true },
      { finish: 'gun', box: [0.36, 0.76, 0.5, 0.62, 4.22, 3.2], sight: true },
      { finish: 'gun', box: [0.35, 1.6, 0.35, 0, 3.5625, -24.5], sight: true },
      { finish: 'lime', box: [0.45, 0.3, 0.45, 0, 4.45, -24.5], sight: true },
    ],
    casing: casing(CASING_SHELL.variant, 1.6, [1.7, 1.5, -4]),
    smoke: { heatPerShot: 0.36, sizeScale: 1.3 },
    voice: { noiseFreq: 1360, noiseQ: 0.72, decay: 0.19, thump: 61, thumpDecay: 0.12, tail: 0.5, gain: 0.88, crack: 3100 },
    tracer: TRACER.shotgun(weaponDef(WEAPON.SLEIPNIR).pellets),
    reload: 'shellsThumb',
    geometry: {
      receiver: [3.4, 4.8, 15, 1.2, -3],
      barrel: [1.45, 1.45, 18, 2.1, -16.5],
      stock: { kind: 'folded' },
      furniture: 'poly',
      handguard: [3.5, 2.65, 9, 0.1, -16.5],
      magazine: [1.55, 1.55, 18, 0.3, -15.5],
    },
    placement: LONG_GUN,
    kick: jolt(1.32),
    supportGrip: [-0.4, -1.4, -17],
    reloadRiseUnits: 7,
  },
  [WEAPON.LOKI]: {
    ammoPips: { x: -1.55, y: 4.1, z: -2.27, length: 4.75 },
    runes: [engraveOn(1.8, 1, 'perthro', 2.2, 1.5, -5), engraveOn(-1.8, -1, 'perthro', 2.2, 1.5, -5)],
    ...SMG_PRESENTATION,
    reload: 'smgGripFed',
    sights: smgSights(-6.5),
    muzzle: [0, 1.7, -8.8],
    casing: casing(CASING_BRASS.variant, 1.15, [1.8, 2.6, -2]),
    smoke: { heatPerShot: 0.24, sizeScale: 1.15 },
    voice: { noiseFreq: 1950, noiseQ: 0.8, decay: 0.09, thump: 115, thumpDecay: 0.06, tail: 0.28, gain: 0.63, crack: 2900 },
    geometry: {
      receiver: [3.6, 4.5, 9.5, 1.5, -2],
      leftHandleY: 3.3,
      barrel: [1.35, 1.35, 2.4, 1.7, -7.7],
      stock: {
        finish: 'steel',
        frame: [
          [0.35, 0.35, 7, 0.9, 0, -1.92],
          [0.35, 0.35, 7, 0.9, 0, 1.92],
          [4.19, 0.35, 0.45, 0.9, 3.45],
        ],
      },
      magazine: { kind: 'straight', shape: [1.9, 8.6, 2.4, -4.7, 0.55, -0.26] },
    },
    kick: jolt(0.82),
    supportGrip: [-1, -1.4, -5.5],
  },
  [WEAPON.HEL]: {
    ammoPips: { x: -1.15, y: 4.1, z: -4.47, length: 5 },
    runes: [engraveOn(1.4, 1, 'isa', 2.4, 1.5, -3), engraveOn(-1.4, -1, 'isa', 2.4, 1.5, -3)],
    ...SMG_PRESENTATION,
    reload: 'smgCloseHold',
    sights: smgSights(-6.5),
    muzzle: [0, 1.8, -22.5],
    smoke: { heatPerShot: 0.24, sizeScale: 1.2 },
    casing: casing(CASING_BRASS.variant, 1, [1.5, 2.6, -2]),
    voice: { noiseFreq: 2050, noiseQ: 0.8, decay: 0.09, thump: 130, thumpDecay: 0.055, tail: 0.23, gain: 0.65, crack: 2700 },
    geometry: {
      receiver: [2.8, 4.3, 10, 1.5, -3],
      leftHandleY: 3.3,
      barrel: [2.65, 2.65, 14.8, 1.8, -15],
      stock: { kind: 'fixed', shape: [2.8, 2.6, 2, 1.1, 3], finish: 'poly' },
      magazine: { kind: 'straight', shape: [1.7, 8.8, 2.3, -4.55, 0.55, -0.26] },
    },
    kick: jolt(0.48),
    supportGrip: [-0.7, -1.6, -7.5],
  },
  [WEAPON.VALQUIRIA]: {
    ammoPips: { x: -1.65, y: 4.1, z: -3, length: 8 },
    runes: [engraveOn(1.9, 1, 'ear', 2.4, 1.2, -4.5), engraveOn(-1.9, -1, 'ear', 2.4, 1.2, -4.5)],
    ...SMG_PRESENTATION,
    reload: 'smgLeftRack',
    sights: smgSights(-6.5),
    muzzle: [0, 1.7, -21.6],
    casing: casing(CASING_BRASS.variant, 1.25, [1.9, 2.6, -2]),
    smoke: { heatPerShot: 0.24, sizeScale: 1.2 },
    voice: { noiseFreq: 1700, noiseQ: 0.72, decay: 0.105, thump: 100, thumpDecay: 0.075, tail: 0.36, gain: 0.69, crack: 2650 },
    geometry: {
      receiver: [3.8, 4.9, 16, 1.2, -4.8],
      leftHandleY: 3.3,
      barrel: [1.35, 1.35, 9, 1.7, -17],
      stock: { finish: 'poly', frame: [[1.45, 0.9, 10.5, 2.5, 8.1], [1.45, 0.85, 10.5, -0.05, 8.1], [1.9, 3.6, 0.95, 1.2, 13.1]] },
      magazine: { kind: 'straight', shape: [2.2, 9, 3.2, -4.35, -6, 0.02] },
    },
    kick: jolt(0.92),
    supportGrip: [-0.65, -1.8, -12],
  },
  [WEAPON.SKADI]: {
    runes: [engraveOn(1.95, 1, 'ingwaz', 2.4, 1.2, -5), engraveOn(-1.95, -1, 'ingwaz', 2.4, 1.2, -5)],
    ...SMG_PRESENTATION,
    reload: 'smgTopPlate',
    muzzle: [0, 2.1, -16.6],
    ...reflex(5.4, -2, SMG_REFLEX_SCALE, 'ingwaz'),
    casing: casing(CASING_BRASS.variant, 1, [0, -1.2, 4]),
    smoke: { heatPerShot: 0.17, sizeScale: 0.95 },
    voice: { noiseFreq: 2300, noiseQ: 0.82, decay: 0.075, thump: 145, thumpDecay: 0.045, tail: 0.25, gain: 0.58, crack: 3400 },
    geometry: {
      receiver: [3.9, 4.9, 22, 1.2, -2.5],
      barrel: [1.45, 1.45, 3.2, 2.1, -14.9],
      stock: { finish: 'poly', frame: [[3.8, 4.5, 3.6, -0.65, 8.6], [2.6, 0.95, 17, -4.35, -0.25], [2.6, 4.25, 2.2, -2.45, -8.2]] },
      magazine: { kind: 'top', shape: [3.05, 1.6, 15, 4.45, -3.75, 0], sight: [1.25, 3.25, 2.4, 5.275, -12.45] },
    },
    kick: jolt(0.65),
    supportGrip: [-0.8, -2.5, -8.2],
    magazineGrip: [-1.5, 0.45, 2],
    reloadFraming: { roll: 0.48, dip: 2.6 },
    magazineDropRoll: 0,
  },
  [WEAPON.BERSERKER]: {
    runes: [engraveOn(1.6, 1, 'uruz', 2.4, 1.5, -4), engraveOn(-1.6, -1, 'uruz', 2.4, 1.5, -4)],
    ...RIFLE_PRESENTATION,
    reload: 'rifleRockLock',
    muzzle: [0, 1.8, -34.9],
    sightTop: 5,
    sights: [
      { finish: 'gun', box: [0.5, 1.2, 1.2, -0.9, 4.4, 2.5], sight: true },
      { finish: 'gun', box: [0.5, 1.2, 1.2, 0.9, 4.4, 2.5], sight: true },
      { finish: 'gun', box: [0.5, 1.4, 0.6, 0, 4.05, -19.5], sight: true },
      { finish: 'lime', box: [0.5, 0.25, 0.6, 0, 4.875, -19.5], sight: true },
    ],
    casing: casing(CASING_BRASS.variant, 1.35, [1.7, 2.6, -4]),
    voice: { noiseFreq: 1330, noiseQ: 0.7, decay: 0.135, thump: 92, thumpDecay: 0.1, tail: 0.48, gain: 0.8, crack: 2550 },
    geometry: {
      receiver: [3.2, 4.5, 16, 1.55, -4],
      barrel: [1.25, 1.25, 12, 1.8, -27],
      stock: { kind: 'fixed', shape: [2.85, 3.9, 12, 0.3, 10], finish: 'wood', pitch: 0.12 },
      furniture: 'wood', handguard: [3.5, 3.5, 9.5, 1.6, -16.7], optic: 'none',
      magazine: { kind: 'curved', y: -0.55, z: -7.5, pitch: 0.12, curve: 1.65 },
    },
    kick: jolt(0.96),
    supportGrip: [-0.5, -1.1, -16],
    magazineGrip: [-0.4, -7, -2],
  },
  [WEAPON.HEIMDALL]: {
    runes: [engraveOn(1.55, 1, 'algiz', 2.2, 1.3, -4), engraveOn(-1.55, -1, 'algiz', 2.2, 1.3, -4)],
    ...RIFLE_PRESENTATION,
    reload: 'rifleBoltCatch',
    muzzle: [0, 1.9, -34.9],
    ...reflex(3.4, -2.2, 1, 'algiz'),
    casing: casing(CASING_BRASS.variant, 1.25, [1.7, 2.55, -4]),
    voice: { noiseFreq: 1780, noiseQ: 0.73, decay: 0.11, thump: 108, thumpDecay: 0.075, tail: 0.34, gain: 0.72, crack: 2800 },
    geometry: {
      receiver: [3.1, 4.2, 17, 1.3, -4.3],
      barrel: [1.1, 1.1, 14, 1.9, -26],
      stock: { kind: 'fixed', shape: [2.3, 3.2, 11, 0.9, 9.7], finish: 'poly' },
      furniture: 'poly', handguard: [3.55, 3.6, 12, 1.65, -17.7], optic: 'none', flatTop: { from: 3.6, to: -23.2, sightZ: -25 },
      magazine: { kind: 'straight', shape: [2.2, 7.4, 3.7, -4, -7.5, 0.15] },
    },
    kick: jolt(0.69),
    supportGrip: [-0.5, -1.1, -17],
    magazineGrip: [-0.5, -3.2, 0],
  },
  [WEAPON.TYR]: {
    runes: [engraveOn(1.7, 1, 'tiwaz', 2.4, 1.9, -4), engraveOn(-1.7, -1, 'tiwaz', 2.4, 1.9, -4)],
    ...RIFLE_PRESENTATION,
    reload: 'rifleHandleUp',
    muzzle: [0, 1.9, -33.9],
    ...reflex(3.75, -2.5, 1, 'tiwaz'),
    casing: casing(CASING_BRASS.variant, 1.3, [1.8, 2.5, -4.5]),
    voice: { noiseFreq: 1460, noiseQ: 0.71, decay: 0.116, thump: 101, thumpDecay: 0.085, tail: 0.38, gain: 0.73, crack: 2650 },
    geometry: {
      receiver: [3.4, 4.6, 16, 1.45, -4.5],
      barrel: [1.18, 1.18, 9, 1.9, -27.5],
      stock: { kind: 'skeleton', shape: [0.95, 2.6, 12.4, 0.7, 9.2], finish: 'steel' },
      furniture: 'poly', handguard: [3.65, 3.1, 11.7, 1.1, -17.5], optic: 'none',
      magazine: { kind: 'curved', y: -0.65, z: -8.3, pitch: 0.26, curve: 1.15 },
    },
    kick: jolt(0.81),
    supportGrip: [-0.45, -1.2, -17],
    magazineGrip: [-0.4, -7, -1],
  },
  [WEAPON.FREYR]: {
    runes: [engraveOn(1.55, 1, 'fehu', 2.4, 1.3, -2), engraveOn(-1.55, -1, 'fehu', 2.4, 1.3, -2)],
    ...RIFLE_PRESENTATION,
    reload: 'bullpupBehindGrip',
    muzzle: [0, 1.85, -27.9],
    sightTop: 4.8,
    sights: [
      { finish: 'gun', box: [0.5, 1.05, 1.2, -0.9, 4.275, 6], sight: true },
      { finish: 'gun', box: [0.5, 1.05, 1.2, 0.9, 4.275, 6], sight: true },
      { finish: 'gun', box: [0.5, 1.7, 0.6, 0, 3.7, -15.5], sight: true },
      { finish: 'lime', box: [0.5, 0.25, 0.6, 0, 4.675, -15.5], sight: true },
    ],
    casing: casing(CASING_BRASS.variant, 1.24, [1.8, 2.7, 4.4]),
    voice: { noiseFreq: 1820, noiseQ: 0.76, decay: 0.105, thump: 112, thumpDecay: 0.073, tail: 0.33, gain: 0.71, crack: 2980 },
    geometry: {
      receiver: [3.1, 4.9, 20, 1.3, -1],
      barrel: [1.1, 1.1, 8, 1.85, -22],
      stock: { kind: 'fixed', shape: [3.3, 4.6, 5.5, 0.55, 10.7], finish: 'poly' },
      furniture: 'poly', handguard: [3.2, 3.4, 9.5, 1.15, -13.5], optic: 'none',
      topHandle: -6,
      magazine: { kind: 'straight', shape: [2.15, 6.55, 3.45, -3.8, 4.5, -0.04] },
    },
    kick: burstKick(0.12, 0.13, 0.44),
    supportGrip: [-0.45, -1.3, -13],
    magazineGrip: [-0.6, -2.7, 0],
  },
  [WEAPON.VIDAR]: {
    runes: [engraveOn(1.8, 1, 'wunjo', 2.4, 1.3, -2), engraveOn(-1.8, -1, 'wunjo', 2.4, 1.3, -2)],
    ...RIFLE_PRESENTATION,
    reload: 'bullpupLongPull',
    muzzle: [0, 1.95, -32.9],
    sightTop: 8.4,
    casing: casing(CASING_BRASS.variant, 1.25, [1.8, 2.75, 5.7]),
    voice: { noiseFreq: 1710, noiseQ: 0.72, decay: 0.12, thump: 105, thumpDecay: 0.085, tail: 0.37, gain: 0.73, crack: 2900 },
    geometry: {
      receiver: [3.6, 4.9, 21, 1.3, -0.5],
      barrel: [1.18, 1.18, 14, 1.95, -24],
      stock: { kind: 'fixed', shape: [3.5, 5.1, 6.4, 0.25, 11.8], finish: 'poly' },
      furniture: 'poly', handguard: [3.35, 3.4, 8, 1.3, -13.6], optic: { kind: 'scope', shape: [1.1, 8, 6.9, -5] },
      foregrip: [1.85, 4.2, 2.1, -1.65, -14.7],
      magazine: { kind: 'straight', shape: [2.25, 7.1, 4.1, -4, 5.6, 0.16] },
    },
    kick: jolt(0.75),
    supportGrip: [-0.55, -3, -14.6],
    magazineGrip: [-0.6, -2.8, 0],
  },
  [WEAPON.ODIN]: {
    runes: [engraveOn(1.65, 1, 'ansuz', 2.2, 1.5, -3), engraveOn(-1.65, -1, 'ansuz', 2.2, 1.5, -3)],
    ...RIFLE_PRESENTATION,
    reload: 'rifleClippedMags',
    muzzle: [0, 1.8, -32.9],
    sightTop: 8.5,
    casing: casing(CASING_BRASS.variant, 1.28, [1.85, 2.6, -3]),
    voice: { noiseFreq: 1590, noiseQ: 0.7, decay: 0.12, thump: 101, thumpDecay: 0.088, tail: 0.41, gain: 0.76, crack: 2750 },
    geometry: {
      receiver: [3.3, 4.3, 15.7, 1.55, -3.15],
      barrel: [1.28, 1.28, 9, 1.8, -26.5],
      stock: { kind: 'skeleton', shape: [1.35, 3.25, 12.3, 1.2, 10], finish: 'poly' },
      furniture: 'poly', handguard: [3.75, 3.95, 12.8, 1.3, -16.1], optic: { kind: 'scope', shape: [1.4, 11, 6.7, -5.6] },
      magazine: { kind: 'curved', y: -0.6, z: -7.4, pitch: 0.11, curve: 0.72, clamped: true },
    },
    kick: jolt(0.83),
    supportGrip: [-0.5, -1.3, -16],
    // On the pair's turning axis, behind it from the eye, so the glove stays put while the pair flips over.
    magazineGrip: [0, 0, -3],
  },
  [WEAPON.ULLR]: {
    runes: [engraveOn(1.32, 1, 'yr', 2, 1.8, -4), engraveOn(-1.32, -1, 'yr', 2, 1.8, -4)],
    ...SNIPER_PRESENTATION,
    muzzle: [0, 1.7, -37.4],
    sightTop: 7.3,
    casing: casing(CASING_BRASS.variant, 1.38, [1.9, 2.4, 1]),
    voice: { noiseFreq: 1240, noiseQ: 0.67, decay: 0.18, thump: 78, thumpDecay: 0.13, tail: 0.7, gain: 0.88, crack: 3750 },
    shotMotion: 'bolt',
    reload: 'boltShortThrow',
    geometry: {
      receiver: [2.65, 3.8, 15, 1.35, -3.7],
      barrel: [1.05, 1.05, 23, 1.7, -22],
      stock: { kind: 'fixed', shape: [2.8, 3.6, 12.5, 0.25, 9.6], finish: 'wood', pitch: 0.08 },
      glass: 'green-ringed', optic: [1.2, 11, 5.7, -3.8],
      magazine: [2, 3.4, 3.5, -1.8, -5.75, 0],
      clip: [-2, 3.45, -6],
    },
    kick: jolt(1.15),
    supportGrip: [-0.45, -0.7, -14],
    magazineGrip: [-0.95, -1.8, 0.65],
  },
  [WEAPON.FENRIR]: {
    // Behind the charging handle, which covers z -6.5 to -3.5 on the right side.
    runes: [engraveOn(1.75, 1, 'gleipnir', 2.2, 1.5, -1.6), engraveOn(-1.75, -1, 'gleipnir', 2.2, 1.5, -1.6)],
    ...SNIPER_PRESENTATION,
    reload: 'sniperSlapHandle',
    muzzle: [0, 1.9, -43.4],
    sightTop: 8.2,
    casing: casing(CASING_BRASS.variant, 1.45, [2, 2.75, -4.6]),
    voice: { noiseFreq: 1160, noiseQ: 0.63, decay: 0.18, thump: 71, thumpDecay: 0.13, tail: 0.63, gain: 0.86, crack: 3850 },
    geometry: {
      receiver: [3.5, 4.7, 18, 1.55, -4],
      barrel: [1.4, 1.4, 22, 1.9, -28.5],
      stock: { kind: 'fixed', shape: [3.3, 4.6, 13.6, 0.45, 11.3], finish: 'poly' },
      glass: 'green', optic: [1.65, 16.6, 6.15, -4.3], action: 'self-loading', handguard: [3.3, 3.6, 12.5, 1.1, -18.3],
      magazine: [2.4, 8.2, 4.75, -4.5, -7.1, 0.09],
    },
    kick: jolt(1.03),
    supportGrip: [-0.5, -1.35, -18],
    magazineGrip: [-1, -3.7, 0.8],
  },
  [WEAPON.SURTR]: {
    // Behind the charging handle, as on the Fenrir.
    runes: [engraveOn(1.65, 1, 'cweorth', 2.2, 1.2, -1.6), engraveOn(-1.65, -1, 'cweorth', 2.2, 1.2, -1.6)],
    ...SNIPER_PRESENTATION,
    reload: 'sniperSideRack',
    muzzle: [0, 1.8, -40.4],
    sightTop: 7.8,
    casing: casing(CASING_BRASS.variant, 1.34, [1.85, 2.6, -4.8]),
    voice: { noiseFreq: 1490, noiseQ: 0.7, decay: 0.145, thump: 87, thumpDecay: 0.105, tail: 0.51, gain: 0.8, crack: 3330 },
    geometry: {
      receiver: [3.3, 4.4, 16.5, 1.45, -3.75],
      barrel: [1.25, 1.25, 15, 1.8, -29],
      stock: { kind: 'skeleton', shape: [1.5, 3.9, 12.5, 1.1, 10.25], finish: 'poly' },
      glass: 'green-ringed', optic: [1.35, 13.1, 6, -5], action: 'self-loading', handguard: [3.75, 3.45, 16.2, 1.35, -18.5],
      magazine: [2.35, 10.1, 4, -5.5, -7.35, 0.23],
    },
    kick: jolt(0.9),
    supportGrip: [-0.55, -1.15, -18.5],
    magazineGrip: [-0.95, -4.3, 0.8],
  },
};

for (const def of Object.values(WEAPONS)) {
  if (!def.suppressed) continue;
  const spec = RENDER_SPECS[def.id];
  RENDER_SPECS[def.id] = {
    ...spec,
    smoke: null,
    voice: spec.voice && { ...spec.voice, gain: spec.voice.gain * shotGain(def) },
    tracer: { standard: { ...SINGLE_TRACER, style: SUPPRESSED_TRACER } },
    flashSize: (spec.flashSize ?? 14) * SUPPRESSED_FLASH_SCALE,
  };
}

export function renderSpec(id: WeaponId): RenderSpec {
  const spec = RENDER_SPECS[id];
  if (!spec) throw new RangeError(`Missing render spec for weapon ${id}`);
  return spec;
}

/**
 * Where a gun's ammo indicator stands: `x` the centre across the gun, `y` the top face the pips lie on, `z` the centre along the gun
 * and `length` the row's length along it (model units). The pips are flush on the top, so they add nothing to the gun's bounds.
 */
export interface AmmoPipsMount { x: number; y: number; z: number; length: number }

/** Share of the receiver's length the default indicator row takes. Tuning value. */
const AMMO_ROW_SHARE = 0.5;
/** Gap between the row's rear end and the receiver's rear end (model units). Tuning value. */
const AMMO_REAR_MARGIN_UNITS = 1;

/**
 * The indicator's place on a gun: its `ammoPips` override, else the default, a row on the top rear of the receiver at the left edge (the
 * side the shooter sees first). Null for a gun with no receiver: the hammer, the MGL, the shield and the Draupnir's drum show their rounds.
 */
export function ammoPipsOf(spec: RenderSpec): AmmoPipsMount | null {
  if (spec.ammoPips) return spec.ammoPips;
  if (!('geometry' in spec) || !('receiver' in spec.geometry)) return null;
  const [width, height, length, y, z] = spec.geometry.receiver;
  const rowLength = length * AMMO_ROW_SHARE;
  const rearEnd = z + length / 2 - AMMO_REAR_MARGIN_UNITS;
  return { x: -width / 2 + AMMO_PIP_WIDTH_UNITS / 2, y: y + height / 2, z: rearEnd - rowLength / 2, length: rowLength };
}

/** Whether a weapon carries an ammo indicator: it has a magazine and a receiver to put the row on. */
export function hasAmmoPips(id: WeaponId): boolean {
  return weaponDef(id).mag > 0 && ammoPipsOf(renderSpec(id)) !== null;
}
