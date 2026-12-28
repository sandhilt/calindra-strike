import * as THREE from 'three';
import { LAVA_GLSL, VOLCANO_UNIFORMS, lavaMaterial, type LavaDetail } from './volcano-lava.ts';

/**
 * The volcano's basalt: the cone's rock, looked at as rock with thin seams that glow. It is look only; the boxes that
 * collide stay as they are. `basaltMaterial` is a standard material whose colour the rock shader writes, so the scene's
 * light, fog and the wet and soot hook still apply. Performance keeps the plain charcoal (`detail` 0), which costs nothing.
 */
const ROCK_GLSL = `vec3 rockColour(vec3 p, vec3 n, float px) {
    float r = max(abs(p.x),abs(p.z));
    float top = smoothstep(91.0,192.0,p.y);
    vec2 uv = p.xz+vec2(0.67,-0.81)*p.y;
    float soot = ashNoise(uv/34.0);
    float block = ashBand(uv,8.0,px);
    float chips = ashBand(uv,2.1,px);
    float sand = ashBand(uv,0.63,px);
    float y = p.y+2.8*block+0.85*chips+4.0*soot;
    float strata = ashBand(vec2(uv.x+uv.y,n.y>0.5 ? uv.y*1.7+y : y*5.0),17.0,px*4.0);
    float lip = n.y>0.5 ? 40.0+(192.0-p.y)*(2.0/3.0)-r : 24.0-mod(p.y,24.0);
    if (r>255.0 || (p.y<96.5 && n.y>0.5)) lip = n.y>0.5 ? 260.0-r : 96.0-p.y;
    float edge = 1.0-smoothstep(0.0,2.0+px,lip+chips+block);
    float value = 0.158+0.061*soot+0.068*block+0.094*strata+0.075*chips+0.065*sand+0.18*edge;
    vec3 stone = vec3(1.04,0.96,0.94)*max(0.04,value);
    // Angular coordinates keep rivulets connected across treads and risers.
    vec2 dir = p.xz/max(length(p.xz),1.0);
    float run = r+192.0-p.y;
    float vein = abs(ashNoise(3.6*dir+13.0)+0.144*ashNoise(vec2(run/10.0,dir.x*7.0))+0.052*chips);
    float d = vein*(0.30*r+6.0);
    float size = 0.25+1.32*top+0.35*block;
    float flow = (0.32+0.68*top)*(1.0-smoothstep(87.0,145.0,r+12.0*soot));
    stone += vec3(0.50,0.066,0.01)*flow*exp2(-d*0.39);
    return mix(stone,magmaRamp(0.58*size-0.37*d),flow*(1.0-smoothstep(size-px,size+px+0.3,d)));
}
`;

const VERTEX_HEAD = `
varying vec3 vVolWorld;
varying vec3 vVolNormal;
varying float vVolDist;
`;

/** The lava helpers read `LAVA_DETAIL` in `#if`, so the rock defines it too: an undefined macro fails the whole program. */
const fragmentHead = (detail: LavaDetail) => `
#define LAVA_DETAIL ${detail}
uniform float uPixelScale;
uniform float uSeam;
varying vec3 vVolWorld;
varying vec3 vVolNormal;
varying float vVolDist;
${LAVA_GLSL}
${ROCK_GLSL}
`;

export function basaltMaterial(detail: LavaDetail): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#2a2624', roughness: 0.9, metalness: 0 });
  if (detail === 0) return material;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uPixelScale: VOLCANO_UNIFORMS.uPixelScale, uSeam: VOLCANO_UNIFORMS.uSeam });
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <project_vertex>', () => `#include <project_vertex>
  vec4 volWorld = modelMatrix * vec4(transformed, 1.0);
  vVolWorld = volWorld.xyz;
  vVolNormal = normalize(mat3(modelMatrix) * objectNormal);
  vVolDist = length(cameraPosition - volWorld.xyz);`);
    shader.fragmentShader = fragmentHead(detail) + shader.fragmentShader
      .replace('#include <color_fragment>', () => `diffuseColor.rgb = rockColour(vVolWorld, normalize(vVolNormal), vVolDist * uPixelScale);
#include <color_fragment>`)
      // The bright parts of the rock are its seams: they glow more in the warning and the flood.
      .replace('#include <emissivemap_fragment>', () => `#include <emissivemap_fragment>
  totalEmissiveRadiance += max(diffuseColor.rgb - vec3(0.22), 0.0) * uSeam * 1.1;`);
  };
  material.customProgramCacheKey = () => 'basalt-' + detail;
  return material;
}

/** A map mesh whose material holds the tier's volcano detail. */
export interface VolcanoSurface {
  readonly look: 'lava' | 'basalt';
  readonly mesh: THREE.Mesh;
}

/**
 * Takes a new detail level on a built map: each volcano surface gets a new material and the old one is disposed. A hook
 * that patched the old materials (`WetGround`) has to be disposed before and built again after.
 */
export function remakeVolcanoSurfaces(surfaces: readonly VolcanoSurface[], materials: Map<string, THREE.Material>, detail: LavaDetail): void {
  for (const { look, mesh } of surfaces) {
    materials.get(look)?.dispose();
    const material = look === 'lava' ? lavaMaterial(detail, 0.5) : basaltMaterial(detail);
    materials.set(look, material);
    mesh.material = material;
  }
}
