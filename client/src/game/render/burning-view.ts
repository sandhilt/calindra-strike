import * as THREE from 'three';
import { BURN_FADE_SECONDS } from '../burning.ts';
import { AVATAR_HEAD_Y, AVATAR_HIP_Y } from './avatar-proportions.ts';
import {
  burnFlicker, type BurnLean, BURN_CORPSE_STATURE, BURN_EMBER, BURN_ORANGE_OPACITY, BURN_SMOKE, BURN_CHEST_UNITS, burnLyingFlameUnits,
} from './burning-look.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import type { BurnProfile } from './quality.ts';

export const BURN_SLOTS = 12;

// Tuning values in model units and seconds. The pack reaches 13.5 units behind the spine.
const FRONT_UNITS = 17;
const KNEE_RADIUS_UNITS = 15;
const BEND_UNITS = 60; // displacement per radian of lean
const RISE_UNITS_PER_SECOND = 78;
const FACE_CLEARANCE_UNITS = 10;
const EMBER_LIFE_SECONDS = 0.76;
const SMOKE_LIFE_SECONDS = 0.68;
const EMBERS_PER_BODY = 16;
const SMOKE_PER_BODY = 8;
const POINT_SCALE = 420;

// Each row seeds a separate tapered flame. Heights include the fringe of detached tips.
// The first band alone wraps the whole body. Extra bands fill alternating gaps on richer tiers.
type Tongue = readonly [station: number, lateral: number, depth: number, width: number, height: number, flatStation: number];
const BANDS: readonly (readonly Tongue[])[] = [
  [
    [ 2, -0.56, -0.8, 17, 55,  5],
    [ 3,  0.60, -0.8, 18, 60, 32],
    [11, -1.00,  0.0, 13, 69, 20],
    [ 5,  1.00,  0.0, 14, 57, 44],
    [ 0, -0.46,  1.0, 12, 40, 12],
    [ 1,  0.50,  1.0, 13, 32, 29],
    [19,  0.32,  1.0, 10, 41, 40],
    [26, -0.54,  1.0,  9, 30, 50],
  ],
  [
    [ 0,  0.00, -1.0, 17, 44, 17],
    [21,  0.95, -0.2, 12, 62, 26],
    [ 0, -0.94,  0.4, 10, 33,  7],
    [ 7,  0.01,  1.0,  8, 24, 36],
  ],
  [
    [24, -0.80, -0.4, 12, 45, 41],
    [ 0,  0.88,  0.5, 11, 37, 10],
    [16, -0.85,  0.7,  8, 34, 27],
    [31, -0.07,  1.0,  7, 23, 46],
  ],
];

// The standing range of tongue heights, so a lying body's tongues keep their order within the lying band.
const TONGUE_HEIGHTS = BANDS.flat().map((tongue) => tongue[4]);
const SHORTEST_TONGUE = Math.min(...TONGUE_HEIGHTS);
const TALLEST_TONGUE = Math.max(...TONGUE_HEIGHTS);

const FLAME_VERTEX = `
#include <fog_pars_vertex>
attribute vec4 aBase;   // world anchor and phase
attribute vec4 aShape;  // lateral offset, depth, width, height
attribute vec4 aFlow;   // horizontal bend, alpha, time
attribute vec3 aHead;
varying vec2 vUv;
varying vec2 vFace;
varying vec4 vFire;

void main() {
  vec2 eye = cameraPosition.xz - aBase.xz;
  vec2 front = eye / max(0.001, length(eye));
  if (dot(front, front) < 0.5) front = vec2(0.0, 1.0);
  vec2 right = vec2(front.y, -front.x);
  float t = position.y;
  vec3 p = aBase.xyz;
  p.xz += front * aShape.y + right * (aShape.x + position.x * aShape.z);
  // A head-on sprint must not pull the near layer back through the chest.
  vec2 drift = aFlow.xy;
  if (aShape.y > 0.0) drift -= front * min(0.0, dot(front, drift));
  p.xz += drift * t * t;
  p.y += t * aShape.w;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  vec3 head = (viewMatrix * vec4(aHead, 1.0)).xyz;
  // Compare the fragment and helmet on the same sight line even when looking down a slope.
  vFace = mvPosition.xy - head.xy * (mvPosition.z / min(-0.01, head.z));
  vUv = position.xy;
  vFire = vec4(aBase.w, aShape.w, aFlow.zw);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

/** The flame of a burning player. `base-flames.ts` draws fires of rooms and wrecks with it. */
export const FLAME_FRAGMENT = `
#include <fog_pars_fragment>
uniform float uRise;
uniform float uClearance;
varying vec2 vUv;
varying vec2 vFace;
varying vec4 vFire;

