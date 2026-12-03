import { WEAPON, weaponDef, type WeaponId } from '@calindra-strike/shared';
import { TRACER_EVERY } from './belt-anim.ts';
import {
  BELT_ROUND, BELT_TRACER, BUCKSHOT, CASING_BRASS, CASING_SHELL, SINGLE_TRACER,
  SNIPER_ROUND, SNIPER_VAPOR, type ProjectileRule,
} from './fx-tuning.ts';
import type { KickFeel } from './kick-anim.ts';
import type { GunPlacement } from './weapon-placement.ts';
import type { ShotVoice } from '../sound-packs/voices.ts';

type Point = readonly [x: number, y: number, z: number];
type Box = readonly [width: number, height: number, length: number, y: number, z: number];
type Cylinder = readonly [radius: number, length: number, y: number, z: number];
type Furniture = 'poly' | 'wood' | 'gun2' | 'steel';
type Stock = { shape: Box; finish: Furniture; pitch?: number; kind: 'fixed' | 'skeleton' };
type CurvedMagazine = { kind: 'curved'; y: number; z: number; pitch: number; curve: number };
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

export interface MagazineExchange {
  clearAt: number;
  approach: number;
  rockRad: number;
  /** Fraction of the bolt phase over which the gun returns to hip. */
  settle: readonly [number, number];
  /** Start and end offsets from the seated cue. */
  seat: readonly [number, number];
  freeFall: boolean;
  liftsBolt: boolean;
}

export interface GeometryByFamily {
  pistol: { receiver: Box; barrel: Cylinder; magazine: Magazine };
  smg: { receiver: Box; barrel: Box; stock: SmgStock; magazine: SmgMagazine };
  rifle: { receiver: Box; barrel: Box; stock: Stock; handguard: Box; furniture: Furniture; optic: 'dot' | 'iron'; magazine: CurvedMagazine | StraightMagazine };
  shotgun: { receiver: Box; barrel: Box; stock: Stock; handguard: Box; furniture: Furniture; magazine: Box };
  sniper: { receiver: Box; barrel: Box; stock: Stock; optic: Cylinder; magazine: Magazine };
  lmg: { receiver: Box; barrel: Box; stock: Stock; handguard: Box; magazine: Magazine };
}

type GeometrySpec = {
  [Family in keyof GeometryByFamily]: { family: Family; geometry: GeometryByFamily[Family] }
}[keyof GeometryByFamily];

export type RenderSpec = (GeometrySpec | { family: 'melee' | 'special' }) & {
  muzzle: Point;
  /** Model units above the weapon origin, at the top of the sight or centre of the dot. */
  sightTop: number;
  casing: CasingSpec | null;
  smoke: { heatPerShot: number; sizeScale: number } | null;
  tracer: ProjectileRule;
  voice: ShotVoice | null;
  placement: GunPlacement;
  kick: KickFeel;
  reload: 'special' | 'standard' | MagazineExchange;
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
export const LONG_GUN: GunPlacement = { position: [6, -6.4, -13], rotation: [0, 0.045, 0], scale: 0.62 };

const AWP_MAG_ROCK_RAD = 0.5;
const EXCHANGE = {
  // `settle`: the share of the bolt phase over which the gun rolls back to its normal view.
  // `seat`: where the seating clack starts and ends in the in phase, as offsets from the seated cue; the AWP spreads it so the heavy gun is not jolted.
  pistol: { freeFall: true, liftsBolt: false, clearAt: 0.59, approach: 0.34, rockRad: 0, settle: [0.52, 1], seat: [-0.02, 0.15] },
  rifle: { freeFall: false, liftsBolt: false, clearAt: 0.69, approach: 0.46, rockRad: 0.55, settle: [0.52, 1], seat: [-0.02, 0.15] },
  sniper: { freeFall: false, liftsBolt: true, clearAt: 0.69, approach: 0.46, rockRad: AWP_MAG_ROCK_RAD, settle: [0, 0.5], seat: [-0.15, 0.25] },
} satisfies Record<string, MagazineExchange>;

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

export const DEFAULT_KICK = jolt(0.7);
const HEAVY_KICK = jolt(1.6);
const LONG_GUN_EXCHANGE = { left: 0.5, up: 3, yaw: 0.5, roll: 0.3 };
export const RIFLE_DOT_HEIGHT_UNITS = 6.2;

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
  reload: 'standard',
  placement: LONG_GUN,
  sightTop: 5.3,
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
  reload: EXCHANGE.pistol,
  geometry: {
    receiver: [1.6, 1.8, 8, 2, -2.5],
    barrel: [0.56, 4, 2, -4.12],
    magazine: [1.1, 4.4, 1.8, -2.4, 0.9, -0.25],
  },
  exchangeFraming: { left: 2.2, up: 3.5, yaw: 0.95, roll: -0.2 },
  magazineGrip: [1.25, -3.9, 2.2],
  placement: PISTOL,
  kick: DEFAULT_KICK,
  supportGrip: [-2.2, -2.6, 0.4],
  flashSize: 9,
} satisfies RenderSpec;

