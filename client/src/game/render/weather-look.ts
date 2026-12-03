import { weatherFogFar, type WeatherMix } from '@calindra-strike/shared';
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
const grey = new THREE.Color();

function desaturate(color: THREE.Color, share: number): void {
  const luma = color.r * 0.3 + color.g * 0.59 + color.b * 0.11;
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
  look.sun.multiplyScalar(Math.max(0, 1 - GLOOM_SUN_FADE_PER_GLOOM * mix.gloom));
  look.hemiIntensity *= (1 - GLOOM_HEMI * mix.gloom) * (1 + SNOW_HEMI_GAIN * mix.snow);
  look.exposure *= 1 + GLOOM_EXPOSURE * mix.gloom;
  const skyGrey = Math.min(GLOOM_SKY_GREY_MAX, GLOOM_SKY_GREY_PER_GLOOM * mix.gloom);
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
  look.fogFar = weatherFogFar(look.fogFar, mix.fog);
  look.fogNear *= 1 - mix.fog;

  if (flash > 0) {
    look.hemiIntensity += FLASH_HEMI * flash;
    look.exposure *= 1 + FLASH_EXPOSURE * flash;
    look.skyTop.lerp(FLASH_TINT, FLASH_SKY_SHARE * flash);
  }
}