float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  float seed = vFire.x;
  float t = vUv.y;
  float time = vFire.w;
  float rise = (t * vFire.y - time * uRise) * 0.083;
  float wave = noise(vec2(seed, rise * 0.72));
  float curl = (wave - 0.5) * (0.34 + 0.70 * t);
  curl += 0.16 * t * sin(seed + rise * 3.1);
  float x = vUv.x - curl;
  float rough = noise(vec2(x * 3.0 + seed, rise * 1.35));
  #ifdef FINE_FIRE
    rough += 0.38 * (noise(vec2(x * 7.0 - seed, rise * 3.2)) - 0.5);
  #endif
  // Advect narrow necks up through the taper. A pinched neck leaves a burning island above it.
  float taper = 0.54 - 0.48 * t - 0.16 * t * t;
  float neck = smoothstep(0.35, 0.90, t) * (wave - 0.52) * 0.62;
  float field = taper + neck + (rough - 0.5) * (0.20 + 0.23 * t) - abs(x);
  float aa = clamp(fwidth(field), 0.025, 0.16);
  float alpha = smoothstep(-aa, aa, field);
  float root = t - 0.18 * x * x + 0.055 * (rough - 0.5);
  alpha *= smoothstep(0.0, 0.09, root) * (1.0 - smoothstep(0.88, 1.0, t));
  alpha *= 1.0 - smoothstep(0.86, 1.0, abs(vUv.x));
  alpha *= smoothstep(uClearance, uClearance + 4.0, length(vFace));
  alpha *= vFire.z * (1.0 - 0.16 * t);
  if (alpha < 0.004) discard;

  // Linear colours. Keep a burnt outline against the orange lava, even at the brightest point.
  vec3 rim = vec3(0.145, 0.009, 0.002);
  vec3 orange = vec3(1.0, 0.112, 0.004);
  vec3 gold = vec3(1.0, 0.65, 0.018);
  vec3 heart = vec3(1.0, 0.985, 0.57);
  float heat = field + 0.06 * (rough - 0.5);
  vec3 col = mix(rim, orange, smoothstep(0.018, 0.115, field));
  col = mix(col, gold, smoothstep(0.10, 0.26, heat));
  col = mix(col, heart, smoothstep(0.24, 0.42, heat));
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

class Body {
  readonly feet = new THREE.Vector3();
  readonly hip = new THREE.Vector3();
  readonly neck = new THREE.Vector3();
  readonly head = new THREE.Vector3();
  readonly bend = new THREE.Vector3();
  readonly source = new THREE.Vector3();
  level = 0;
  flat = 0;
  stature = 1;
  phase = 0;
  time = 0;
  emberDue = 0;
  smokeDue = 0;

