import * as THREE from 'three';
import { denseFogShare, RAIN_CELL_UNITS, SNOW_EDGE, SNOW_LINE_FULL, SNOW_LINE_THIN, stepSnowCover, type RainReach } from '@calindra-strike/shared';
import { stepWetness } from './rain-wet.ts';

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
const SNOW_MAX = 0.88;
const SNOW_ROUGHNESS = 0.95;
/** Warm of white, since the overcast sky light that falls on it is blue. */
const SNOW_COLOR = '1.3, 1.16, 0.96';
/** Desert sand left by a sandstorm: matches the preview's 0.72 cover opacity on dry matte ground and roofs. */
const SAND_MAX = 0.72;
const SAND_ROUGHNESS = 1.0;
const SAND_COLOR = '0.78, 0.56, 0.32';
/** Soot is a dark grey dust on the scenery; it is one more share of this hook, not a second system. */
const SOOT_COLOR = '0.045, 0.04, 0.038';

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
export const FRAGMENT_HEAD = /* glsl */ `
uniform float wetness;
uniform float wetPuddles;
uniform float snowCover;
uniform float sandCover;
uniform float wetSoot;
uniform vec3 wetVent;
uniform sampler2D wetReach;
uniform vec4 wetGrid;
varying vec3 vWetPosition;
varying vec3 vWetNormal;
// A sin-free hash: the sine form is costly on low-end GPUs and gives banding on large coordinates.
float wetHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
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
export const FRAGMENT_COLOR = /* glsl */ `
  float wetShare = 0.0;
  float wetPuddle = 0.0;
  float snowAmount = 0.0;
  float sandAmount = 0.0;
  float sootAmount = 0.0;
  if (wetness > 0.0 || snowCover > 0.0 || sandCover > 0.0 || wetSoot > 0.0) {
    vec3 wetUp = normalize(vWetNormal);
    // A wall asks about the open cell in front of it, not about the one it stands in.
    vec2 cell = (vWetPosition.xz + wetUp.xz * ${RAIN_CELL_UNITS.toFixed(1)} - wetGrid.xy) / ${RAIN_CELL_UNITS.toFixed(1)} - 0.5;
    vec2 low = floor(cell);
    vec2 part = cell - low;
    // Blended over the four cells around the point and dry until most of them are open, so a roof's edge is soft and never leaks in.
    float open = smoothstep(0.5, 0.95, mix(
      mix(wetOpen(low, vWetPosition.y), wetOpen(low + vec2(1.0, 0.0), vWetPosition.y), part.x),
      mix(wetOpen(low + vec2(0.0, 1.0), vWetPosition.y), wetOpen(low + vec2(1.0, 1.0), vWetPosition.y), part.x), part.y));
    float flatness = smoothstep(0.6, 0.95, wetUp.y);
    float side = step(-0.5, wetUp.y) * ${WALL_SHARE.toFixed(2)};
    wetShare = wetness * open * mix(side, 1.0, flatness);
    // Snow and sand lie only on flat open surfaces, unevenly, sharing one drift sample, and never on a puddle.
    float snowShare = 0.0;
    float sandShare = 0.0;
    if ((snowCover > 0.0 || sandCover > 0.0) && open > 0.0 && flatness > 0.0) {
      vec2 spot = vWetPosition.xz;
      float drift = wetNoise(spot * 0.013) * 0.4 + wetNoise(spot * 0.047 + 3.1) * 0.35 + wetNoise(spot * 0.21 + 9.7) * 0.25;
      float grain = 0.82 + 0.18 * wetNoise(spot * 0.9);
      if (snowCover > 0.0) {
        float line = mix(${SNOW_LINE_THIN.toFixed(2)}, ${SNOW_LINE_FULL.toFixed(2)}, snowCover);
        snowShare = min(1.0, snowCover * 5.0) * open * flatness * grain * smoothstep(line, line + ${SNOW_EDGE.toFixed(2)}, drift);
      }
      if (sandCover > 0.0) {
        float sandLine = mix(${SNOW_LINE_THIN.toFixed(2)}, ${SNOW_LINE_FULL.toFixed(2)}, sandCover);
        sandShare = min(1.0, sandCover * 5.0) * open * flatness * grain * smoothstep(sandLine, sandLine + ${SNOW_EDGE.toFixed(2)}, drift);
      }
    }
    snowAmount = ${SNOW_MAX.toFixed(2)} * snowShare;
    sandAmount = ${SAND_MAX.toFixed(2)} * sandShare;
    // Soot lies thin and uneven on flat open ground, streaks down walls, and thins with distance from the volcano's vent.
    if (wetSoot > 0.0 && open > 0.0) {
      float sootPatch = wetNoise(vWetPosition.xz * 0.04) * 0.6 + wetNoise(vWetPosition.xz * 0.18) * 0.4;
      float sootStreak = wetNoise(vec2((vWetPosition.x + vWetPosition.z) * 0.35, vWetPosition.y * 0.03));
      float sootCover = mix(smoothstep(0.25, 0.62, sootPatch), smoothstep(0.4, 0.8, sootStreak) * 0.7, 1.0 - flatness);
      float far = mix(1.0, 0.6, smoothstep(300.0, 1400.0, distance(vWetPosition, wetVent)));
      sootAmount = wetSoot * open * far * sootCover * 0.85;
    }
    if (wetPuddles > 0.0 && wetShare > 0.0 && flatness > 0.0) {
      vec2 pool = vWetPosition.xz * ${PUDDLE_SCALE_PER_UNIT.toFixed(4)};
      float depth = wetNoise(pool) * 0.7 + wetNoise(pool * 3.1 + 7.3) * 0.3;
      wetPuddle = flatness * wetShare * smoothstep(0.92 - 0.2 * wetness, 1.0 - 0.2 * wetness, depth) * (1.0 - smoothstep(0.0, 0.2, max(snowShare, sandShare)));
    }
    diffuseColor.rgb *= (1.0 - ${WET_DARKEN.toFixed(2)} * wetShare) * (1.0 - ${PUDDLE_DARKEN.toFixed(2)} * wetPuddle);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${SAND_COLOR}), sandAmount);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${SNOW_COLOR}), snowAmount);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${SOOT_COLOR}), sootAmount);
  }
