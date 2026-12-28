import * as THREE from 'three';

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
    vec3 crust = vec3(1.02,0.88,0.85)*max(0.025,relief);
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
    return min(vec3(1.0),mix(crust,melt,openMelt));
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
