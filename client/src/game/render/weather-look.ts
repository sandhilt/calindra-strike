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
const FLASH_HEMI = 0.9;
const FLASH_EXPOSURE = 0.35;
const FLASH_SKY_SHARE = 0.5;

const FOG_TINT = new THREE.Color('#d5dbe2');
const SNOW_TINT = new THREE.Color('#f2f7fc');
const EMBER_TINT = new THREE.Color('#ff8a3c');
const DUST_TINT = new THREE.Color('#c9a77a');
const FLASH_TINT = new THREE.Color('#dfe8ff');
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
  // Under a dense fog the sky at the horizon and below takes the fog's colour, so far walls dissolve into it with no edge.
  const dense = denseFogShare(mix.fog);
  look.skyHorizon.lerp(look.fog, dense);
  look.skyBottom.lerp(look.fog, dense);
  // Lamp halos are additive, so the fog would only add its own colour to them: a dense fog takes them away instead.
  look.halo *= 1 - dense;
  weatherFogRange(look.fogNear, look.fogFar, mix.fog, range);
  look.fogFar = range.far;
  look.fogNear = range.near;

  if (flash > 0) {
    look.hemiIntensity += FLASH_HEMI * flash;
    look.exposure *= 1 + FLASH_EXPOSURE * flash;
    look.skyTop.lerp(FLASH_TINT, FLASH_SKY_SHARE * flash);
  }
}
