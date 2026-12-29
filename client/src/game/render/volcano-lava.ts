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

// Quintic value noise with C1-smooth analytical gradient (x = value, yz = d/dp).
vec3 ashNoiseGrad(vec2 p) {
    uvec2 i = uvec2(ivec2(floor(p)));
    uvec4 h = (i.x + uvec4(0,1,0,1))*1597334677u
            + (i.y + uvec4(0,0,1,1))*3812015801u;
    h = (h ^ (h >> 16u))*2246822519u;
    vec4 v = vec4(h)*(2.0/4294967296.0)-1.0;
    vec2 f = fract(p);
    vec2 u = f*f*f*(f*(f*6.0-15.0)+10.0);
    vec2 du = 30.0*f*f*(f*(f-2.0)+1.0);
    float k0 = v.x;
    float k1 = v.y - v.x;
    float k2 = v.z - v.x;
    float k3 = v.x - v.y - v.z + v.w;
    float val = k0 + k1*u.x + k2*u.y + k3*u.x*u.y;
    vec2 grad = du * vec2(k1 + k3*u.y, k2 + k3*u.x);
    return vec3(val, grad);
}

float ashBand(vec2 p, float scale, float px) {
    float fade = 1.0-smoothstep(0.23,0.85,px/scale);
    if (fade <= 0.0) return 0.0;
    return ashNoise(p/scale)*fade;
}

vec3 ashBandGrad(vec2 p, float scale, float px) {
    float fade = 1.0-smoothstep(0.23,0.85,px/scale);
    if (fade <= 0.0) return vec3(0.0);
    vec3 n = ashNoiseGrad(p/scale);
    return vec3(n.x*fade, n.yz*(fade/scale));
}

vec3 magmaRamp(float x) {
    return vec3(0.56+0.44*smoothstep(0.0,0.33,x),
                0.025+0.96*smoothstep(0.12,1.1,x),
                0.006+0.57*smoothstep(0.7,1.29,x));
}

