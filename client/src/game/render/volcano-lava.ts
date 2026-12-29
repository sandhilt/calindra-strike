import * as THREE from 'three';
import { ERUPTION_BASE_HALF_UNITS } from '@calindra-strike/shared';

/**
 * The volcano's lava, one function and its material. Every lava surface on the Vulcão uses it: the crater lake, the pools,
 * and the flood plane, so the map looks like the flood all the time. A second candidate may replace `lavaColour`, so the
 * GLSL stays in this module alone.
 *
 * Detail: `LAVA_DETAIL` 2 is the full function (high), 1 drops the fine terms (low), 0 is one still octave (performance).
 */

/** Shared by every volcano material, so one frame sets them all. Written by `setVolcanoFrame`. */
export const VOLCANO_UNIFORMS = {
  /** Seconds on the scene clock: the lava drifts and the seams pulse with it. */
  uTime: { value: 0 },
  /** World size of one screen pixel per unit of distance from the camera. */
  uPixelScale: { value: 0.002 },
  /** The flood's share 0..1: lava heats and the rock's seams and the lava's brightness rise. */
  uFlood: { value: 0 },
  /** The seams' glow 0..1: the warning brightens them, the flood fully. */
  uSeam: { value: 0 },
};

export type LavaDetail = 0 | 1 | 2;

export const LAVA_GLSL = `// Four lattice corners in parallel, signed values.
float ashNoise(vec2 p) {
    uvec2 i = uvec2(ivec2(floor(p)));
    uvec4 h = (i.x + uvec4(0,1,0,1))*1597334677u
            + (i.y + uvec4(0,0,1,1))*3812015801u;
    h = (h ^ (h >> 16u))*2246822519u;
    vec4 v = vec4(h)*(2.0/4294967296.0)-1.0;
    vec2 f = fract(p);
    f = f*f*(3.0-2.0*f);
    vec2 r = mix(v.xz,v.yw,f.x);
    return mix(r.x,r.y,f.y);
}

float ashBand(vec2 p, float scale, float px) {
    float fade = 1.0-smoothstep(0.23,0.85,px/scale);
    if (fade <= 0.0) return 0.0;
    return ashNoise(p/scale)*fade;
}

vec3 magmaRamp(float x) {
    return vec3(0.56+0.44*smoothstep(0.0,0.33,x),
                0.025+0.96*smoothstep(0.12,1.1,x),
                0.006+0.57*smoothstep(0.7,1.29,x));
}


vec3 lavaColour(vec2 w, float t, float heat, float px) {
    mat2 spin = mat2(0.8,0.6,-0.6,0.8);
    vec2 a = spin*(w+vec2(0.47,-0.31)*t);
#if LAVA_DETAIL >= 1
    vec2 drift = vec2(ashNoise(w/82.0+t*0.009),ashNoise(a/65.0+37.0));
#else
    vec2 drift = vec2(0.0);
#endif
    vec2 b = a+29.0*drift;
    vec2 q = spin*b + 7.0*vec2(ashBand(b,19.0,px),ashBand(b+73.0,15.0,px));
    float fold = ashBand(q,9.0,px);
#if LAVA_DETAIL >= 2
    float grit = ashBand(spin*a,1.25,px);
    float chip = ashBand(q,3.6,px);
    float dust = ashBand(a,0.49,px);
    float eddy = ashBand(spin*q+vec2(0.6,-0.2)*t,23.0,px);
#else
    float grit = 0.0;
    float chip = 0.0;
    float dust = 0.0;
    float eddy = 0.0;
#endif
    float sheet = ashBand(q,54.0,px)+0.14*fold;
#if LAVA_DETAIL >= 1
    sheet += 0.38*ashBand(spin*q,20.0,px);
#endif
    float pressure = ashNoise(b/84.0+12.0);
    float width = 0.20+0.17*pressure+0.085*eddy+0.14*heat+0.38*heat*heat*heat;
    float depth = width-abs(sheet)+0.063*chip+0.041*grit+0.023*dust;
    float blur = min(0.32,0.015+0.055*px);
    float openMelt = smoothstep(-blur,blur,depth);
    float temp = depth*2.58+0.14+0.14*eddy+0.13*fold+0.08*chip;
    vec3 melt = magmaRamp(temp);
#if LAVA_DETAIL >= 2
    float ribs = sin(2.0*q.y+6.0*fold+chip)*(1.0-smoothstep(0.28,1.25,px));
#else
    float ribs = 0.0;
#endif
    float relief = 0.098+0.042*fold+0.045*chip+0.038*grit+0.061*dust+0.037*ribs;
    vec3 crust = vec3(0.62,0.52,0.5)*pow(max(0.02,relief),1.35);
#if LAVA_DETAIL >= 1
    float split = abs(ashBand(spin*q,13.0,px)+0.19*chip+0.06*grit);
    float ember = (1.0-smoothstep(0.01,0.115,split))*smoothstep(0.05,0.67,fold);
    crust += vec3(0.64,0.083,0.01)*ember*(1.0-smoothstep(0.35,1.65,px));
#endif
#if LAVA_DETAIL >= 2
    float pores = smoothstep(0.57,0.95,grit+0.4*dust+0.22*fold);
    crust += vec3(0.68,0.068,0.009)*pores*(0.63+0.37*sin(t*1.25+7.0*fold));
#endif
    crust += vec3(0.35,0.047,0.004)*exp2(min(depth,0.0)*10.0);
    vec3 c = mix(crust,melt,openMelt);
    return c/max(1.0,max(c.r,max(c.g,c.b)));
}
`;

