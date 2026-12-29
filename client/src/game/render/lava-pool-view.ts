import * as THREE from 'three';
import { ERUPTION_BASE_HALF_UNITS, type MapDef } from '@calindra-strike/shared';
import type { EruptionView } from '../eruption.ts';
import { lavaPour } from '../eruption-timeline.ts';
import { PLATFORM_TOP, POUR_HALF_WIDTH_UNITS, POUR_PATH, poolDepth } from './lava-pool.ts';
import { LAVA_GLSL, VOLCANO_UNIFORMS, type LavaDetail } from './volcano-lava.ts';

const VERTEX = `
varying vec3 point;
varying vec3 local;
#include <fog_pars_vertex>
attribute vec3 surface;
void main() {
  point = position;
  local = surface;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENT = `
varying vec3 point;
varying vec3 local;
const float FALL = 108.;
uniform float uDepth, uHead, uTail, uTime, uPixelScale, uFlood;
#include <fog_pars_fragment>
${LAVA_GLSL}

vec3 well(vec2 p, float t, float px) {
  vec2 edge = abs(p);
  float d = max(edge.x, edge.y);
  float rock = clamp(.62*ashNoise(point.xz / 6.) + .5*ashNoise(point.xz / 2.1), -1., 1.);
  float radius = 23. + 2. * rock;
  // Open two notches facing the outside edges when full.
  float outlet = max(min(p.x - 18., p.y + 22.), min(p.y - 18., p.x + 22.));
  float brim = (1. - smoothstep(0., 2., uDepth)) * smoothstep(-1., 1., outlet);
  vec3 stone = vec3(.075,.052,.048) * (1. + .65 * rock);
  vec3 rim = stone + vec3(.47,.085,.012) * exp(-.84 * max(0.,d-radius));
  if (d > radius && brim == 0.) return rim;

  // Intersect the eye ray with the first inner wall or the molten surface.
  vec3 ray = point - cameraPosition;
  vec2 slope = ray.xz * sign(point.xz) / max(.001, -ray.y);
  vec2 hit = (vec2(radius) - sign(slope)*p) / max(abs(slope), vec2(.0001));
  float wall = max(0., min(hit.x, hit.y));
  if (wall < uDepth && brim == 0.) {
    float light = exp(-.19 * (uDepth-wall));
    return stone + vec3(1.,.23,.025) * (.12 + light) * (.8 + .2*rock);
  }
  vec2 w = point.xz + slope * sign(point.xz) * uDepth;
  vec3 melt = lavaColour(w, t, .6 + .4*uFlood, px);
  melt += vec3(.58,.13,.01) * exp(-.4 * max(0.,wall-uDepth));
  return d > radius ? mix(rim, melt, brim) : melt;
}

vec3 stream(float t, float px) {
  float x = local.x;
  float down = local.y * FALL;
  // The two strips of a corner meet on its diagonal, so the lava wraps around it and they never share a face.
  float out_ = local.z < -.5 ? abs(point.z) : abs(point.x);
  float across = local.z < -.5 ? abs(point.x) : abs(point.z);
  if (uHead <= 0. || across > out_ + .02) discard;
  // Three drips with round tips. Each lags the longest by its own length and catches up as they land, on the timeline.
  float nearest = 1e3, lag = 0.;
  if (abs(x + 15.) / 9. < nearest) { nearest = abs(x + 15.) / 9.; lag = 24.; }
  if (abs(x - 5.) / 11. < nearest) { nearest = abs(x - 5.) / 11.; lag = 0.; }
  if (abs(x - 27.) / 11. < nearest) { nearest = abs(x - 27.) / 11.; lag = 13.; }
  float gap = (lag + 13. * (1. - sqrt(max(0., 1. - nearest*nearest)))) * (1. - uHead*uHead*uHead);
  float ahead = uHead * FALL - gap - down;
  // The side away from the corner wavers as it falls.
  float side = x + 25. + 3. * ashNoise(vec2(down / 13., point.x * .02));
  if (ahead < 0. || side < 0. || (uTail > 0. && down < uTail * FALL * (1. + .3*lag/24.))) discard;
  float fall = down - t * 25.;
  vec3 melt = lavaColour(local.z < -.5 ? vec2(x, fall) : vec2(fall, x), 0., .78, px);
  // Thicker in the middle: the edges cool, and the tips swell into a bright bead while they fall.
  melt *= mix(.5, 1., smoothstep(0., 6., side));
  float bead = (1. - smoothstep(0., 9., ahead)) * (1. - smoothstep(.9, 1., uHead));
  return mix(melt + vec3(.16,.03,0.), vec3(1.,.78,.3), bead * .85);
}

void main() {
  float px = length(point-cameraPosition)*uPixelScale;
#if LAVA_DETAIL > 0
  float t = uTime;
#else
  float t = 0.;
#endif
  vec3 col = local.z > .5 ? well(local.xy,t,px) : stream(t,px);
  gl_FragColor = vec4(col,1.);
  #include <fog_fragment>
}`;

/** Batch the four openings and their eight folded strips into one draw. */
export function createLavaPools(map: MapDef, detail: LavaDetail) {
  const positions: number[] = [];
  const surface: number[] = [];
  const indices: number[] = [];
  function quad() {
    const i = positions.length / 3 - 4;
    indices.push(i, i+1, i+2, i+2, i+1, i+3);
  }
  for (const b of map.boxes) {
    if (b.mat !== 'lava' || b.min.y !== PLATFORM_TOP) continue;
    const sx = Math.sign(b.min.x), sz = Math.sign(b.min.z);
    const cx = Math.abs(b.min.x+b.max.x)/2, cz = Math.abs(b.min.z+b.max.z)/2;
    const half = (b.max.x-b.min.x)/2;
    for (const z of [-half,half]) for (const x of [-half,half]) {
      positions.push(sx*(cx+x), PLATFORM_TOP+.45, sz*(cz+z));
      surface.push(x, z, 1);
    }
    quad();
    for (const acrossX of [true,false]) {
      const start = (acrossX ? cx : cz) + half;
      const path = [[start - ERUPTION_BASE_HALF_UNITS, PLATFORM_TOP + .45], ...POUR_PATH];
      let length = 0;
      const distances = path.map(([offset, y], i) => {
        if (i) length += Math.hypot(offset - path[i-1][0], y - path[i-1][1]);
        return length;
      });
      path.forEach(([offset, y], i) => {
        const out = ERUPTION_BASE_HALF_UNITS + offset;
        for (const side of [-POUR_HALF_WIDTH_UNITS, POUR_HALF_WIDTH_UNITS]) {
          positions.push(sx * (acrossX ? out : cx + side), y, sz * (acrossX ? cz + side : out));
          surface.push(side, distances[i] / length, acrossX ? 0 : -1);
        }
        if (i) quad();
      });
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('surface', new THREE.Float32BufferAttribute(surface, 3));
  geometry.setIndex(indices);
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...VOLCANO_UNIFORMS,
    uDepth: { value: poolDepth(null, 0, 0) }, uHead: { value: 0 }, uTail: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, fog: true,
    side: THREE.DoubleSide, defines: { LAVA_DETAIL: detail },
  });
  const mesh = new THREE.Mesh(geometry, material);
  return {
    mesh,
    update(view: EruptionView | null, now: number, end: number) {
      const pour = lavaPour(view, now, end);
      uniforms.uHead.value = pour?.head ?? 0;
      uniforms.uTail.value = pour?.tail ?? 0;
      uniforms.uDepth.value = poolDepth(view, now, end);
    },
  };
}
