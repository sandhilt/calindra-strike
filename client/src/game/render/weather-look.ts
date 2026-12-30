import { denseFogShare, type FogRange, type WeatherMix, weatherFogRange } from '@calindra-strike/shared';
import * as THREE from 'three';
import type { DayLook } from './day-look.ts';

// Tuning values: how far full gloom (1) dims the light. The sun goes most; the hemisphere light and the exposure stay
// close to day, so players stay visible at range in a storm at night (day-look.test.ts holds the floor).
const GLOOM_SUN = 0.55;
/** The sun disc's colour fades this fast per unit of gloom, so cloud of 1/3 already hides it (the disc is drawn at 6x). */
const GLOOM_SUN_FADE_PER_GLOOM = 3;
const GLOOM_HEMI = 0.2;
const GLOOM_EXPOSURE = 0.25;
const GLOOM_SKY_DARKEN = 0.3;
// The sky greys hard under cloud; the fog greys less, so embers still warm it (weather-look.test.ts).
const GLOOM_SKY_GREY_PER_GLOOM = 2.4;
const GLOOM_SKY_GREY_MAX = 0.9;
const GLOOM_FOG_GREY_PER_GLOOM = 1.6;
const GLOOM_FOG_GREY_MAX = 0.85;
// Cover above half the dome is overcast: it greys and lifts the sky, and hides the sun disc (scattered cloud leaves it).
const OVERCAST_FROM = 0.5;
const OVERCAST_GREY = 0.8;
const OVERCAST_LIGHT = 0.6;
/** Horizon brightness (linear luma) where the silver lift is at full strength (tuning value). Night horizons sit well below it. */
const OVERCAST_LIFT_FULL_LUMA = 0.3;
const OVERCAST_SUN_FADE = 1;
const FOG_TINT_SHARE = 0.7;
const SNOW_FOG_SHARE = 0.7;
const SNOW_HEMI_GAIN = 0.1;
const EMBER_SHARE = 0.35;
const DUST_FOG_SHARE = 0.7;
const DUST_SKY_SHARE = 0.35;
/** The additive halos and neon wash are gone by half a dense fog (a nevasca, a sandstorm), not only in a full neblina (tuning value). */
const HALO_FADE_PER_DENSE = 2;
/** A sandstorm (dust in a dense fog) takes the whole sky to the sand's colour, not only the horizon (tuning value). */
const DUST_STORM_SKY_SHARE = 0.6;
// A scorching sun (heat): a stronger, warmer sun, a bleached sky and a warm haze low down, by day only (tuning values).
const HEAT_SUN = 0.3;
const HEAT_EXPOSURE = 0.08;
const HEAT_SKY_SHARE = 0.35;
const HEAT_HAZE_SHARE = 0.45;
const HEAT_SUN_WARM = 0.25;
/** Horizon brightness (linear luma) where the heat starts and where it is full: night horizons sit near 0.1 to 0.15, days above 0.4. */
const HEAT_DAY_FROM_LUMA = 0.18;
const HEAT_DAY_FULL_LUMA = 0.4;
// Smog: a yellow-brown haze in the low air, a dulled sky and an orange sun (tuning values).
const SMOG_FOG_SHARE = 0.65;
const SMOG_HORIZON_SHARE = 0.55;
const SMOG_SKY_GREY = 0.35;
const SMOG_SUN_SHARE = 0.4;
const FLASH_HEMI = 0.9;
const FLASH_EXPOSURE = 0.35;
const FLASH_SKY_SHARE = 0.5;

const FOG_TINT = new THREE.Color('#d5dbe2');
const SNOW_TINT = new THREE.Color('#f2f7fc');
const EMBER_TINT = new THREE.Color('#ff8a3c');
const DUST_TINT = new THREE.Color('#c9a77a');
const RADIOACTIVE_TINT = new THREE.Color('#93a06a');
const FLASH_TINT = new THREE.Color('#dfe8ff');
const HEAT_SKY = new THREE.Color('#b7d3ea');
const HEAT_HAZE = new THREE.Color('#f1e0bf');
const HEAT_SUN_TINT = new THREE.Color('#ffe2b0');
const SMOG_TINT = new THREE.Color('#b59f72');
const SMOG_SUN = new THREE.Color('#ffb070');
/** The silver-grey an overcast sky lifts toward, so a cloudy day reads bright rather than as a black cloud. */
const OVERCAST_SKY = new THREE.Color('#9aa4af');
const grey = new THREE.Color();
const range: FogRange = { near: 0, far: 0 };