const VERTEX = `
varying vec3 vWorld;
varying float vDist;
#include <fog_pars_vertex>
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  vDist = length(mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = `
uniform float uTime;
uniform float uPixelScale;
uniform float uFlood;
uniform float uAnimated;
uniform float uHeat;
uniform float uAlpha;
varying vec3 vWorld;
varying float vDist;
#include <fog_pars_fragment>
${LAVA_GLSL}
void main() {
  float heat = uHeat + 0.4 * uFlood;
  vec3 col = lavaColour(vWorld.xz, uTime * uAnimated, heat, vDist * uPixelScale);
  gl_FragColor = vec4(col, uAlpha);
  #include <fog_fragment>
}
`;

/**
 * A lava surface: `heat` is its base heat (the crater and the pools use 0.5), `alpha` its opacity, and `detail` the tier's
 * level (0 draws it still). The fog and the dark sky apply as on every other surface.
 */
export function lavaMaterial(detail: LavaDetail, heat: number, alpha = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: { LAVA_DETAIL: detail },
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: VOLCANO_UNIFORMS.uTime,
        uPixelScale: VOLCANO_UNIFORMS.uPixelScale,
        uFlood: VOLCANO_UNIFORMS.uFlood,
        uAnimated: { value: detail > 0 ? 1 : 0 },
        uHeat: { value: heat },
        uAlpha: { value: alpha },
      },
    ]),
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    fog: true,
    transparent: alpha < 1,
    depthWrite: alpha >= 1,
    side: THREE.DoubleSide,
  });
}

/**
 * The flood sheet's cover. It fills everything the server burns, out to `uFront`: a body of lava whose irregular front
 * reaches the rule in tongues and stops `tongueUnits` behind it in bays, and between the two a thin glowing sheet of
 * `sheetAlpha` (tuning values).
 */
export const FLOOD_SHEET = { tongueUnits: 60, sheetAlpha: 0.78 } as const;

/**
 * The sheet's opacity `insideUnits` behind the rule's front (negative: ahead of it, where only the shader's faint halo is),
 * where the lobe's `tongue` is 0 (bay) to 1 (tongue). The GLSL below does the same with the same numbers.
 */
export function floodSheetAlpha(insideUnits: number, tongue: number, bodyAlpha: number): number {
  if (insideUnits <= 0) return 0;
  return insideUnits > FLOOD_SHEET.tongueUnits * (1 - tongue) ? bodyAlpha : FLOOD_SHEET.sheetAlpha;
}

/** The flood's lava: the same lava, cut by the flood's front (`uFront`) and moving outward from the crater (`uFlowPhase`). */
const FLOOD_FRAGMENT = `
uniform vec2 uCenter;
uniform float uFront;
// After the flood the sheet runs off into the grates: uDrain 0..1, each grate as centre and half size.
uniform float uDrain;
uniform float uDrainReach;
#if DRAIN_COUNT > 0
uniform vec4 uDrains[DRAIN_COUNT];
#endif
uniform float uFlowPhase;
uniform float uAnimated;
uniform float uHeat;
uniform float uAlpha;
uniform float uPixelScale;
varying vec3 vWorld;
varying float vDist;
#include <fog_pars_fragment>
${LAVA_GLSL}
void main() {
  vec2 c = vWorld.xz - uCenter;
  float r = length(c);
  vec2 dir = c / max(r, 0.001);
  float ang = atan(c.y, c.x);
  // The server burns everything inside uFront, so lava is drawn all the way there. The body's tongues reach it and its bays
  // stop behind it, where a thin glowing sheet fills the rest.
  float lobe = ashNoise(vec2(cos(ang), sin(ang)) * 3.2 + vec2(3.1, 7.7));
  float tongue = smoothstep(-0.5, 0.7, lobe);
  // The same distance from the volcano's square foot as distanceFromVolcano in shared/src/eruption.ts.
  float inside = uFront - length(max(abs(c) - ${ERUPTION_BASE_HALF_UNITS.toFixed(1)}, 0.0));
  float depth = inside - ${FLOOD_SHEET.tongueUnits.toFixed(1)} * (1.0 - tongue);
  vec2 pull = vec2(0.0);
#if DRAIN_COUNT > 0
  if (uDrain > 0.0) {
    float near = 1e6;
    vec2 to = vec2(0.0);
    for (int i = 0; i < DRAIN_COUNT; i++) {
      vec2 off = vWorld.xz - uDrains[i].xy;
      vec2 gap = sign(off) * max(abs(off) - uDrains[i].zw, 0.0);
      float away = length(gap);
      if (away < near) { near = away; to = -gap / max(away, 0.001); }
    }
    // The grate stays open, so the bars and the streams between them show.
    if (near <= 0.0) discard;
    // The edge draws back in fingers, and the lava on it runs toward the grate.
    float finger = ashNoise(vWorld.xz / 46.0) * 0.6 + ashNoise(vWorld.xz / 17.0 + 5.0) * 0.4;
    float left = 1.0 - uDrain;
    float drawn = uDrainReach * left * left + 34.0 * finger * min(1.0, uDrain * 6.0) * left - near;
    depth = min(depth, drawn);
    inside = min(inside, drawn);
    pull = to * uDrain * 150.0;
  }
#endif
  float ahead = -inside;
  float px = vDist * uPixelScale;
  // The texture is sampled uFlowPhase units nearer the crater, so its features travel outward.
  vec2 w = uCenter + dir * (r - uFlowPhase * uAnimated);
  vec3 col = lavaColour(w - pull * uAnimated, 0.0, uHeat, px);
  col *= mix(1.12, 1.0, smoothstep(40.0, 260.0, r));
  // A smooth bright rim about 10 units wide, then a dark cooled skin behind it: no noise on the edge itself.
  float rim = 1.0 - smoothstep(4.0, 10.0, depth);
  float skin = smoothstep(8.0, 14.0, depth) * (1.0 - smoothstep(30.0, 60.0, depth));
  col = mix(col, vec3(0.10, 0.035, 0.025), skin * 0.8);
  // Running off, the edge cools to a dull red instead of the bright front.
  float fresh = 1.0 - min(1.0, uDrain * 5.0);
  col = mix(col, mix(vec3(0.45, 0.07, 0.02), vec3(1.0, 0.7, 0.26), fresh), rim * 0.95);
  col = mix(col, vec3(1.0, 0.94, 0.66), fresh * (1.0 - smoothstep(0.0, 2.5, depth)));
  // Between the body's front and the rule's: the thin sheet, brighter toward the body and along the rule's edge.
  float body = step(0.0, depth);
  vec3 thin = mix(vec3(0.85, 0.2, 0.02), vec3(1.0, 0.5, 0.08), max(exp(min(depth, 0.0) / 14.0), 1.0 - smoothstep(1.0, 7.0, inside)));
  col = mix(mix(col, thin, fresh), col, body);
  // Just ahead of the rule's edge: a soft glow on the floor.
  float halo = exp(-max(ahead, 0.0) / 6.0);
  float outside = smoothstep(-0.6, 0.6, ahead);
  vec3 halo3 = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.85, 0.5), clamp(halo, 0.0, 1.0));
  col = mix(col, halo3, outside);
  float sheet = mix(${FLOOD_SHEET.sheetAlpha}, uAlpha, body);
  float alpha = mix(sheet, clamp(halo * mix(0.35, 0.85, fresh), 0.0, 1.0), outside);
