import type { Quality } from './quality.ts';

export const BURST_ROUND_GAP_MS = 60;
export const SUPPRESSED_FLASH_SCALE = 0.45;

/** Same pull the existing sparks and gibs use, so every particle falls alike. */
export const GRAVITY_UNITS_PER_S2 = 800;

export interface DebrisSpec {
  /** Distance from the centre to the floor when lying on its side. */
  halfHeightUnits: number;
  /** Share of the impact speed kept after a bounce. */
  bounce: number;
  /** Horizontal speed kept per bounce. */
  bounceFriction: number;
  /** Below this impact speed the body stops bouncing and lies down. */
  settleSpeedUnitsPerS: number;
  /** Exponential horizontal slide decay once lying down, per second. */
  slideDragPerS: number;
  /** Seconds it lies on the floor, counted from landing, at full size. */
  holdSeconds: number;
  /** Seconds it then takes to shrink away. */
  shrinkSeconds: number;
  /** Safety net when the body never lands (nothing below it). */
  maxAgeSeconds: number;
  /** Tumble speed in flight, radians per second (each axis is within plus or minus this). */
  spinRadPerS: number;
}

export const MAGAZINE_SPEC: DebrisSpec = {
  halfHeightUnits: 1.6,
  bounce: 0.3,
  bounceFriction: 0.55,
  settleSpeedUnitsPerS: 45,
  slideDragPerS: 9,
  holdSeconds: 2,
  shrinkSeconds: 0.3,
  maxAgeSeconds: 6,
  spinRadPerS: 9,
};

export const CASING_SPEC: DebrisSpec = {
  halfHeightUnits: 0.55,
  bounce: 0.4,
  bounceFriction: 0.6,
  settleSpeedUnitsPerS: 35,
  slideDragPerS: 10,
  holdSeconds: 0.6,
  shrinkSeconds: 0.2,
  maxAgeSeconds: 3,
  spinRadPerS: 28,
};

/** Magazine model size in world units (a box: width, length, depth). */
export const MAGAZINE_SIZE_UNITS = { w: 2.2, l: 7.5, d: 3.2 } as const;
/** Casing model size in world units. */
export const CASING_SIZE_UNITS = { radius: 0.55, length: 2.4 } as const;

/** How a magazine leaves the gun, in units per second. */
export const MAGAZINE_DROP = { downSpeedUnitsPerS: 40, driftUnitsPerS: 22 } as const;

/** Casing ejection velocity in units per second. */
export const CASING_EJECT = {
  sideSpeedUnitsPerS: 95,
  sideJitterUnitsPerS: 35,
  upSpeedUnitsPerS: 90,
  upJitterUnitsPerS: 35,
  backSpeedUnitsPerS: 25,
} as const;

export const CASING_BRASS = { variant: 0, color: '#c9a227' } as const;
export const CASING_SHELL = { variant: 1, color: '#b3261e' } as const;
export const MAGAZINE_COLOR = '#474d55';

export interface SmokeStyle {
  heatDecayPerS: number;
  /** Forward drift out of the barrel, units per second. */
  forwardSpeedUnitsPerS: readonly [number, number];
  riseSpeedUnitsPerS: number;
  jitterUnitsPerS: number;
  dragPerS: number;
  /** Sideways curl: a slow sway of the drift, so a wisp snakes up instead of rising in a line. */
  swayAccelUnitsPerS2: number;
  swayHz: number;
  lifeSeconds: readonly [number, number];
  /** Extra life at full heat, as a share of the base life. */
  lifeHeatBonus: number;
  startSizeUnits: readonly [number, number];
  growthUnits: number;
  growthHeatUnits: number;
  alphaCalm: number;
  alphaHot: number;
  /** Share of the life spent fading in before the fade out. */
  attackShare: number;
  /** Grey level of the smoke, 0..1. */
  color: number;
  /** Puffs per shot, as [heat from, puffs] steps. */
  puffsByHeat: readonly (readonly [number, number])[];
  /** Dust puffs where a bullet hits; 0 skips impact dust. */
  impactDustPuffs: number;
}

/**
 * Barrel smoke per quality. High is the CS 1.6 look: grey wisps that leave the muzzle slowly, rise, curl sideways,
 * swell and linger about a second, thicker on sustained fire, plus dust where bullets hit. Low keeps the lighter,
 * short-lived puffs. Heat runs 0..1 per shooter, rises per shot and falls with time.
 */