  // The live rig pitches its upper body at the hips. A corpse instead pitches its entire root about the hips.
  pose(root: THREE.Object3D, level: number, stature: number, lean: BurnLean, phase: number, elapsed: number, pose: 'live' | 'corpse'): void {
    const fallen = pose === 'corpse';
    root.updateWorldMatrix(true, false);
    const world = root.matrixWorld;
    const upper = root.getObjectByName('avatar-upper');
    const head = upper?.getObjectByName('avatar-head');
    const prone = !fallen && stature <= BURN_CORPSE_STATURE;
    this.feet.set(0, prone ? 12 : 0, prone ? AVATAR_HIP_Y : 0).applyMatrix4(world);
    if (upper) {
      this.hip.copy(upper.position).applyMatrix4(world);
      this.neck.set(0, AVATAR_HEAD_Y - AVATAR_HIP_Y, 0);
      this.head.set(0, 8, 0);
      if (head) this.head.applyQuaternion(head.quaternion);
      this.head.add(this.neck).applyQuaternion(upper.quaternion).add(upper.position).applyMatrix4(world);
      this.neck.applyQuaternion(upper.quaternion).add(upper.position).applyMatrix4(world);
    } else {
      const scale = fallen ? 1 : stature;
      this.hip.set(0, prone ? 12 : AVATAR_HIP_Y * scale, 0).applyMatrix4(world);
      this.neck.set(0, prone ? 12 : AVATAR_HEAD_Y * scale, prone ? AVATAR_HIP_Y - AVATAR_HEAD_Y : 0).applyMatrix4(world);
      this.head.copy(this.neck);
      this.head.y += 8;
    }
    this.flat = fallen ? THREE.MathUtils.clamp(1 - (this.hip.y - this.feet.y) / AVATAR_HIP_Y, 0, 1) : Number(prone);
    this.stature = fallen ? 1 : stature;
    this.level = level;
    this.phase = phase;
    this.time = elapsed;
    // burnLean is in avatar space. Rotate the displacement back to world space once per body.
    this.bend.set(-lean.z, 0, lean.x).applyQuaternion(root.quaternion).multiplyScalar(BEND_UNITS);
    this.anchor(this.source, THREE.MathUtils.lerp(BURN_CHEST_UNITS * level, AVATAR_HIP_Y, this.flat));
  }

  anchor(out: THREE.Vector3, station: number): void {
    if (station <= AVATAR_HIP_Y) out.lerpVectors(this.feet, this.hip, station / AVATAR_HIP_Y);
    else out.lerpVectors(this.hip, this.neck, (station - AVATAR_HIP_Y) / (AVATAR_HEAD_Y - AVATAR_HIP_Y));
  }
}

function attribute(count: number, size: number): THREE.InstancedBufferAttribute {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
  a.setUsage(THREE.DynamicDrawUsage);
  return a;
}

/** One draw for all bodies. Fill rear instances first so normal blending composites the near flames last. */
class Flames {
  readonly geometry = new THREE.InstancedBufferGeometry();
  readonly material: THREE.ShaderMaterial;
  readonly mesh: THREE.Mesh;
  private readonly rows: Tongue[];
  private readonly base: THREE.InstancedBufferAttribute;
  private readonly shape: THREE.InstancedBufferAttribute;
  private readonly flow: THREE.InstancedBufferAttribute;
  private readonly head: THREE.InstancedBufferAttribute;
  private readonly point = new THREE.Vector3();

