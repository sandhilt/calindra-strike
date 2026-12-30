import * as THREE from 'three';

/** What the paint reads every frame: how strong the neon is (0..1) and the phase of the wave that runs down the lights. */
export interface NeonUniforms {
  readonly uNeon: { value: number };
  readonly uBeat: { value: number };
  /** 1 alive, 0 dead: the lamps of a dead one are out and its skin has gone dull. */
  readonly uLife: { value: number };
}

const NOISE_GLSL = `
#ifdef SPECIMEN_SKIN
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float rot(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
#endif`;

/** Rot in blotches and veins under the skin, from noise on the rest position. The lit pieces (neon over 0.5) stay clean. */
const SKIN_GLSL = `
float vein = 0.0;
float lamp = step(0.5, max(vNeon.r, max(vNeon.g, vNeon.b)));
// The room's light and the tone mapping wash a bright lamp out to white, so its paint is deeper than its colour (tuning).
diffuseColor.rgb = mix(diffuseColor.rgb, pow(diffuseColor.rgb, vec3(1.9)) * 0.62, lamp);
diffuseColor.rgb *= mix(mix(0.6, 0.14, lamp), 1.0, uLife);
#ifdef SPECIMEN_SKIN
  float skin = 1.0 - lamp;
  float blotch = 0.6 * rot(vRest * 0.24) + 0.4 * rot(vRest * 0.8);
  vein = skin * (1.0 - smoothstep(0.0, 0.045, abs(rot(vRest * 0.3 + 7.0) - 0.5)));
  diffuseColor.rgb *= mix(1.0, mix(0.5, 1.2, smoothstep(0.32, 0.62, blotch)), skin);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.006, 0.008), 0.65 * vein);
#endif`;

/** The paint glows a little by itself (0.34 of its colour); the neon adds the light of the pieces and of the veins near them. Its gain makes up for the tinted glass in front (tuning). */
const GLOW_GLSL = `
float wave = 0.5 + 0.5 * sin(uBeat - vRest.y * 0.11);
// A lamp keeps to its hue (a deeper colour, a low gain): any brighter and the tone mapping turns it white.
vec3 light = mix(vNeon * 2.4, pow(vNeon, vec3(2.6)) * 0.7, lamp);
totalEmissiveRadiance += diffuseColor.rgb * 0.34 + light * uNeon * (0.7 + 0.9 * wave * wave) * (1.0 + 2.5 * vein);`;

/** Fresh uniforms for one creature's paint: each creature has its own neon strength and wave. */
export function newNeonUniforms(): NeonUniforms {
  return { uNeon: { value: 0 }, uBeat: { value: 0 }, uLife: { value: 1 } };
}

/** A creature's paint: its neon reads `uniforms`, so each creature keeps its own strength. The rot and veins are on or off (`setSpecimenSkin`). */
export function specimenPaint(uniforms: NeonUniforms): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide });
  const after = (source: string, chunk: string, code: string) => source.replace(`#include <${chunk}>`, () => `#include <${chunk}>\n${code}`);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = after(shader.vertexShader, 'common', 'attribute vec3 neon;\nvarying vec3 vNeon;\nvarying vec3 vRest;');
    shader.vertexShader = after(shader.vertexShader, 'begin_vertex', 'vNeon = neon;\nvRest = position;');
    shader.fragmentShader = after(shader.fragmentShader, 'common', `uniform float uNeon;\nuniform float uBeat;\nuniform float uLife;\nvarying vec3 vNeon;\nvarying vec3 vRest;\n${NOISE_GLSL}`);
    shader.fragmentShader = after(shader.fragmentShader, 'color_fragment', SKIN_GLSL);
    shader.fragmentShader = after(shader.fragmentShader, 'emissivemap_fragment', GLOW_GLSL);
  };
  return material;
}

/** The rot and veins of the skin cost three noise reads per pixel, so the tier decides (`neonWash`: high and low). */
export function setSpecimenSkin(material: THREE.MeshStandardMaterial, on: boolean): void {
  if (on === ('SPECIMEN_SKIN' in (material.defines ?? {}))) return;
  const { SPECIMEN_SKIN: _, ...rest } = material.defines ?? {};
  material.defines = on ? { ...rest, SPECIMEN_SKIN: '' } : rest;
  material.needsUpdate = true;
}