vec3 lavaLit(vec2 w, float t, float heat, float px, vec3 viewDir) {
    mat2 spin = mat2(0.8, 0.6, -0.6, 0.8);
    float h = clamp(heat, 0.0, 1.5);
#if LAVA_DETAIL == 0
    vec3 swell0 = ashBandGrad(w, 34.0, px);
    float bend0 = ashBand(spin * w + 19.0, 18.0, px);
    float vein0 = ashBand(w + vec2(bend0, -bend0) * 10.0, 22.0, px);
    float width0 = 0.25 + 0.14 * swell0.x + 0.14 * h + 0.34 * h * h * h;
    float depth0 = width0 - abs(vein0);
    float blur0 = clamp(0.04 + 0.05 * px, 0.04, 0.30);
    float open0 = smoothstep(-blur0, blur0 * 1.4, depth0);
    vec3 melt0 = magmaRamp(clamp(depth0 * 2.4 + 0.20 + 0.14 * swell0.x, 0.0, 1.4));
    float skin0 = exp(clamp(depth0, -2.0, 0.0) * 5.0);
    vec3 crust0 = vec3(0.065, 0.038, 0.034) * (0.82 + 0.28 * swell0.x)
                + vec3(0.76, 0.12, 0.014) * skin0;
    vec3 n0 = normalize(vec3(-swell0.y * 8.0, 1.0, -swell0.z * 8.0));
    vec3 l0 = normalize(vec3(-0.55, 0.62, -0.35));
    vec3 h0 = l0 + viewDir;
    h0 = h0 / max(length(h0), 0.001);
    float sheen0 = pow(max(dot(n0, h0), 0.0001), 18.0) * 0.24;
    vec3 c0 = mix(crust0, melt0, open0) + vec3(1.0, 0.78, 0.48) * sheen0;
    float m0 = max(c0.r, max(c0.g, c0.b));
    return clamp(c0 / max(1.0, m0 * 0.75 + 0.25), 0.0, 1.0);
#else
    vec2 flowDir = vec2(0.76, -0.65);
    vec2 flowRight = vec2(0.65, 0.76);
    // Heavy floating crust drifts slower than the hotter molten channels beneath it.
    vec2 wCrust = w - flowDir * (t * 2.0);
    vec2 wMelt = w - flowDir * (t * 3.6);

    // Divergence-free macro eddy from one curl potential.
    vec3 psi = ashNoiseGrad(wCrust / 64.0 + vec2(0.0, t * 0.022));
    vec2 eddy = vec2(psi.z, -psi.y);
    vec2 p1 = wMelt + eddy * 20.0;
    vec2 c1 = wCrust + eddy * 14.0;

    // Two-stage viscous folding warp.
    vec3 warpA = ashBandGrad(p1 + vec2(t * 0.85, -t * 0.65), 26.0, px);
    vec3 warpB = ashBandGrad(spin * p1 + vec2(41.3 - t * 0.55, 17.9 + t * 0.75), 18.0, px);
    vec2 foldDisp = vec2(warpA.x, warpB.x) * 10.0 + vec2(warpA.z, -warpA.y) * 110.0;
    vec2 q = p1 + foldDisp;
    vec2 qc = c1 + foldDisp * 0.72;

    // Stretched drifting crust plates and churning molten channels.
    vec2 flowUV = vec2(dot(qc, flowDir) * 0.60, dot(qc, flowRight) * 1.18);
    vec3 river1 = ashBandGrad(flowUV, 28.0, px);
    vec3 river2 = ashBandGrad(spin * q + vec2(-t * 1.05, t * 0.78), 16.0, px);
    vec3 upwell = ashBandGrad(q - flowDir * (t * 1.3), 38.0, px);

    // Viscous ropy pahoehoe folds aligned with the curved flow.
    float wpx = px * 1.4;
    float ropeFade = 1.0 - smoothstep(0.23, 0.85, wpx / 6.5);
    float ropePhase = dot(wMelt, flowDir) * 0.35 + warpA.x * 4.4 + warpB.x * 2.7;
    float ropeH = sin(ropePhase) * ropeFade;
    vec2 ropeGrad = (cos(ropePhase) * ropeFade) * (flowDir * 0.35 + warpA.yz * 4.4 + (warpB.yz * spin) * 2.7);

#if LAVA_DETAIL >= 2
    // Fine viscous swells, stretched plate fissures, glossy ripples and convective simmer.
    vec3 swell = ashBandGrad(q + vec2(t * 1.5, -t * 1.2), 10.5, wpx);
    vec3 shear = ashBandGrad(flowUV + vec2(-t * 0.38, t * 0.28), 9.0, wpx);
    vec3 ripple = ashBandGrad(spin * q + vec2(-t * 2.0, -t * 1.4), 4.6, wpx);
    vec3 microWave = ashBandGrad(q + vec2(t * 1.1, t * 1.7), 2.3, wpx);
    float simmer = ashBand(wMelt + vec2(warpB.x, -warpA.x) * 6.0 + vec2(0.0, t * 2.2), 6.5, wpx);
#else
    vec3 swell = vec3(0.0);
    vec3 shear = vec3(0.0);
    vec3 ripple = vec3(0.0);
    vec3 microWave = vec3(0.0);
    float simmer = 0.0;
#endif

    // Molten channels (s near 0) weave between stretched floating crust plates.
    float s = river1.x + 0.36 * river2.x + 0.14 * shear.x;
    float channel = abs(s);
    float width = 0.24 + 0.14 * psi.x + 0.11 * upwell.x + 0.14 * h + 0.35 * h * h * h;
    float depth = width - channel + 0.085 * swell.x;
    float edgeBlur = clamp(0.032 + 0.045 * px, 0.032, 0.28);
    float openMelt = smoothstep(-edgeBlur, edgeBlur * 1.45, depth);

    // Analytical height-field gradient in world (x, z) for wet liquid normals.
    vec2 gradRiver1 = flowDir * (river1.y * 0.60) + flowRight * (river1.z * 1.18);
    vec2 gradRiver2 = river2.yz * spin;
    vec2 gradShear = flowDir * (shear.y * 0.60) + flowRight * (shear.z * 1.18);
    vec2 gradS = gradRiver1 + 0.36 * gradRiver2 + 0.14 * gradShear;
    float sSign = s / sqrt(s * s + 0.02);
    vec2 gradDepth = upwell.yz * 0.11 + swell.yz * 0.085 - sSign * gradS;

    // Rounded pillowed meniscus bevel where floating crust plates meet the open melt.
    float rimBell = exp(-clamp(depth * depth, 0.0, 4.0) * 16.0);
    vec2 slope = upwell.yz * 7.5 + warpA.yz * 4.0;
    slope -= gradDepth * (11.0 * rimBell);
    slope += ropeGrad * mix(0.95, 0.26, openMelt);
    slope += swell.yz * mix(2.2, 4.0, openMelt);
    slope += (ripple.yz * spin) * mix(1.45, 0.95, openMelt);
    slope += microWave.yz * mix(0.42, 0.26, openMelt);

    vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));

    // Molten fluid colour: incandescent core in deep upwelling streams, syrupy orange-red in fold troughs.
    float coreTemp = clamp(
        depth * 2.35 + 0.20 + 0.16 * upwell.x + 0.15 * swell.x + 0.11 * simmer + 0.09 * ropeH,
        0.0,
        1.42
    );
    vec3 melt = magmaRamp(coreTemp);
    melt *= 0.90 + 0.16 * smoothstep(-0.6, 0.7, swell.x + 0.5 * ropeH);

    // Floating dark glossy obsidian crust with hot subsurface glow bleeding through thin skins.
    vec3 L1 = normalize(vec3(-0.55, 0.62, -0.35));
    vec3 L2 = normalize(vec3(0.60, 0.46, 0.55));
    float wrapDiff = 0.55 + 0.45 * clamp(dot(N, L1) * 0.6 + 0.4, 0.0, 1.0);
    float crustShade = 0.045 + 0.038 * clamp(0.5 + 0.5 * ropeH + 0.25 * ripple.x, 0.0, 1.0);
    vec3 crust = vec3(0.95, 0.62, 0.54) * crustShade * wrapDiff;

    // Hot subsurface glow through the thin stretching edges and warm thin patches of the crust.
    float edgeGlow = exp(clamp(depth, -2.5, 0.0) * 5.2);
    float thinPatch = smoothstep(-0.34, 0.08, depth + 0.24 * shear.x + 0.09 * ropeH);
    vec3 subsurf = vec3(0.92, 0.16, 0.018) * edgeGlow
                 + vec3(0.62, 0.075, 0.010) * thinPatch * (0.65 + 0.35 * smoothstep(-0.4, 0.6, swell.x));
    float tear = 1.0 - smoothstep(0.015, 0.11 + 0.04 * px, abs(river2.x + 0.28 * shear.x));
    subsurf += vec3(0.95, 0.28, 0.03) * tear * smoothstep(-0.45, -0.02, depth) * (1.0 - smoothstep(0.35, 1.5, px));
    crust += subsurf;

    vec3 baseCol = mix(crust, melt, openMelt);

    // Wet glossy specular sheen and grazing Fresnel reflection, band-limited by px so distant lava never shimmers.
    float rough = clamp(0.14 + 0.22 * px, 0.14, 0.85);
    vec3 H1 = L1 + viewDir;
    H1 = H1 / max(length(H1), 0.001);
    vec3 H2 = L2 + viewDir;
    H2 = H2 / max(length(H2), 0.001);
    float spec1 = pow(max(dot(N, H1), 0.0001), mix(92.0, 12.0, rough)) * mix(0.95, 0.30, rough);
    float sheen1 = pow(max(dot(N, H1), 0.0001), 18.0) * 0.18;
    float spec2 = pow(max(dot(N, H2), 0.0001), mix(44.0, 8.0, rough)) * mix(0.55, 0.20, rough);

    float ndotv = clamp(dot(N, viewDir), 0.0, 1.0);
    float f1 = 1.0 - ndotv;
    float fres = f1 * f1 * f1 * f1;

    vec3 specTint = mix(vec3(1.0, 0.72, 0.44), vec3(1.0, 0.94, 0.78), openMelt);
    vec3 fresTint = mix(vec3(0.95, 0.40, 0.14), vec3(1.0, 0.76, 0.36), openMelt);
    vec3 col = baseCol
             + specTint * (spec1 * mix(0.95, 0.72, openMelt) + sheen1 + spec2 * 0.65)
             + fresTint * fres * mix(0.48, 0.28, openMelt);

    float maxC = max(col.r, max(col.g, col.b));
    return clamp(col / max(1.0, maxC * 0.74 + 0.26), 0.0, 1.0);
