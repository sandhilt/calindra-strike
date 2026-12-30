import type { LavaDetail } from './volcano-lava.ts';
/**
 * Graphics tiers. Every per-tier difference lives in this one table, so the
 * renderer, the world builder and the effects read a profile instead of
 * branching on the tier name. A tier only changes how things look: it never
 * hides a player, an effect that tells where a shot came from, or the bug.
 */

export const QUALITY_TIERS = ['high', 'low', 'performance'] as const;
export type Quality = (typeof QUALITY_TIERS)[number];

/** Size and pace of the scope lens target; 0 pixels turns it off. */
export interface ScopeLensProfile {
  readonly pixels: number;
  readonly everyFrames: number;
}

export const DEFAULT_QUALITY: Quality = 'high';

/**
 * The fire on a body standing in lava (`burning-view.ts`). Zero turns a part off. Performance draws one cheap sheet per burning
 * body and nothing else; its screen edge is the flat glow of the DOM layer, not the screen's fire.
 */
export interface BurnProfile {
  /** Crossed sheets of fire around the body (0 draws no fire). */
  sheets: number;
  /** Embers thrown off per burning body per second. */
  embers: number;
  /** Dark smoke rising from the shoulders per burning body per second. */
  smoke: number;
  /** Tongues of the flames at the screen's lower edge and sides, in first person (0 draws none). */
  screenTongues: number;
}

/** Barrel smoke and casing budgets. A zero turns the effect off. */
export interface FxProfile {
  /** Live spent magazines. */
  magazines: number;
  /** Live ejected casings. */
  casings: number;
  /** Live barrel-smoke puffs. */
  smokePuffs: number;
  /** Live projectiles and their trails. */
  tracers: number;
  /** Share of shots (0..1) that eject a casing. */
  casingChance: number;
  /** Rounds drawn on the machine gun's ammo belt in first person. */
  beltLinks: number;
  /** Impact sparks take the colour of the surface and add long yellow glints. Off draws the plain sparks. */
  sparkle: boolean;
  /** Sweeping rooftop alarm beams. High and low only. */
  sirenBeams: boolean;
  /** The red fan on the ground over what an armed turret covers, an additive sheet as wide as its range. High and low only. */
  turretFan: boolean;
  /** Air hissing out of a shot air conditioning duct for two seconds. High only. */
  ductLeak: boolean;
}

