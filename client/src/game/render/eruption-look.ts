import * as THREE from 'three';
import type { EruptionMood } from '../eruption.ts';
import type { DayLook } from './day-look.ts';

// Tuning values. The flood darkens and reddens the sky and fog, but keeps the sun's contrast and the fog's far plane, so
// crates, walls and players stay readable to about 900 units.
const FLOOD_SKY_SHARE = 0.97;
const FLOOD_FOG_SHARE = 0.9;
const FLOOD_SUN_DIM = 0.5;
const LAVA_BOUNCE_SHARE = 0.6;
const SOOT_SKY_SHARE = 0.5;
const SOOT_FOG_SHARE = 0.6;
const SOOT_SUN_DIM = 0.3;
const SOOT_SKY_DARKEN = 0.3;
const SOOT_FOG_FAR_DIM = 0.1;
const GLOW_SKY_SHARE = 0.15;

const FLOOD_SKY = new THREE.Color('#3a0c06');
const FLOOD_FOG = new THREE.Color('#3a1208');
const GLOW_SKY = new THREE.Color('#8a3414');
/** The lava lights the undersides of crates and walls from below, the glow a player sees on the lower part of things. */
const LAVA_BOUNCE = new THREE.Color('#ff5a14');
const SOOT = new THREE.Color('#2a2220');

/**
 * Grades a day look toward the eruption in place: the warning warms the sky, the flood takes the sky to dark red and sooty
 * black, the fog to a dark red-brown, dims the sun a half and lights the ground from the lava, and the soot greys and darkens
 * what is left after it. The fog's far plane only pulls in by the soot, so distant surfaces keep their edges. It only writes
 * values, so the same look runs on every tier.
 */
export function gradeForEruption(look: DayLook, mood: EruptionMood): void {
  const flood = mood.flood;
  const soot = mood.soot;
  if (flood === 0 && soot === 0 && mood.glow === 0) return;
  for (const sky of [look.skyTop, look.skyHorizon, look.skyBottom]) {
    sky.lerp(GLOW_SKY, GLOW_SKY_SHARE * mood.glow);
    sky.lerp(FLOOD_SKY, FLOOD_SKY_SHARE * flood);
    sky.lerp(SOOT, SOOT_SKY_SHARE * soot);
    sky.multiplyScalar(1 - SOOT_SKY_DARKEN * soot);
  }
  look.fog.lerp(FLOOD_FOG, FLOOD_FOG_SHARE * flood);
  look.fog.lerp(SOOT, SOOT_FOG_SHARE * soot);
  look.hemiGround.lerp(LAVA_BOUNCE, LAVA_BOUNCE_SHARE * flood);
  look.sunIntensity *= Math.max(0, 1 - FLOOD_SUN_DIM * flood - SOOT_SUN_DIM * soot);
  look.fogFar *= 1 - SOOT_FOG_FAR_DIM * soot;
}