const RENDER_SPECS: Readonly<Record<WeaponId, RenderSpec>> = {
  [WEAPON.HAMMER]: {
    family: 'melee',
    muzzle: [0, 16, -3.5],
    sightTop: 5,
    casing: null,
    smoke: null,
    voice: null,
    tracer: TRACER.melee,
    reload: 'standard',
    placement: HAMMER,
    kick: DEFAULT_KICK,
  },
  [WEAPON.MGL]: {
    family: 'special',
    muzzle: [0, 4.6, -25],
    sightTop: 9.5,
    casing: null,
    smoke: null,
    voice: { noiseFreq: 530, noiseQ: 0.65, decay: 0.13, thump: 62, thumpDecay: 0.16, tail: 0.36, gain: 0.85, crack: 1700 },
    tracer: SINGLE_ROUND,
    reload: 'special',
    placement: MGL,
    kick: jolt(1.8),
  },
  [WEAPON.PISTOL]: RENDER_PISTOL,
  [WEAPON.RIFLE]: {
    family: 'rifle',
    muzzle: [0, 1.8, -34],
    sightTop: RIFLE_DOT_HEIGHT_UNITS,
    casing: casing(CASING_BRASS.variant, 1.3, [1.5, 2.6, -5]),
    smoke: { heatPerShot: 0.22, sizeScale: 1.2 },
    voice: { noiseFreq: 1500, noiseQ: 0.7, decay: 0.13, thump: 95, thumpDecay: 0.09, tail: 0.45, gain: 0.75, crack: 2600 },
    tracer: SINGLE_ROUND,
    reload: EXCHANGE.rifle,
    geometry: {
      receiver: [3, 5, 16, 1.5, -4],
      barrel: [1.2, 1.2, 10, 1.8, -27],
      stock: { kind: 'fixed', shape: [2.6, 4.4, 11, 0.8, 9], finish: 'poly' },
      furniture: 'poly',
      handguard: [3.2, 4, 10, 1.5, -17],
      optic: 'dot',
      magazine: { kind: 'curved', y: -0.9, z: -8, pitch: 0.16, curve: 1 },
    },
    exchangeFraming: LONG_GUN_EXCHANGE,
    magazineGrip: [-0.4, -7.2, -0.9],
    placement: LONG_GUN,
    kick: DEFAULT_KICK,
    magazineDropRoll: 0,
  },
  [WEAPON.SMG]: {
    family: 'smg',
    muzzle: [0, 1.6, -14.5],
    sightTop: 5.3,
    casing: casing(CASING_BRASS.variant, 1.1, [1.5, 2.6, -2]),
    smoke: { heatPerShot: 0.2, sizeScale: 1.1 },
    voice: { noiseFreq: 2100, noiseQ: 0.8, decay: 0.08, thump: 120, thumpDecay: 0.05, tail: 0.3, gain: 0.55, crack: 3000 },
    tracer: SINGLE_ROUND,
    reload: 'standard',
    geometry: {
      receiver: [3, 4.5, 12, 1.5, -3],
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
    family: 'shotgun',
    muzzle: [0, 2.1, -29.5],
    sightTop: 3.5,
    casing: casing(CASING_SHELL.variant, 1.6, [1.5, 1.2, -4]),
    smoke: { heatPerShot: 0.45, sizeScale: 1.4 },
    voice: { noiseFreq: 900, noiseQ: 0.5, decay: 0.22, thump: 70, thumpDecay: 0.16, tail: 0.6, gain: 0.95, crack: 1800 },
    tracer: TRACER.shotgun(weaponDef(WEAPON.SHOTGUN).pellets),
    reload: 'standard',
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
    family: 'sniper',
    muzzle: [0, 1.8, -42],
    sightTop: 5,
    casing: casing(CASING_BRASS.variant, 1.5, [2.2, 2.4, 1]),
    smoke: { heatPerShot: 0.5, sizeScale: 1.4 },
    voice: { noiseFreq: 1100, noiseQ: 0.6, decay: 0.25, thump: 60, thumpDecay: 0.2, tail: 1.1, gain: 1.0, crack: 4200 },
    tracer: TRACER.sniper,
    shotMotion: 'bolt',
    reload: EXCHANGE.sniper,
    geometry: {
      receiver: [3, 4.5, 16, 1.5, -4],
      barrel: [1.5, 1.5, 26, 1.8, -25],
      stock: { kind: 'fixed', shape: [3, 5.2, 13, 0.6, 10], finish: 'gun2' },
      optic: [1.5, 15, 5.7, -4],
      magazine: [2.4, 6.6, 4.6, -3.6, -6, 0],
    },
    exchangeFraming: LONG_GUN_EXCHANGE,
    magazineGrip: [-1.2, -4.3, 1],
    placement: LONG_GUN,
    kick: HEAVY_KICK,
  },
  [WEAPON.LMG]: {
    family: 'lmg',
    muzzle: [0, 2, -34],
    sightTop: 6.7,
    casing: casing(CASING_BRASS.variant, 1.3, [2.3, 3, -1]),
    smoke: { heatPerShot: 0.2, sizeScale: 1.3 },
    voice: { noiseFreq: 1300, noiseQ: 0.7, decay: 0.12, thump: 85, thumpDecay: 0.1, tail: 0.5, gain: 0.75, crack: 2400 },
    tracer: TRACER.lmg,
    reload: 'standard',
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
    ...RENDER_PISTOL,
    muzzle: [0, 2, -6.65],
    voice: { noiseFreq: 2250, noiseQ: 0.9, decay: 0.09, thump: 148, thumpDecay: 0.06, tail: 0.25, gain: 0.55, crack: 3350 },
    geometry: { receiver: [1.8, 1.6, 7.8, 2.1, -2.5], barrel: [0.53, 3.9, 2, -4.4], magazine: [1.18, 4.5, 1.85, -2.4, 0.9, -0.25] },
    kick: jolt(0.57),
  },
  [WEAPON.SINDRI]: {
    ...RENDER_PISTOL,
    muzzle: [0, 2, -7.55],
    voice: { noiseFreq: 2050, noiseQ: 0.9, decay: 0.09, thump: 120, thumpDecay: 0.06, tail: 0.25, gain: 0.55, crack: 3000 },
    geometry: { receiver: [1.95, 2.05, 8.9, 1.875, -2.8], barrel: [0.64, 4.7, 2, -5], magazine: [1.25, 4.6, 2.05, -2.45, 0.85, -0.21] },
    kick: jolt(0.89),
  },
  [WEAPON.GUNGNIR]: {
    ...RENDER_PISTOL,
    muzzle: [0, 2, -10.1],
    casing: casing(CASING_BRASS.variant, 1.35, [1.16, 2, -1.5]),
    smoke: { heatPerShot: 0.42, sizeScale: 1.2 },
    flashSize: 12,
    voice: { noiseFreq: 1350, noiseQ: 0.9, decay: 0.09, thump: 85, thumpDecay: 0.06, tail: 0.25, gain: 0.78, crack: 2500 },
    geometry: { receiver: [2.35, 2.2, 11.8, 1.8, -3.8], barrel: [0.88, 6, 2, -6.9], magazine: [1.35, 4.9, 2.2, -2.6, 0.95, -0.19] },
    kick: jolt(1.5),
  },
  [WEAPON.HUGINN]: {
    ...RENDER_PISTOL,
    muzzle: [0, 2, -8.55],
    voice: { noiseFreq: 2700, noiseQ: 0.9, decay: 0.09, thump: 155, thumpDecay: 0.06, tail: 0.25, gain: 0.55, crack: 3700 },
    geometry: { receiver: [1.65, 1.6, 9.8, 2.1, -3.4], barrel: [0.49, 5.2, 2, -5.8], magazine: [1.12, 5.0, 2.45, -2.65, 0.85, -0.26] },
    kick: jolt(0.62),
  },
  [WEAPON.CORVOS]: {
    ...RENDER_PISTOL,
    muzzle: [0, 2, -8.05],
    voice: { noiseFreq: 2200, noiseQ: 0.9, decay: 0.09, thump: 127, thumpDecay: 0.06, tail: 0.25, gain: 0.55, crack: 3150 },
    geometry: { receiver: [1.9, 1.8, 8.4, 2, -2.6], barrel: [0.63, 5.4, 2, -5.2], magazine: [1.34, 6.5, 2.1, -3.35, 0.85, -0.24] },
    magazineGrip: [1.25, -5.1, 2.2],
    kick: jolt(0.81),
  },
  [WEAPON.TEMPESTADE]: {
    family: 'shotgun',
    muzzle: [0, 2.1, -26],
    sightTop: 3.6,
    casing: casing(CASING_SHELL.variant, 1.6, [1.7, 1.5, -4]),
    smoke: { heatPerShot: 0.36, sizeScale: 1.3 },
    voice: { noiseFreq: 1030, noiseQ: 0.55, decay: 0.17, thump: 88, thumpDecay: 0.12, tail: 0.5, gain: 0.88, crack: 2200 },
    tracer: TRACER.shotgun(weaponDef(WEAPON.TEMPESTADE).pellets),
    reload: 'standard',
    geometry: {
      receiver: [3.4, 4.8, 13, 1.2, -2],
      barrel: [1.45, 1.45, 18, 2.1, -16.5],
      stock: { kind: 'skeleton', shape: [1.2, 2.5, 11, 0.7, 10], finish: 'steel', pitch: 0.08 },
      furniture: 'poly',
      handguard: [3.05, 2.8, 9, 0.3, -16.5],
      magazine: [1.55, 1.55, 18, 0.3, -15.5],
    },
    placement: LONG_GUN,
    kick: jolt(1.15),
    supportGrip: [-0.4, -1.4, -17],
    reloadRiseUnits: 7,
  },
  [WEAPON.LOKI]: {
    ...SMG_PRESENTATION,
    muzzle: [0, 1.7, -8.8],
    casing: casing(CASING_BRASS.variant, 1.15, [1.8, 2.6, -2]),
    smoke: { heatPerShot: 0.24, sizeScale: 1.15 },
    voice: { noiseFreq: 1950, noiseQ: 0.8, decay: 0.09, thump: 115, thumpDecay: 0.06, tail: 0.28, gain: 0.63, crack: 2900 },
    geometry: {
      receiver: [3.6, 4.5, 9.5, 1.5, -2],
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
    ...SMG_PRESENTATION,
    muzzle: [0, 1.8, -22.5],
    casing: casing(CASING_BRASS.variant, 1, [1.5, 2.6, -2]),
    smoke: null,
    voice: { noiseFreq: 1250, noiseQ: 0.7, decay: 0.055, thump: 130, thumpDecay: 0.035, tail: 0.12, gain: 0.32, crack: 1800 },
    geometry: {
      receiver: [2.8, 4.3, 10, 1.5, -3],
      barrel: [2.65, 2.65, 14, 1.8, -15.4],
      stock: { kind: 'fixed', shape: [2.8, 2.6, 2, 1.1, 3], finish: 'poly' },
      magazine: { kind: 'straight', shape: [1.7, 8.8, 2.3, -4.55, 0.55, -0.26] },
    },
    kick: jolt(0.48),
    supportGrip: [-0.7, -1.6, -7.5],
    flashSize: 4,
  },
  [WEAPON.VALQUIRIA]: {
    ...SMG_PRESENTATION,
    muzzle: [0, 1.7, -21.6],
    casing: casing(CASING_BRASS.variant, 1.25, [1.9, 2.6, -2]),
    smoke: { heatPerShot: 0.24, sizeScale: 1.2 },
    voice: { noiseFreq: 1700, noiseQ: 0.72, decay: 0.105, thump: 100, thumpDecay: 0.075, tail: 0.36, gain: 0.69, crack: 2650 },
    geometry: {
      receiver: [3.8, 4.9, 16, 1.2, -4.8],
      barrel: [1.35, 1.35, 9, 1.7, -17],
      stock: { finish: 'poly', frame: [[1.45, 0.9, 10.5, 2.5, 8.1], [1.45, 0.85, 10.5, -0.05, 8.1], [1.9, 3.6, 0.95, 1.2, 13.1]] },
      magazine: { kind: 'straight', shape: [2.2, 8.3, 3.2, -4.35, -6, 0.02] },
    },
    kick: jolt(0.92),
    supportGrip: [-0.65, -1.8, -12],
  },
  [WEAPON.SKADI]: {
    ...SMG_PRESENTATION,
    muzzle: [0, 2.1, -16.6],
    sightTop: 6.9,
    casing: casing(CASING_BRASS.variant, 1, [0, -1.2, 4]),
    smoke: { heatPerShot: 0.17, sizeScale: 0.95 },
    voice: { noiseFreq: 2300, noiseQ: 0.82, decay: 0.075, thump: 145, thumpDecay: 0.045, tail: 0.25, gain: 0.58, crack: 3400 },
    geometry: {
      receiver: [3.9, 4.9, 22, 1.2, -2.5],
      barrel: [1.45, 1.45, 3.2, 2.1, -14.9],
      stock: { finish: 'poly', frame: [[3.9, 4.5, 3.6, -0.65, 8.6], [2.6, 0.95, 17, -4.35, -0.25], [2.6, 4.25, 2.2, -2.45, -8.2]] },
      magazine: { kind: 'top', shape: [3.05, 1.6, 15, 4.45, -3.75, 0], sight: [1.25, 3.25, 2.4, 5.275, -12.45] },
    },
    kick: jolt(0.65),
    supportGrip: [-0.8, -2.5, -8.2],
    magazineGrip: [-1.5, 0.45, 2],
    reloadFraming: { roll: 0.48, dip: 2.6 },
    magazineDropRoll: 0,
  },
};

export function renderSpec(id: WeaponId): RenderSpec {
  const spec = RENDER_SPECS[id];
  if (!spec) throw new RangeError(`Missing render spec for weapon ${id}`);
  return spec;
}