export interface QualityProfile {
  /** Label on the lobby and menu buttons. */
  label: string;
  /** Internal resolution as a share of the window size; the canvas still fills the window. */
  renderScale: number;
  /** Cap on the device pixel ratio before the render scale applies. */
  maxPixelRatio: number;
  /** Edge smoothing. Only read when the renderer is created, so it applies on the next join. */
  antialias: boolean;
  /** Sun shadows. */
  shadows: boolean;
  /** Sun shadow map side in pixels, used when shadows are on. */
  shadowMapPx: number;
  /** Side of the image-based lighting cube in pixels. */
  envMapPx: number;
  /** Light ray-marched lighting, on only where the graphics card supports it. */
  lightRt: boolean;
  /** Base Militar's nearby real ceiling lights. High has four, enough for nearly every spot; low and performance build none. */
  lampLights: number;
  /**
   * Carrapeta holder's floor ring and the dropped beam of light, on for high and low. The dropped spinning top and the
   * holder's flame aura are not gated here: every tier draws them (`CarrapetaView`), the flame as one shared mesh.
   */
  carrapetaAura: boolean;
  /**
   * Whether the holder's flame aura flickers. On for high and low; off for performance, where it holds one shape, so
   * the only per-frame work there is nothing.
   */
  carrapetaGlowPulse: boolean;
  /** Full particle burst from the Azeitadora. On for high only. */
  carrapetaBlastParticles: boolean;
  /**
   * Scenery that moves for looks only: vent fans, fountain water and jet. On for high and low,
   * off for performance, where they stand still. Ceiling fans are not part of this: they turn on every tier. Escalator steps are not part of this: they move on every tier.
   */
  ambientMotion: boolean;
  /** Rings and droplets where feet meet water. On for high and low; off for performance, where they are not even built. */
  waterRipples: boolean;
  /** Faint vapour from vents, pot steam and volcano crater smoke. On for high and low; off for performance, where they are not even built. */
  ventSmoke: boolean;
  /** The fittings, frost and pipes of the base's nitrogen rooms, about 16 draw calls: high and low, never performance. */
  cryoDetail: boolean;
  /** Base furniture vents, instruments and hardware on high and low only. */
  furnitureDetail: boolean;
  /** The eruption's dense soot: a thick dark column over the crater and the smokestacks while the lava runs (`dense-smoke.ts`). High only; built only while an eruption raises it. */
  denseSmoke: boolean;
  toyTrainMotion: boolean;
  /** Flickering kitchen flames. On for high and low; off for performance, where they are not built. */
  kitchenFire: boolean;
  /** A fryer's basket dips into the oil and comes back up, with bubbles and light steam. High only: the other tiers keep the static vat. */
  fryerMotion: boolean;
  /** Store staff working (arms stirring, scanning, handing over). On for high and low; performance holds them at rest with no per-frame work. */
  staffMotion: boolean;
  /** Falling snow where the map theme enables it. On for high and low; off for performance, where it is never built. */
  fallingSnow: boolean;
  /** The sky dome's cloud layer, drawn by the sky shader (high and low; performance keeps the flat sky, and the shader is built without it). */
  skyClouds: boolean;
  /**
   * Share of the weather particle budget (rain streaks, falling snow, embers) on maps with weather: 1 on high, half on low,
   * 0 on performance, where the particles are never built. The look and the sound of the weather run on every tier.
   */
  weatherParticles: number;
  /** Rain splashes and snow rests on the surfaces the sky sees (a share of the draw budget): full on high, half on low, 0 on performance, where nothing is built. */
  groundHits: number;
  /** Hailstones: full on high, half on low, zero on performance, where no particle buffers are built. */
  hailParticles: number;
  /** Share of the Base Militar fog banks (34 large drifting sprites on high, half on low, 0 on performance where nothing is built). */
  fogBanks: number;
  /** Additional dust in the three desert vortices: detail on high and low, zero on performance. */
  dustDevilDust: number;
  /** The volcano's lava moves: the crust drifts and the glow shimmers. On for high and low; performance draws the same plane still. The lava itself is drawn on every tier, since it kills. */
  lavaAnimated: boolean;
  /** The volcano's lava and rock detail: 2 the full look (high), 1 fewer octaves (low), 0 one still octave, with the plain rock (performance). */
  lavaDetail: LavaDetail;
  /** Share of the eruption's extra particles (lava blocks thrown from the crater, the warning's embers, the falling ash): 1 on high, half on low, 0 on performance. */
  eruptionFx: number;
  /** The living volcano: bubbles in the lava, the small eruptions, the fountain's blocks and the crater's embers. 1 on high, half on low, 0 on performance, where it is never built. */
  volcanoLife: number;
  /** Lava splashes: the molten drops a round throws off a pool or the flood, and the glow where it went in. 1 on high, half on low, 0 on performance, where `Effects.moltenSparks` draws the cheap sparks instead. */
  lavaSplash: number;
  /** Rain wets the scenery it reaches: darker, shinier surfaces and puddles (high and low; performance keeps the plain shader). */
  wetGround: boolean;
  /** Standing water in the flat hollows of wet ground (high only: the noise costs a few texture reads a pixel). */
  wetPuddles: boolean;
  /** Christmas string lights and their glow (high only). */
  twinkleLights: boolean;
  /** The neon light washing over a lit baseboard's wall and floor (one blended mesh). On for high and low; off for performance, where it is not built. */
  neonWash: boolean;
  /** The Sandbox's sleeping creatures that animate each frame, round-robin: the rest hold their last pose. Lowest on performance. */
  sandboxSleepersPerFrame: number;
  /** Cold mist on the Sandbox floor, drifting. On for high and low; performance does not build it. */
  sandboxMist: boolean;
  /** Shells of the glow round the lights of the agitated creature in the reactor room's tank, the vertex cost of its lights each. Zero on performance: no glow is built. */
  tankHaloShells: number;
  /** The same for the creatures of the Sandbox, up to thirteen lit at once. Zero on performance. */
  sandboxHaloShells: number;
  /**
   * The lava running off after a flood: the sheet drawing back to the grates, the streams falling through them and the glow
   * sinking into the shaft. On for high and low; performance fades the sheet and keeps the static grate, which only changes colour.
   */
  lavaDrainFlow: boolean;
  /** Soot over the lava grates while they cool. High only. */
  lavaDrainSmoke: boolean;
  /**
   * The base's flyovers: the fighter jet and the transport helicopter passing over the base, drawn with their own models.
   * On for high and low; performance does not build them. The passing sounds (`Sfx.flyby`) play on every tier.
   */
  aircraftFlyovers: boolean;
  /** The vapour over the cooling towers of the Base Militar: 20 big see-through sprites. High and low; performance does not build them. */
  coolingSteam: boolean;
  /** Pieces thrown off when the rescue helicopter blows up (`HelicopterBlast`). Half on low, none on performance, where they are not built. Tuning values. */
  helicopterDebris: number;
  /**
   * Sweeping watchtower searchlight beams (additive cones and clamped ground discs) and patrol jeep headlight cones on
   * Base Militar. On for high and low; off on performance, where they are not built.
   */
  searchlightBeams: boolean;
  /**
   * The sniper scope's rear lens shows what the gun sees: the world drawn again from the eye along the aim, at the scope's zoom,
   * into a square target of `pixels` per side every `everyFrames` frames. High 256 each frame, low 128 every other frame,
   * performance 0 (no target, no second draw, the lens stays a tinted glass).
   */
  scopeLens: ScopeLensProfile;
  /** Minimum gap between redraws of the defuse laptop screen, in ms. */
  laptopScreenRefreshMs: number;
  /** The fire on a burning body and in first person (`BurnProfile`). */
  burning: BurnProfile;
  fx: FxProfile;
}

