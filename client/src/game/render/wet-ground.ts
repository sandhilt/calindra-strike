import type { MapDef } from '@calindra-strike/shared';
import * as THREE from 'three';
import type { WeatherMix } from '@calindra-strike/shared';
import { RAIN_CELL_UNITS, rainReach, stepSnowCover, stepWetness } from './rain-wet.ts';

// Tuning values of the wet look.
const WET_DARKEN = 0.5;
/** Standing water reads darker than the wet ground around it. */
const PUDDLE_DARKEN = 0.45;
const WET_ROUGHNESS = 0.38;
const PUDDLE_ROUGHNESS = 0.04;
/** Walls only catch the rain blown at them. */
const WALL_SHARE = 0.45;
const PUDDLE_SCALE_PER_UNIT = 0.011;
// Gathered snow stays thin and uneven: at most half white, never a full cover, so players stay easy to see.
const SNOW_MAX = 0.4;
const SNOW_ROUGHNESS = 0.85;
const SNOW_COLOR = '0.9, 0.92, 0.95';
/** Soot is a dark grey dust on the scenery; it is one more share of this hook, not a second system. */
const SOOT_COLOR = '0.1, 0.095, 0.09';

const VERTEX_HEAD = /* glsl */ `
varying vec3 vWetPosition;
varying vec3 vWetNormal;
`;
const VERTEX_BODY = /* glsl */ `
  vec4 wetPosition = vec4(transformed, 1.0);
  vec3 wetNormal = objectNormal;
  #ifdef USE_INSTANCING
    wetPosition = instanceMatrix * wetPosition;
    wetNormal = mat3(instanceMatrix) * wetNormal;
  #endif
  vWetPosition = (modelMatrix * wetPosition).xyz;
  vWetNormal = mat3(modelMatrix) * wetNormal;
`;
const FRAGMENT_HEAD = /* glsl */ `
uniform float wetness;
uniform float wetPuddles;
uniform float snowCover;
uniform float wetSoot;
uniform vec3 wetVent;
uniform sampler2D wetReach;
uniform vec4 wetGrid;
varying vec3 vWetPosition;
varying vec3 vWetNormal;
float wetHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wetNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wetHash(i), wetHash(i + vec2(1.0, 0.0)), f.x), mix(wetHash(i + vec2(0.0, 1.0)), wetHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float wetOpen(vec2 cell, float y) {
  return step(texture2D(wetReach, (cell + 0.5) / wetGrid.zw).r, y + 2.0);
}
`;
/** Sets `wetShare` (how wet this pixel is) and `wetPuddle` (standing water on flat ground), and darkens the colour. */
const FRAGMENT_COLOR = /* glsl */ `
  float wetShare = 0.0;
  float wetPuddle = 0.0;
  float snowAmount = 0.0;
  float sootAmount = 0.0;
  if (wetness > 0.0 || snowCover > 0.0 || wetSoot > 0.0) {
    vec3 wetUp = normalize(vWetNormal);
    // A wall asks about the open cell in front of it, not about the one it stands in.
    vec2 cell = (vWetPosition.xz + wetUp.xz * ${RAIN_CELL_UNITS.toFixed(1)} - wetGrid.xy) / ${RAIN_CELL_UNITS.toFixed(1)} - 0.5;
    vec2 low = floor(cell);
    vec2 part = cell - low;
    // Open only when all four cells around the point are open, so a roof edge never leaks into the ground beside it.
    float open = min(
      min(wetOpen(low, vWetPosition.y), wetOpen(low + vec2(1.0, 0.0), vWetPosition.y)),
      min(wetOpen(low + vec2(0.0, 1.0), vWetPosition.y), wetOpen(low + vec2(1.0, 1.0), vWetPosition.y)));
    float flatness = smoothstep(0.6, 0.95, wetUp.y);
    float side = step(-0.5, wetUp.y) * ${WALL_SHARE.toFixed(2)};
    wetShare = wetness * open * mix(side, 1.0, flatness);
    // Snow lies only on flat open ground, unevenly, and never on a puddle.
    float snowPatch = smoothstep(0.52, 0.86, wetNoise(vWetPosition.xz * 0.05) * 0.7 + wetNoise(vWetPosition.xz * 0.2) * 0.3);
    float snowShare = snowCover * open * flatness * snowPatch;
    snowAmount = ${SNOW_MAX.toFixed(2)} * snowShare;
    // Soot lies thin and uneven on flat open ground, streaks down walls, and thins with distance from the volcano's vent.
    if (wetSoot > 0.0 && open > 0.0) {
      float sootPatch = wetNoise(vWetPosition.xz * 0.04) * 0.6 + wetNoise(vWetPosition.xz * 0.18) * 0.4;
      float sootStreak = wetNoise(vec2((vWetPosition.x + vWetPosition.z) * 0.35, vWetPosition.y * 0.03));
      float sootCover = mix(smoothstep(0.3, 0.75, sootPatch) * 0.9, smoothstep(0.4, 0.8, sootStreak) * 0.7, 1.0 - flatness);
      float far = mix(1.0, 0.45, smoothstep(300.0, 1400.0, distance(vWetPosition, wetVent)));
      sootAmount = wetSoot * open * far * sootCover * 0.85;
    }
    if (wetPuddles > 0.0 && wetShare > 0.0 && flatness > 0.0) {
      vec2 pool = vWetPosition.xz * ${PUDDLE_SCALE_PER_UNIT.toFixed(4)};
      float depth = wetNoise(pool) * 0.7 + wetNoise(pool * 3.1 + 7.3) * 0.3;
      wetPuddle = flatness * wetShare * smoothstep(0.92 - 0.2 * wetness, 1.0 - 0.2 * wetness, depth) * (1.0 - smoothstep(0.0, 0.2, snowShare));
    }
    diffuseColor.rgb *= (1.0 - ${WET_DARKEN.toFixed(2)} * wetShare) * (1.0 - ${PUDDLE_DARKEN.toFixed(2)} * wetPuddle);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${SNOW_COLOR}), snowAmount);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${SOOT_COLOR}), sootAmount);
  }
`;
const FRAGMENT_ROUGHNESS = /* glsl */ `
  roughnessFactor = mix(roughnessFactor, min(roughnessFactor, ${WET_ROUGHNESS.toFixed(2)}), wetShare);
  roughnessFactor = mix(roughnessFactor, ${PUDDLE_ROUGHNESS.toFixed(2)}, wetPuddle);
  roughnessFactor = mix(roughnessFactor, ${SNOW_ROUGHNESS.toFixed(2)}, snowAmount);
  roughnessFactor = mix(roughnessFactor, 0.95, sootAmount);
`;