`;
const FRAGMENT_ROUGHNESS = /* glsl */ `
  roughnessFactor = mix(roughnessFactor, min(roughnessFactor, ${WET_ROUGHNESS.toFixed(2)}), wetShare);
  roughnessFactor = mix(roughnessFactor, ${PUDDLE_ROUGHNESS.toFixed(2)}, wetPuddle);
  roughnessFactor = mix(roughnessFactor, ${SAND_ROUGHNESS.toFixed(2)}, sandAmount);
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

/** Sand cover target (0..1): only dust carried by a dense fog (sandstorm), never plain gales or dust devils. */
export function sandCoverTarget(dust: number, fog: number): number {
  return Math.min(1, Math.max(0, dust * denseFogShare(fog)));
}

/** Collects unique materials from `THREE.Mesh` descendants of `roots`, skipping any subtree named in `skipNames`. */
export function collectWetMaterials(
  roots: readonly (THREE.Object3D | undefined)[],
  skipNames: ReadonlySet<string> = new Set(),
): THREE.Material[] {
  const found = new Set<THREE.Material>();
  const visit = (object: THREE.Object3D): void => {
    if (skipNames.has(object.name)) return;
    if (object instanceof THREE.Mesh) {
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material) found.add(material);
      }
    }
    for (const child of object.children) visit(child);
  };
  for (const root of roots) if (root) visit(root);
  return [...found];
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
  private readonly sand = { value: 0 };
  private readonly soot = { value: 0 };
  private readonly sootVent = { value: new THREE.Vector3() };
  private readonly puddles: { value: number };
  private started = false;
  private sandStarted = false;

  constructor(reach: RainReach, materials: Iterable<THREE.Material>, puddles: boolean) {
    const { minX, minZ, columns, rows, heights } = reach;
    this.reach = new THREE.DataTexture(heights, columns, rows, THREE.RedFormat, THREE.FloatType);
    this.reach.needsUpdate = true;
    this.puddles = { value: puddles ? 1 : 0 };
    const uniforms = {
      wetness: this.wetness,
      wetPuddles: this.puddles,
      snowCover: this.snow,
      sandCover: this.sand,
      wetSoot: this.soot,
      wetVent: this.sootVent,
      wetReach: { value: this.reach },
      wetGrid: { value: new THREE.Vector4(minX, minZ, columns, rows) },
    };
    const key = ++instances;
    this.materials = [...new Set(materials)].filter(soaks);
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

  /** How wet the open ground is now (0 dry, 1 soaked): the puddles of the ground hits follow it. */
  get soaked(): number {
    return this.wetness.value;
  }

  setSnow(cover: number): void {
    this.snow.value = cover;
  }

  /** How thick the client-side sand cover is now (0 bare, 1 full). */
  get sandCovered(): number {
    return this.sand.value;
  }

  /**
   * Client-side sand cover fade driven by sandstorm weather (no protocol field, since snow stays server-owned).
   * Reuses `stepSnowCover` for the same gather/clear pacing; settles on the first frame so late joins and paused stills show it.
   */
  setSand(dust: number, fog: number, rain: number, snow: number, dt: number): void {
    const target = snow > 0.05 || this.snow.value > 0.05 ? 0 : sandCoverTarget(dust, fog);
    this.sand.value = stepSnowCover(this.sand.value, target, rain, 0, this.sandStarted ? Math.max(0, dt) : Infinity);
    this.sandStarted = true;
  }

  /** The first frame takes the ground as the rain has left it. */
  update(seconds: number, rain: number): void {
    this.wetness.value = stepWetness(this.wetness.value, rain, this.started ? seconds : Infinity);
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