/** 0 below half cover, 1 under full cover: how overcast the sky is. Scattered cloud (the clear sky's) stays 0. */
export function overcastShare(cloud: number): number {
  return Math.min(1, Math.max(0, (cloud - OVERCAST_FROM) / (1 - OVERCAST_FROM)));
}

/** Linear brightness of a colour, with the weights the greyscale uses. */
export function lumaOf(color: THREE.Color): number {
  return color.r * 0.3 + color.g * 0.59 + color.b * 0.11;
}

/**
 * How far an overcast sky lifts toward silver, 0..1 of the way. It is the full share where the sky is bright (by day) and
 * little where it is dark, squared so the lift falls away fast: a cloudy night stays dark instead of turning grey.
 * `horizonLuma` is the look's horizon before the grade.
 */
export function overcastLiftShare(overcast: number, horizonLuma: number): number {
  const bright = Math.min(1, Math.max(0, horizonLuma / OVERCAST_LIFT_FULL_LUMA));
  return OVERCAST_LIGHT * overcast * bright * bright;
}

function desaturate(color: THREE.Color, share: number): void {
  const luma = lumaOf(color);
  color.lerp(grey.setRGB(luma, luma, luma), share);
}

/** Sky colours under gloom: greyer and darker. Desaturating keeps each colour's own brightness, so the darkening does the rest. */
function greyen(sky: THREE.Color, greyShare: number, gloom: number): void {
  desaturate(sky, greyShare);
  sky.multiplyScalar(1 - GLOOM_SKY_DARKEN * gloom);
}

/**
 * Grades a day look toward the weather in place: gloom dims the light and greys the sky, fog pulls the far plane in
 * and whitens the air, snow cools and brightens the fog, embers warm it, and a lightning flash (0..1) lifts the light
 * for a moment. It only writes values, so the same look code runs on every tier.
 */
export function gradeForWeather(look: DayLook, mix: WeatherMix, flash: number): void {
  look.sunIntensity *= 1 - GLOOM_SUN * mix.gloom;
  // The sun disc and its halo are drawn in the sun colour, so fading the colour fades them with the cloud. Cloud hides
  // the sun outright; it does not dim it to a bright blob.
  const overcast = overcastShare(mix.cloud);
  look.sun.multiplyScalar(Math.max(0, 1 - GLOOM_SUN_FADE_PER_GLOOM * mix.gloom - OVERCAST_SUN_FADE * overcast));
  look.hemiIntensity *= (1 - GLOOM_HEMI * mix.gloom) * (1 + SNOW_HEMI_GAIN * mix.snow);
  look.exposure *= 1 + GLOOM_EXPOSURE * mix.gloom;
  const skyGrey = Math.min(GLOOM_SKY_GREY_MAX, GLOOM_SKY_GREY_PER_GLOOM * mix.gloom + OVERCAST_GREY * overcast);
  const lift = overcastLiftShare(overcast, lumaOf(look.skyHorizon));
  look.skyTop.lerp(OVERCAST_SKY, lift);
  look.skyHorizon.lerp(OVERCAST_SKY, lift);
  look.skyBottom.lerp(OVERCAST_SKY, lift);
  greyen(look.skyTop, skyGrey, mix.gloom);
  greyen(look.skyHorizon, skyGrey, mix.gloom);
  greyen(look.skyBottom, skyGrey, mix.gloom);
  desaturate(look.fog, Math.min(GLOOM_FOG_GREY_MAX, GLOOM_FOG_GREY_PER_GLOOM * mix.gloom));

  look.fog.lerp(FOG_TINT, FOG_TINT_SHARE * mix.fog);
  look.fog.lerp(SNOW_TINT, SNOW_FOG_SHARE * mix.snow);
  look.skyHorizon.lerp(EMBER_TINT, EMBER_SHARE * mix.embers);
  look.fog.lerp(EMBER_TINT, EMBER_SHARE * mix.embers);
  // Dust hangs in the low air, so it hazes the horizon and the fog tan rather than the whole sky.
  look.fog.lerp(DUST_TINT, DUST_FOG_SHARE * mix.dust);
  look.skyHorizon.lerp(DUST_TINT, DUST_SKY_SHARE * mix.dust);
  look.fog.lerp(RADIOACTIVE_TINT, 0.32 * mix.radiation);
  look.skyHorizon.lerp(RADIOACTIVE_TINT, 0.2 * mix.radiation);
  gradeHeat(look, mix.heat);
  gradeSmog(look, mix.smog);
  const dense = denseFogShare(mix.fog);
  look.skyTop.lerp(DUST_TINT, DUST_STORM_SKY_SHARE * mix.dust * dense);
  // Under a dense fog the sky at the horizon and below takes the fog's colour, so far walls dissolve into it with no edge.
  look.skyHorizon.lerp(look.fog, dense);
  look.skyBottom.lerp(look.fog, dense);
  // Lamp halos are additive, so the fog would only add its own colour to them: a dense fog takes them away instead.
  look.halo *= Math.max(0, 1 - HALO_FADE_PER_DENSE * dense);
  weatherFogRange(look.fogNear, look.fogFar, mix.fog, range);
  look.fogFar = range.far;
  look.fogNear = range.near;

  if (flash > 0) {
    look.hemiIntensity += FLASH_HEMI * flash;
    look.exposure *= 1 + FLASH_EXPOSURE * flash;
    look.skyTop.lerp(FLASH_TINT, FLASH_SKY_SHARE * flash);
  }
}

