import * as THREE from 'three';
import type { MapDef } from '@calindra-strike/shared';
import type { QualityProfile } from './quality.ts';
import { softSpriteTexture } from './soft-sprite.ts';

/**
 * The lava of an eruption: one plane over the map's bounds, moved up and down by the level the server state gives. One draw
 * call on every tier. The surface is crust plates (cellular cells) with bright cracks between them, hotter near the crater;
 * the plates drift slowly on `lavaAnimated` (high and low), and performance draws the same plane still.
 */
export interface EruptionLava {
  readonly mesh: THREE.Mesh;
  /** Height of the surface over the floor in units (see `lavaLevelUnits`). */
  setLevel(units: number): void;
  /** The shared scene clock in seconds, which drives the drift and the pulse of the cracks. */
  setTime(seconds: number): void;
  dispose(): void;
}

/** How see-through the lava is, so a player standing in it still reads at range (tuning value, 0..1). */
const LAVA_ALPHA = 0.85;

const VERTEX_SHADER = `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT_SHADER = `
uniform float uTime;
uniform float uAnimated;
uniform float uAlpha;
uniform vec2 uCrater;
varying vec3 vWorld;

vec2 hash2(vec2 p) {
  return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}

/** Cellular plates: x is the distance to the nearest plate centre, y the gap to the second nearest (small on a crack), z the plate's id. */
vec3 plates(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  float id = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 centre = hash2(cell + g);
      vec2 r = g + centre - f;
      float d = dot(r, r);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = centre.x;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), id);
}

void main() {
  float t = uTime * uAnimated;
  vec2 w = vWorld.xz;
  // Two plate sizes, neither periodic over the map, so the pattern does not repeat from above.
  vec3 big = plates(w * 0.006 + vec2(t * 0.010, -t * 0.007));
  vec3 small = plates(w * 0.045 + vec2(-t * 0.02, t * 0.015) + 17.0);
  float crackBig = 1.0 - smoothstep(0.0, 0.045, big.y);
  float crackSmall = 1.0 - smoothstep(0.0, 0.06, small.y);
  float crack = max(crackBig, crackSmall * 0.15);
  float pulse = 0.8 + 0.2 * sin(t * 0.5 + big.z * 6.2831);
  // Dark crust plates, a little different from plate to plate.
  vec3 crust = mix(vec3(0.16, 0.04, 0.02), vec3(0.34, 0.10, 0.04), big.z) * (0.8 + 0.4 * small.z);
  vec3 molten = mix(vec3(1.0, 0.30, 0.04), vec3(1.0, 0.85, 0.35), crack * pulse);
  // Hotter toward the crater: brighter cracks and a glow over the near lava.
  float heat = exp(-length(w - uCrater) / 420.0);
  vec3 col = mix(crust, molten, crack);
  col += vec3(0.55, 0.22, 0.05) * heat * crack * 0.6;
  col += vec3(0.25, 0.08, 0.02) * heat * (1.0 - crack) * 0.5;
  gl_FragColor = vec4(col, uAlpha);
}
`;

/** The crater's glow while the volcano builds and floods: one soft additive sprite over the vent. */
export interface CraterGlow {
  readonly sprite: THREE.Sprite;
  /** 0 out, 1 at full glow (the warning's end and the flood). */
  setShare(share: number): void;
  dispose(): void;
}

/** Side of the glow sprite and how high over the vent it sits, in units; its strength at full share (tuning values). */
const CRATER_GLOW_UNITS = 320;
const CRATER_GLOW_LIFT_UNITS = 30;
const CRATER_GLOW_OPACITY = 0.7;
const CRATER_GLOW_COLOUR = '#ff6a1a';

/** Built only where the tier has the eruption's extra effects (`eruptionFx`), so the performance tier never gets the sprite. */
export function createCraterGlow(vent: THREE.Vector3): CraterGlow {
  const texture = softSpriteTexture();
  const material = new THREE.SpriteMaterial({
    map: texture,
    color: CRATER_GLOW_COLOUR,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(vent.x, vent.y + CRATER_GLOW_LIFT_UNITS, vent.z);
  sprite.scale.set(CRATER_GLOW_UNITS, CRATER_GLOW_UNITS, 1);
  return {
    sprite,
    setShare(share) {
      material.opacity = CRATER_GLOW_OPACITY * share;
    },
    dispose() {
      material.dispose();
      texture.dispose();
    },
  };
}

/** The crater's ground point the lava heats from; the middle of the map when a map has no vent. */
export function createEruptionLava(
  map: Pick<MapDef, 'bounds'>,
  quality: Pick<QualityProfile, 'lavaAnimated'>,
  crater?: { readonly x: number; readonly z: number },
): EruptionLava {
  const { minX, maxX, minZ, maxZ } = map.bounds;
  const centreX = (minX + maxX) / 2;
  const centreZ = (minZ + maxZ) / 2;
  const geometry = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAnimated: { value: quality.lavaAnimated ? 1 : 0 },
      uAlpha: { value: LAVA_ALPHA },
      uCrater: { value: new THREE.Vector2(crater?.x ?? centreX, crater?.z ?? centreZ) },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(centreX, 0, centreZ);
  mesh.frustumCulled = false;
  return {
    mesh,
    setLevel(units) {
      mesh.position.y = units;
    },
    setTime(seconds) {
      material.uniforms.uTime.value = seconds;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