function after(shader: string, chunk: string, code: string): string {
  const include = `#include <${chunk}>`;
  if (!shader.includes(include)) throw new Error(`wet ground: the shader has no ${chunk}`);
  return shader.replace(include, () => `${include}\n${code}`);
}

/** Plain matte or metal scenery gets wet; lit signs, screens, glass and water keep their own look. */
function soaks(material: THREE.Material): material is THREE.MeshStandardMaterial {
  return material instanceof THREE.MeshStandardMaterial && !material.transparent && material.emissive.getHex() === 0;
}

/** Each instance gets its own program key, so a new instance never reuses a shader that holds an old one's uniforms. */
let instances = 0;

interface Hooks {
  readonly onBeforeCompile: THREE.Material['onBeforeCompile'];
  readonly customProgramCacheKey: THREE.Material['customProgramCacheKey'];
}

/**
 * Rain wets the scenery it reaches: surfaces under the open sky darken and shine, flat ones gather puddles, and what
 * stands under a roof stays dry. It changes the map's own materials, so it adds no draw call. Built only on the tiers
 * with `wetGround`; `dispose` puts the materials' own hooks back and drops their compiled programs.
 */
export class WetGround {
  private readonly materials: readonly THREE.MeshStandardMaterial[];
  private readonly saved = new Map<THREE.MeshStandardMaterial, Hooks>();
  private readonly reach: THREE.DataTexture;
  private readonly wetness = { value: 0 };
  private readonly snow = { value: 0 };
  private readonly soot = { value: 0 };
  private readonly sootVent = { value: new THREE.Vector3() };
  private readonly puddles: { value: number };
  private started = false;

  constructor(map: Pick<MapDef, 'boxes' | 'bounds'>, materials: Iterable<THREE.Material>, puddles: boolean) {
    const { minX, minZ, columns, rows, heights } = rainReach(map.boxes, map.bounds);
    this.reach = new THREE.DataTexture(heights, columns, rows, THREE.RedFormat, THREE.FloatType);
    this.reach.needsUpdate = true;
    this.puddles = { value: puddles ? 1 : 0 };
    const uniforms = {
      wetness: this.wetness,
      wetPuddles: this.puddles,
      snowCover: this.snow,
      wetSoot: this.soot,
      wetVent: this.sootVent,
      wetReach: { value: this.reach },
      wetGrid: { value: new THREE.Vector4(minX, minZ, columns, rows) },
    };
    const key = ++instances;
    this.materials = [...materials].filter(soaks);
    for (const material of this.materials) {
      const before: Hooks = { onBeforeCompile: material.onBeforeCompile, customProgramCacheKey: material.customProgramCacheKey };
      this.saved.set(material, before);
      material.onBeforeCompile = (shader, renderer) => {
        before.onBeforeCompile.call(material, shader, renderer);
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = VERTEX_HEAD + after(shader.vertexShader, 'project_vertex', VERTEX_BODY);
        shader.fragmentShader = FRAGMENT_HEAD + after(after(shader.fragmentShader, 'color_fragment', FRAGMENT_COLOR), 'roughnessmap_fragment', FRAGMENT_ROUGHNESS);
      };
      material.customProgramCacheKey = () => `${before.customProgramCacheKey.call(material)}|wet-ground-${key}`;
      material.dispose();
      material.needsUpdate = true;
    }
  }

  /** The soot on the scenery 0..1 (a light cover on the volcano's ground, full in the flood) and the vent it thins from. */
  setSoot(level: number, vent?: { readonly x: number; readonly y: number; readonly z: number }): void {
    this.soot.value = level;
    if (vent) this.sootVent.value.set(vent.x, vent.y, vent.z);
  }

  /** The first call takes the ground as the weather has left it, so whoever joins in a storm does not watch it soak or pile up. */
  update(dt: number, weather: Pick<WeatherMix, 'rain' | 'snow' | 'heat'>): void {
    const step = this.started ? dt : Infinity;
    this.wetness.value = stepWetness(this.wetness.value, weather.rain, step);
    this.snow.value = stepSnowCover(this.snow.value, weather.snow, weather.rain, weather.heat, step);
    this.started = true;
  }

  dispose(): void {
    for (const material of this.materials) {
      const before = this.saved.get(material);
      if (before) {
        material.onBeforeCompile = before.onBeforeCompile;
        material.customProgramCacheKey = before.customProgramCacheKey;
      }
      material.dispose();
      material.needsUpdate = true;
    }
    this.saved.clear();
    this.reach.dispose();
  }
}