/**
 * A scorching sun: the sun shines stronger and warmer, the sky bleaches toward a pale blue and a warm haze sits on the
 * horizon and in the fog. It scales with how bright the sky is, so a hot climate at night is just a clear night.
 */
function gradeHeat(look: DayLook, heat: number): void {
  if (heat <= 0) return;
  const bright = Math.min(1, Math.max(0, (lumaOf(look.skyHorizon) - HEAT_DAY_FROM_LUMA) / (HEAT_DAY_FULL_LUMA - HEAT_DAY_FROM_LUMA)));
  const share = heat * bright;
  look.sunIntensity *= 1 + HEAT_SUN * share;
  look.exposure *= 1 + HEAT_EXPOSURE * share;
  look.sun.lerp(HEAT_SUN_TINT, HEAT_SUN_WARM * share);
  look.skyTop.lerp(HEAT_SKY, HEAT_SKY_SHARE * share);
  look.skyHorizon.lerp(HEAT_HAZE, HEAT_HAZE_SHARE * share);
  look.fog.lerp(HEAT_HAZE, HEAT_HAZE_SHARE * share);
}

/** Smog: a yellow-brown haze in the fog and on the horizon, a dulled sky and a sun that shines orange through it. */
function gradeSmog(look: DayLook, smog: number): void {
  if (smog <= 0) return;
  look.fog.lerp(SMOG_TINT, SMOG_FOG_SHARE * smog);
  look.skyHorizon.lerp(SMOG_TINT, SMOG_HORIZON_SHARE * smog);
  look.skyBottom.lerp(SMOG_TINT, SMOG_HORIZON_SHARE * smog);
  desaturate(look.skyTop, SMOG_SKY_GREY * smog);
  look.sun.lerp(SMOG_SUN, SMOG_SUN_SHARE * smog);
}

/** How fast the weather leaves or takes the viewer who steps under a roof or out of it, per second (tuning value). */
const SHELTER_PER_SECOND = 3;

/** The viewer's shelter, 0 in the open to 1 under a roof, eased so a doorway does not switch the air in one frame. */
export function easeShelter(shelter: number, roofed: boolean, seconds: number): number {
  const step = SHELTER_PER_SECOND * Math.max(0, seconds);
  return roofed ? Math.min(1, shelter + step) : Math.max(0, shelter - step);
}

/** Keeps the sand, the fog and the wind out of closed rooms: they fade with the viewer's shelter. Rain and snow already stop at the roof. */
export function shelterWeather(mix: WeatherMix, shelter: number): void {
  const open = 1 - shelter;
  mix.dust *= open;
  mix.fog *= open;
  mix.wind *= open;
  mix.hail *= open;
  mix.radiation *= open;
  mix.dustDevil *= open;
}