export const QUALITY: Readonly<Record<Quality, QualityProfile>> = {
  high: {
    label: 'alta',
    renderScale: 1,
    maxPixelRatio: 1.5,
    antialias: true,
    shadows: true,
    shadowMapPx: 2048,
    envMapPx: 256,
    lightRt: true,
    lampLights: 4,
    carrapetaAura: true,
    carrapetaGlowPulse: true,
    carrapetaBlastParticles: true,
    ambientMotion: true,
    waterRipples: true,
    ventSmoke: true,
    furnitureDetail: true,
    cryoDetail: true,
    denseSmoke: true,
    toyTrainMotion: true,
    kitchenFire: true,
    fryerMotion: true,
    staffMotion: true,
    fallingSnow: true,
    skyClouds: true,
    weatherParticles: 1,
    groundHits: 1,
    hailParticles: 1,
    fogBanks: 1,
    dustDevilDust: 1,
    lavaAnimated: true,
    lavaDetail: 2,
    eruptionFx: 1,
    volcanoLife: 1,
    lavaSplash: 1,
    wetGround: true,
    wetPuddles: true,
    twinkleLights: true,
    neonWash: true,
    sandboxSleepersPerFrame: 6,
    sandboxMist: true,
    tankHaloShells: 9,
    sandboxHaloShells: 4,
    lavaDrainFlow: true,
    lavaDrainSmoke: true,
    aircraftFlyovers: true,
    coolingSteam: true,
    helicopterDebris: 36,
    searchlightBeams: true,
    scopeLens: { pixels: 256, everyFrames: 1 },
    laptopScreenRefreshMs: 100,
    burning: { sheets: 3, embers: 14, smoke: 3, screenTongues: 14 },
    fx: { magazines: 8, casings: 32, smokePuffs: 72, tracers: 48, casingChance: 1, beltLinks: 10, sparkle: true, sirenBeams: true, turretFan: true, ductLeak: true },
  },
  low: {
    label: 'leve',
    renderScale: 1,
    maxPixelRatio: 1,
    antialias: false,
    shadows: true,
    shadowMapPx: 1024,
    envMapPx: 256,
    lightRt: false,
    lampLights: 0,
    carrapetaAura: true,
    carrapetaGlowPulse: true,
    carrapetaBlastParticles: false,
    ambientMotion: true,
    waterRipples: true,
    ventSmoke: true,
    furnitureDetail: true,
    cryoDetail: true,
    denseSmoke: false,
    toyTrainMotion: false,
    kitchenFire: true,
    fryerMotion: false,
    staffMotion: true,
    fallingSnow: true,
    skyClouds: true,
    weatherParticles: 0.5,
    groundHits: 0.5,
    hailParticles: 0.5,
    fogBanks: 0.5,
    dustDevilDust: 0.5,
    lavaAnimated: true,
    lavaDetail: 1,
    eruptionFx: 0.5,
    volcanoLife: 0.5,
    lavaSplash: 0.5,
    wetGround: true,
    wetPuddles: false,
    twinkleLights: false,
    neonWash: true,
    sandboxSleepersPerFrame: 4,
    sandboxMist: true,
    tankHaloShells: 5,
    sandboxHaloShells: 2,
    lavaDrainFlow: true,
    lavaDrainSmoke: false,
    aircraftFlyovers: true,
    coolingSteam: true,
    helicopterDebris: 14,
    searchlightBeams: true,
    scopeLens: { pixels: 128, everyFrames: 2 },
    laptopScreenRefreshMs: 100,
    burning: { sheets: 2, embers: 5, smoke: 0, screenTongues: 8 },
    fx: { magazines: 4, casings: 8, smokePuffs: 24, tracers: 16, casingChance: 0.4, beltLinks: 6, sparkle: false, sirenBeams: true, turretFan: true, ductLeak: false },
  },
  performance: {
    label: 'desempenho',
    renderScale: 0.65,
    maxPixelRatio: 1,
    antialias: false,
    shadows: false,
    shadowMapPx: 1024,
    envMapPx: 64,
    lightRt: false,
    lampLights: 0,
    carrapetaAura: false,
    carrapetaGlowPulse: false,
    carrapetaBlastParticles: false,
    ambientMotion: false,
    waterRipples: false,
    ventSmoke: false,
    furnitureDetail: false,
    cryoDetail: false,
    denseSmoke: false,
    toyTrainMotion: false,
    kitchenFire: false,
    fryerMotion: false,
    staffMotion: false,
    fallingSnow: false,
    skyClouds: false,
    weatherParticles: 0,
    groundHits: 0,
    hailParticles: 0,
    fogBanks: 0,
    dustDevilDust: 0,
    lavaAnimated: false,
    lavaDetail: 0,
    eruptionFx: 0,
    volcanoLife: 0,
    lavaSplash: 0,
    wetGround: false,
    wetPuddles: false,
    twinkleLights: false,
    neonWash: false,
    sandboxSleepersPerFrame: 2,
    sandboxMist: false,
    tankHaloShells: 0,
    sandboxHaloShells: 0,
    lavaDrainFlow: false,
    lavaDrainSmoke: false,
    aircraftFlyovers: false,
    coolingSteam: false,
    helicopterDebris: 0,
    searchlightBeams: false,
    scopeLens: { pixels: 0, everyFrames: 1 },
    laptopScreenRefreshMs: 250,
    burning: { sheets: 1, embers: 0, smoke: 0, screenTongues: 0 },
    fx: { magazines: 2, casings: 0, smokePuffs: 0, tracers: 12, casingChance: 0, beltLinks: 4, sparkle: false, sirenBeams: false, turretFan: false, ductLeak: false },
  },
};

/** Lobby and menu options, in the order they are shown. */
export const QUALITY_OPTIONS: readonly { v: Quality; label: string }[] = QUALITY_TIERS.map((v) => ({ v, label: QUALITY[v].label }));

/** Reads a saved or untrusted value; anything unknown falls back to the default tier. */
export function parseQuality(value: unknown): Quality {
  return QUALITY_TIERS.find((tier) => tier === value) ?? DEFAULT_QUALITY;
}

/** Pixels drawn per CSS pixel on one axis. The canvas keeps filling the window, so a value below 1 only blurs it. */
export function renderPixelRatio(profile: QualityProfile, devicePixelRatio: number): number {
  return Math.min(devicePixelRatio, profile.maxPixelRatio) * profile.renderScale;
}