#endif
}

vec3 lavaColour(vec2 w, float t, float heat, float px) {
    return lavaLit(w, t, heat, px, normalize(vec3(0.32, 0.76, 0.56)));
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
  vec3 toCam = cameraPosition - vWorld;
  vec3 viewDir = toCam / max(length(toCam), 0.001);
  vec3 col = lavaLit(vWorld.xz, uTime * uAnimated, heat, vDist * uPixelScale, viewDir);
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
  vec2 gapFromBase = sign(c) * max(abs(c) - ${ERUPTION_BASE_HALF_UNITS.toFixed(1)}, 0.0);
  float r = length(gapFromBase);
  vec2 dir = gapFromBase / max(r, 0.001);
  float ang = atan(c.y, c.x);
  // The server burns everything inside uFront, so lava is drawn all the way there. The body's tongues reach it and its bays
  // stop behind it, where a thin glowing sheet fills the rest.
  float lobe = ashNoise(vec2(cos(ang), sin(ang)) * 3.2 + vec2(3.1, 7.7));
  float tongue = smoothstep(-0.5, 0.7, lobe);
  // The same distance from the volcano's square foot as distanceFromVolcano in shared/src/eruption.ts.
  float inside = uFront - r;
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
  vec3 toCam = cameraPosition - vWorld;
  vec3 viewDir = toCam / max(length(toCam), 0.001);
  // The texture is sampled uFlowPhase units nearer the volcano, so its features travel outward.
  vec2 w = vWorld.xz - dir * uFlowPhase * uAnimated;
  float flowT = (uFlowPhase * 0.5 + uDrain * 3.5) * uAnimated;
  vec3 lavaBase = lavaLit(w - pull * uAnimated, flowT, uHeat, px, viewDir);
  lavaBase *= mix(1.12, 1.0, smoothstep(40.0, 260.0, r));
  vec3 col = lavaBase;
  // Running off, the edge cools to a dull red instead of the bright front.
  float fresh = 1.0 - min(1.0, uDrain * 5.0);
  // Rounded liquid meniscus at the advancing body front: bulging hot lip, glossy crest highlight and chilled rolling fold.
  float rim = 1.0 - smoothstep(3.5, 11.0, depth);
  float skin = smoothstep(9.0, 16.0, depth) * (1.0 - smoothstep(32.0, 62.0, depth));
  col = mix(col, vec3(0.08, 0.025, 0.018) + vec3(0.32, 0.04, 0.005) * fresh, skin * 0.62);
  col = mix(col, mix(vec3(0.42, 0.06, 0.018), vec3(1.0, 0.58, 0.16), fresh), rim * 0.88);
  col = mix(col, vec3(1.0, 0.94, 0.68), fresh * (1.0 - smoothstep(0.0, 2.8, depth)));
  float body = step(0.0, depth);
#if LAVA_DETAIL >= 1
  float uMen = clamp(depth / 14.0, 0.0, 1.0);
  float menTilt = (1.0 - uMen) * (1.0 - uMen) * 1.45;
  vec3 nMen = normalize(vec3(dir.x * menTilt, 1.0, dir.y * menTilt));
  vec3 lMen = normalize(vec3(-0.55, 0.62, -0.35));
  vec3 hMen = lMen + viewDir;
  hMen = hMen / max(length(hMen), 0.001);
  float menRough = clamp(0.15 + 0.22 * px, 0.15, 0.82);
  float menBand = smoothstep(0.03, 0.28, uMen) * (1.0 - smoothstep(0.45, 1.0, uMen));
  float menSpec = pow(max(dot(nMen, hMen), 0.0001), mix(64.0, 10.0, menRough)) * mix(0.95, 0.35, menRough) * menBand;
  float mf = 1.0 - clamp(dot(nMen, viewDir), 0.0, 1.0);
  float menFres = mf * mf * mf * (1.0 - smoothstep(0.55, 1.0, uMen)) * body;
  col += vec3(1.0, 0.88, 0.64) * menSpec + vec3(1.0, 0.52, 0.18) * menFres * mix(0.22, 0.45, fresh);
#endif
  // Between the body's front and the rule's: the thin glowing liquid sheet, with a rounded meniscus bead along its leading edge.
  float thinGlow = max(exp(clamp(depth, -80.0, 0.0) / 14.0), 1.0 - smoothstep(0.8, 6.5, inside));
  vec3 thinBase = mix(vec3(0.72, 0.14, 0.015), vec3(1.0, 0.52, 0.09), thinGlow);
  vec3 thin = mix(thinBase, lavaBase, 0.30);
#if LAVA_DETAIL >= 1
  float uThin = clamp(inside / 6.5, 0.0, 1.0);
  float thinTilt = (1.0 - uThin) * (1.0 - uThin) * 1.3;
  vec3 nThin = normalize(vec3(dir.x * thinTilt, 1.0, dir.y * thinTilt));
  float thinBand = smoothstep(0.05, 0.35, uThin) * (1.0 - smoothstep(0.55, 1.0, uThin));
  float thinSpec = pow(max(dot(nThin, hMen), 0.0001), mix(48.0, 10.0, menRough)) * mix(0.75, 0.25, menRough) * thinBand;
  thin += vec3(1.0, 0.90, 0.66) * thinSpec * mix(0.4, 1.0, fresh);
#endif
  col = mix(mix(col, thin, fresh), col, body);
  // Just ahead of the rule's edge: a soft glow on the floor.
  float halo = exp(-max(ahead, 0.0) / 6.0) * smoothstep(0.0, 6.0, uFront);
  float outside = smoothstep(-0.6, 0.6, ahead);
  vec3 halo3 = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.85, 0.5), clamp(halo, 0.0, 1.0));
  col = mix(col, halo3, outside);
  col = clamp(col, 0.0, 1.0);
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