  constructor(sheets: number) {
    this.rows = BANDS.slice(0, sheets).flat().sort((a, b) => a[2] - b[2]);
    const capacity = BURN_SLOTS * this.rows.length;
    this.base = attribute(capacity, 4);
    this.shape = attribute(capacity, 4);
    this.flow = attribute(capacity, 4);
    this.head = attribute(capacity, 3);
    const g = this.geometry;
    // Three strips let the hot base stay planted while the tip streams back.
    const vertices: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= 3; i++) {
      vertices.push(-1, i / 3, 0, 1, i / 3, 0);
      const j = 2 * i;
      if (i < 3) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
    }
    g.setIndex(indices);
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setAttribute('aBase', this.base);
    g.setAttribute('aShape', this.shape);
    g.setAttribute('aFlow', this.flow);
    g.setAttribute('aHead', this.head);
    g.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uRise: { value: RISE_UNITS_PER_SECOND }, uClearance: { value: FACE_CLEARANCE_UNITS },
      },
      defines: sheets > 1 ? { FINE_FIRE: 1 } : {},
      vertexShader: FLAME_VERTEX,
      fragmentShader: FLAME_FRAGMENT,
      fog: true,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    });
    this.material.forceSinglePass = true;
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(slots: Body[], count: number): void {
    this.mesh.visible = count > 0;
    this.geometry.instanceCount = count * this.rows.length;
    if (!count) return;
    let index = 0;
    for (let i = 0; i < this.rows.length; i++) {
      const row = this.rows[i];
      for (let j = 0; j < count; j++) {
        const b = slots[j];
        const seed = b.phase + i * 13.71;
        const flicker = burnFlicker(b.time, seed);
        const flat = b.flat;
        const station = THREE.MathUtils.lerp(row[0] * b.level, row[5], flat);
        b.anchor(this.point, station);
        this.point.y -= 4 * flat;
        const lying = burnLyingFlameUnits(row[4], SHORTEST_TONGUE, TALLEST_TONGUE);
        const height = THREE.MathUtils.lerp(row[4] * b.stature, lying, flat);
        const reach = height * b.level * flicker;
        const bend = reach / BURN_CHEST_UNITS;
        const opacity = Math.min(1, BURN_ORANGE_OPACITY * b.level * flicker);
        this.base.setXYZW(index, this.point.x, this.point.y, this.point.z, seed);
        this.shape.setXYZW(index, row[1] * KNEE_RADIUS_UNITS * (1 - 0.30 * flat),
          row[2] * THREE.MathUtils.lerp(FRONT_UNITS, 11, flat), row[3], reach);
        this.flow.setXYZW(index, b.bend.x * bend, b.bend.z * bend, opacity, b.time);
        this.head.setXYZ(index, b.head.x, b.head.y, b.head.z);
        index++;
      }
    }
    this.base.needsUpdate = this.shape.needsUpdate = this.flow.needsUpdate = this.head.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

/** World-space ring. Old sparks and smoke stay behind when the player runs. */
class Particles {
  readonly geometry = new THREE.BufferGeometry();
  readonly material: THREE.ShaderMaterial;
  readonly points: THREE.Points;
  private readonly position: THREE.BufferAttribute;
  private readonly appearance: THREE.BufferAttribute;
  private readonly velocity: Float32Array;
  private readonly life: Float32Array;
  private readonly lifeTotal: Float32Array;
  private head = 0;

  constructor(capacity: number, colour: string, opacity: number) {
    this.position = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
    this.appearance = new THREE.BufferAttribute(new Float32Array(capacity * 2), 2);
    this.velocity = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.lifeTotal = new Float32Array(capacity);
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('aLook', this.appearance);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uMap: { value: softSpriteTexture() }, uScale: { value: POINT_SCALE },
        uColour: { value: new THREE.Color(colour) }, uOpacity: { value: opacity },
      },
      vertexShader: `
        #include <fog_pars_vertex>
        attribute vec2 aLook;
        uniform float uScale;
        varying float vLife;
        void main() {
          vLife = aLook.y;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aLook.x * uScale / max(0.1, -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: `
        #include <fog_pars_fragment>
        uniform sampler2D uMap;
        uniform vec3 uColour;
        uniform float uOpacity;
        varying float vLife;
        void main() {
          float a = texture2D(uMap, gl_PointCoord).a * vLife * uOpacity;
          if (a < 0.003) discard;
          gl_FragColor = vec4(uColour, a);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
      fog: true,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, seconds: number, size: number): void {
    const i = this.head;
    this.head = (i + 1) % this.life.length;
    this.position.setXYZ(i, x, y, z);
    this.velocity[i * 3] = vx;
    this.velocity[i * 3 + 1] = vy;
    this.velocity[i * 3 + 2] = vz;
    this.life[i] = this.lifeTotal[i] = seconds;
    this.appearance.setXY(i, size, 1);
  }

  update(dt: number): void {
    let active = false;
    for (let i = 0; i < this.life.length; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] = Math.max(0, this.life[i] - dt);
      this.appearance.setY(i, this.life[i] / this.lifeTotal[i]);
      if (!this.life[i]) continue;
      active = true;
      const j = i * 3;
      this.position.setXYZ(i, this.position.getX(i) + this.velocity[j] * dt,
        this.position.getY(i) + this.velocity[j + 1] * dt, this.position.getZ(i) + this.velocity[j + 2] * dt);
    }
    this.points.visible = active;
    if (active) this.position.needsUpdate = this.appearance.needsUpdate = true;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

const SCREEN_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.999, 1.0);
}
`;
const SCREEN_FRAGMENT = `
uniform float uTime;
uniform float uLevel;
uniform float uPulse;
uniform float uAspect;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + 7.1;
    a *= 0.5;
  }
  return v;
}
vec3 tongueColour(float s) {
  vec3 outer = vec3(0.55, 0.08, 0.02);
  vec3 mid = vec3(1.0, 0.4, 0.06);
  vec3 core = vec3(1.0, 0.85, 0.3);
  return mix(outer, mix(mid, core, smoothstep(0.6, 1.0, s)), smoothstep(0.0, 0.35, s));
}
void main() {
  float t = uTime;
  float cols = vUv.x * uAspect * 9.0;
  float nb = fbm(vec2(cols, t * 0.9));
  float nb2 = fbm(vec2(cols * 0.5 + 3.0, t * 1.6 + 1.0));
  float cornerBoost = 0.75 + 0.5 * abs(vUv.x - 0.5) * 2.0;
  float tongue = pow(0.6 * nb + 0.4 * nb2, 2.0) * 1.8;
  float reachB = 0.12 * cornerBoost * (0.12 + 0.88 * tongue);
  // Gaps between the columns, so the flames read as separate tongues rather than one band.
  float gap = mix(0.3, 1.0, smoothstep(0.0, 0.4, 0.5 - abs(fract(cols) - 0.5)));
  float sB = clamp(1.0 - vUv.y / reachB, 0.0, 1.0);
  float fb = smoothstep(0.0, 0.35, sB) * gap * (0.6 + 0.4 * nb);
  float ns = fbm(vec2(vUv.y * 7.0, t * 1.1 + 5.0));
  float reachS = 0.07 * (0.12 + 0.88 * pow(ns * 1.6, 2.0));
  float vertical = 1.0 - smoothstep(0.35, 0.8, vUv.y);
  float sL = clamp(1.0 - vUv.x / reachS, 0.0, 1.0);
  float sR = clamp(1.0 - (1.0 - vUv.x) / reachS, 0.0, 1.0);
  float fl = smoothstep(0.0, 0.35, sL) * vertical;
  float fr = smoothstep(0.0, 0.35, sR) * vertical;
  vec3 col = tongueColour(sB) * fb + tongueColour(sL) * fl + tongueColour(sR) * fr;
  gl_FragColor = vec4(col * uLevel * (0.85 + 0.6 * uPulse), 1.0);
}
`;

const STILL: BurnLean = { x: 0, z: 0 };

interface Corpse {
  root: THREE.Object3D | null;
  left: number;
}

/** The world effects are pooled separately from the first-person overlay. */
export class BurnView {
  private readonly tier: BurnProfile;
  private readonly slots = Array.from({ length: BURN_SLOTS }, () => new Body());
  private readonly corpses: Corpse[] = Array.from({ length: BURN_SLOTS }, () => ({ root: null, left: 0 }));
  private used = 0;
  private readonly flames?: Flames;
  private readonly embers?: Particles;
  private readonly smoke?: Particles;
  private readonly screen?: { readonly mesh: THREE.Mesh; readonly material: THREE.ShaderMaterial };
  private readonly camera: THREE.PerspectiveCamera;
  private screenLevel = 0;
  private screenPulse = 0;

  constructor(scene: THREE.Scene, view: THREE.Scene, camera: THREE.PerspectiveCamera, tier: BurnProfile) {
    this.camera = camera;
    this.tier = tier;
    if (tier.smoke > 0) {
      this.smoke = new Particles(BURN_SLOTS * SMOKE_PER_BODY, BURN_SMOKE, 0.52);
      scene.add(this.smoke.points);
    }
    if (tier.sheets > 0) {
      this.flames = new Flames(tier.sheets);
      scene.add(this.flames.mesh);
    }
    if (tier.embers > 0) {
      this.embers = new Particles(BURN_SLOTS * EMBERS_PER_BODY, BURN_EMBER, 1);
      scene.add(this.embers.points);
    }
    if (tier.screenTongues > 0) {
      const material = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uLevel: { value: 0 }, uPulse: { value: 0 }, uAspect: { value: 1 } },
        vertexShader: SCREEN_VERTEX,
        fragmentShader: SCREEN_FRAGMENT,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
      mesh.frustumCulled = false;
      mesh.renderOrder = 10;
      mesh.visible = false;
      view.add(mesh);
      this.screen = { mesh, material };
    }
  }

  begin(): void {
    this.used = 0;
  }

  // The caller supplies stepLevel with the existing 0.4 s growth and 1.5 s fade.
  claim(root: THREE.Object3D, level: number, stature: number, lean: BurnLean, phase: number, elapsed: number): void {
    if (!root.visible || level <= 0 || this.used >= BURN_SLOTS) return;
    this.slots[this.used++].pose(root, level, stature, lean, phase, elapsed, 'live');
  }

  addCorpse(root: THREE.Object3D, seconds: number): void {
    for (let i = 0; i < this.corpses.length; i++) {
      const corpse = this.corpses[i];
      if (corpse.root) continue;
      corpse.root = root;
      corpse.left = seconds;
      return;
    }
  }

  /** Hands the burning corpses, with the time each has left, to the view of another tier that replaces this one. */
  handOver(next: BurnView): void {
    for (const corpse of this.corpses) if (corpse.root) next.addCorpse(corpse.root, corpse.left);
  }

  end(dt: number, elapsed: number): void {
    for (let i = 0; i < this.corpses.length; i++) {
      const corpse = this.corpses[i];
      if (!corpse.root) continue;
      corpse.left -= dt;
      // The body leaving the scene takes its fire with it: a detached root would burn at the world origin.
      if (corpse.left <= 0 || !corpse.root.parent) {
        corpse.root = null;
        continue;
      }
      if (!corpse.root.visible || this.used >= BURN_SLOTS) continue;
      const level = Math.min(1, corpse.left / BURN_FADE_SECONDS);
      this.slots[this.used++].pose(corpse.root, level, BURN_CORPSE_STATURE, STILL, i * 2.4, elapsed, 'corpse');
    }
    this.flames?.update(this.slots, this.used);
    for (let i = 0; i < this.used; i++) this.emit(this.slots[i], dt);
    this.embers?.update(dt);
    this.smoke?.update(dt);
    this.placeScreen(elapsed);
  }

  setScreen(level: number, pulse = 0): void {
    this.screenLevel = level;
    this.screenPulse = pulse;
  }

  dispose(): void {
    this.flames?.dispose();
    this.embers?.dispose();
    this.smoke?.dispose();
    if (this.screen) {
      this.screen.mesh.removeFromParent();
      this.screen.mesh.geometry.dispose();
      this.screen.material.dispose();
    }
    this.corpses.length = 0;
    this.slots.length = 0;
  }

  private emit(b: Body, dt: number): void {
    const p = b.source;
    if (this.embers) {
      b.emberDue += dt * this.tier.embers * b.level;
      while (b.emberDue >= 1) {
        b.emberDue--;
        const angle = Math.random() * 2 * Math.PI;
        const x = Math.cos(angle);
        const z = Math.sin(angle);
        this.embers.spawn(
          p.x + x * 15, p.y + Math.random() * 9, p.z + z * 15,
          x * 12 + b.bend.x, 46 + Math.random() * 45, z * 12 + b.bend.z,
          EMBER_LIFE_SECONDS * (0.55 + 0.45 * Math.random()), 3 + Math.random() * 4,
        );
      }
    }
    if (this.smoke) {
      b.smokeDue += dt * this.tier.smoke * b.level;
      while (b.smokeDue >= 1) {
        b.smokeDue--;
        const lift = THREE.MathUtils.lerp(29, 19, b.flat) * b.level;
        this.smoke.spawn(
          p.x + b.bend.x + (Math.random() - 0.5) * 12, p.y + lift, p.z + b.bend.z + (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 10, 28 + Math.random() * 10, (Math.random() - 0.5) * 10,
          SMOKE_LIFE_SECONDS, 30 + Math.random() * 10,
        );
      }
    }
  }

  private placeScreen(elapsed: number): void {
    if (!this.screen) return;
    const { mesh, material } = this.screen;
    mesh.visible = this.screenLevel > 0.001;
    material.uniforms.uTime.value = elapsed;
    material.uniforms.uLevel.value = this.screenLevel * burnFlicker(elapsed, 0);
    material.uniforms.uPulse.value = this.screenPulse;
    material.uniforms.uAspect.value = this.camera.aspect;
  }
}