export const SMOKE_STYLES: Readonly<Record<Quality, SmokeStyle>> = {
  high: {
    heatDecayPerS: 0.45,
    forwardSpeedUnitsPerS: [10, 24],
    riseSpeedUnitsPerS: 26,
    jitterUnitsPerS: 5,
    dragPerS: 1.6,
    swayAccelUnitsPerS2: 30,
    swayHz: 1.1,
    lifeSeconds: [0.8, 1.25],
    lifeHeatBonus: 0.6,
    startSizeUnits: [2.5, 3.5],
    growthUnits: 10,
    growthHeatUnits: 8,
    alphaCalm: 0.24,
    alphaHot: 0.34,
    attackShare: 0.08,
    color: 0.74,
    puffsByHeat: [[0, 1], [0.35, 2], [0.7, 3]],
    impactDustPuffs: 2,
  },
  low: {
    heatDecayPerS: 0.6,
    forwardSpeedUnitsPerS: [30, 55],
    riseSpeedUnitsPerS: 14,
    jitterUnitsPerS: 8,
    dragPerS: 2.5,
    swayAccelUnitsPerS2: 0,
    swayHz: 0,
    lifeSeconds: [0.35, 0.65],
    lifeHeatBonus: 0.5,
    startSizeUnits: [1.2, 2],
    growthUnits: 4,
    growthHeatUnits: 4,
    alphaCalm: 0.14,
    alphaHot: 0.2,
    attackShare: 0.12,
    color: 0.82,
    puffsByHeat: [[0, 1], [0.6, 2]],
    impactDustPuffs: 0,
  },
  // No smoke at all: the performance tier's smoke budget is zero, so this style is never emitted.
  performance: {
    heatDecayPerS: 0.6,
    forwardSpeedUnitsPerS: [30, 55],
    riseSpeedUnitsPerS: 14,
    jitterUnitsPerS: 8,
    dragPerS: 2.5,
    swayAccelUnitsPerS2: 0,
    swayHz: 0,
    lifeSeconds: [0.35, 0.65],
    lifeHeatBonus: 0,
    startSizeUnits: [1.2, 2],
    growthUnits: 4,
    growthHeatUnits: 0,
    alphaCalm: 0,
    alphaHot: 0,
    attackShare: 0.12,
    color: 0.82,
    puffsByHeat: [],
    impactDustPuffs: 0,
  },
};

/** Dust where a bullet hits a surface: a grey puff blown off along the surface normal. */
export const IMPACT_DUST = {
  speedUnitsPerS: [18, 40],
  lifeSeconds: [0.6, 0.95],
  startSizeUnits: [3, 4.5],
  growthUnits: 12,
  alpha: 0.3,
} as const;


export interface ProjectileStyle {
  headLagUnits: number;
  lengthUnits: number;
  speedUnitsPerS: number;
  minDistanceUnits: number;
  maxAgeSeconds: number;
  widthScale: number;
  color: string;
  opacity: number;
}

export const TRACER: ProjectileStyle = {
  lengthUnits: 120, speedUnitsPerS: 16000, minDistanceUnits: 40, maxAgeSeconds: Infinity,
  headLagUnits: 0, widthScale: 1, color: '#fff3b0', opacity: 0.85,
};

export const BUCKSHOT: ProjectileStyle = {
  ...TRACER, lengthUnits: 4, speedUnitsPerS: 8500, minDistanceUnits: 0.1, maxAgeSeconds: 0.052,
  widthScale: 2.2, color: '#ffdc9a', opacity: 0.95,
};
export const BELT_TRACER: ProjectileStyle = {
  ...TRACER, lengthUnits: 150, widthScale: 1.7, color: '#ff983d', opacity: 1,
};
export const BELT_ROUND: ProjectileStyle = {
  ...TRACER, lengthUnits: 34, widthScale: 1.25, color: '#dcc49a', opacity: 0.45,
};
export const SNIPER_ROUND: ProjectileStyle = {
  ...TRACER, lengthUnits: 215, speedUnitsPerS: 23500,
  widthScale: 2.1, color: '#fff6d8', opacity: 1,
};
export const SNIPER_VAPOR: ProjectileStyle = {
  ...SNIPER_ROUND, lengthUnits: 640, headLagUnits: SNIPER_ROUND.lengthUnits, widthScale: 4, color: '#c3d9ee', opacity: 0.21,
};

export const SUPPRESSED_TRACER: ProjectileStyle = { ...TRACER, opacity: 0.3 };

/** A round of the base's turrets: the preview's yellow line, thicker than a rifle's because it is seen from across the yard. */
export const TURRET_TRACER: ProjectileStyle = { ...TRACER, lengthUnits: 170, widthScale: 1.8, color: '#ffe680', opacity: 1 };

export const PROJECTILE_STYLES = [TRACER, SUPPRESSED_TRACER, TURRET_TRACER, BUCKSHOT, BELT_TRACER, BELT_ROUND, SNIPER_ROUND, SNIPER_VAPOR];

export interface ProjectilePattern {
  pelletsPerShot: number;
  style: ProjectileStyle;
  aim: 'muzzle' | 'shot';
  trail?: ProjectileStyle;
}

export interface ProjectileRule {
  standard: ProjectilePattern;
  high?: ProjectilePattern;
  accent?: { everyNthShot: number; pattern: ProjectilePattern };
}

export const TURRET_ROUND: ProjectilePattern = { pelletsPerShot: 1, style: TURRET_TRACER, aim: 'muzzle' };
export const SINGLE_TRACER: ProjectilePattern = { pelletsPerShot: 1, style: TRACER, aim: 'muzzle' };