#if DRAIN_COUNT == 0
  alpha *= 1.0 - uDrain;
#endif
  if (alpha <= 0.01) discard;
  gl_FragColor = vec4(col, alpha);
  #include <fog_fragment>
}
`;

/** The flood's material: the lava cut by the front around `center`. `uDrain` runs it off into the grates. */
export interface FloodLavaMaterial {
  readonly material: THREE.ShaderMaterial;
  readonly uniforms: {
    readonly uFront: THREE.IUniform<number>;
    readonly uFlowPhase: THREE.IUniform<number>;
    readonly uDrain: THREE.IUniform<number>;
  };
}

/**
 * `drains` are the grates the sheet runs off into, as centre and half size; `reach` is the farthest any floor lies from one.
 * With no grates the shader has no run-off and `uDrain` only fades the whole sheet.
 */
export function floodLavaMaterial(detail: LavaDetail, center: THREE.Vector2, heat: number, alpha: number, drains: readonly THREE.Vector4[] = [], reach = 0): FloodLavaMaterial {
  const uFront = { value: 0 };
  const uFlowPhase = { value: 0 };
  const material = new THREE.ShaderMaterial({
    defines: { LAVA_DETAIL: detail, DRAIN_COUNT: drains.length },
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uCenter: { value: center },
        uFront,
        uFlowPhase,
        uDrain: { value: 0 },
        uDrainReach: { value: reach },
        ...(drains.length > 0 ? { uDrains: { value: [...drains] } } : {}),
        uPixelScale: VOLCANO_UNIFORMS.uPixelScale,
        uAnimated: { value: detail > 0 ? 1 : 0 },
        uHeat: { value: heat },
        uAlpha: { value: alpha },
      },
    ]),
    vertexShader: VERTEX,
    fragmentShader: FLOOD_FRAGMENT,
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // UniformsUtils.merge clones the values, so read the uniforms back from the material.
  return { material, uniforms: { uFront: material.uniforms.uFront, uFlowPhase: material.uniforms.uFlowPhase, uDrain: material.uniforms.uDrain } };
}

/** Pixel size per unit of distance, for a camera and the height of the drawing buffer in pixels. */
export function pixelScaleOf(camera: THREE.PerspectiveCamera, viewportHeightPx: number): number {
  return (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / Math.max(1, viewportHeightPx);
}

/** Sets the frame's shared values. Call once a frame, before the volcano's materials draw. */
export function setVolcanoFrame(frame: { time: number; flood: number; glow: number; pixelScale: number }): void {
  VOLCANO_UNIFORMS.uTime.value = frame.time;
  VOLCANO_UNIFORMS.uFlood.value = frame.flood;
  VOLCANO_UNIFORMS.uSeam.value = Math.min(1, frame.glow * 0.5 + frame.flood * 0.5);
  VOLCANO_UNIFORMS.uPixelScale.value = frame.pixelScale;
}
