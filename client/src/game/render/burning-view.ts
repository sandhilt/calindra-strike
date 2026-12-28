import * as THREE from 'three';
import { burnFlicker, sheetAngles, type BurnLean, BURN_CORPSE_STATURE, BURN_EMBER, BURN_ORANGE_OPACITY, BURN_SMOKE, BURN_CHEST_UNITS } from './burning-look.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import type { BurnProfile } from './quality.ts';

/** Bodies that can burn on screen at once, a fixed pool (tuning value). A body past the pool is drawn with no fire. */
export const BURN_SLOTS = 12;
/** How long an ember and a puff of smoke live (seconds, tuning values). */
const EMBER_LIFE_SECONDS = 0.9;
const SMOKE_LIFE_SECONDS = 2.2;
/** Particles kept per burning body, the ring each body's puffs and sparks write into (tuning values). */
const EMBERS_PER_BODY = 16;
const SMOKE_PER_BODY = 8;
/** Scale that turns a particle's world size into pixels: pixels = size * this / depth (tuning value). */
const POINT_SCALE = 420;
/** Where the fire's embers and smoke start: the shoulders, in units above the feet (tuning value). */
const SHOULDER_UNITS = 46;

/**
 * A fixed set of point particles with a ring of slots, drawn as soft sprites in one draw call. Positions and fades are
 * written in place each frame, so nothing is allocated per frame.
 */
class Particles {
  readonly points: THREE.Points;
  private readonly position: Float32Array;
  private readonly color: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly velocity: Float32Array;
  private readonly life: Float32Array;
  private readonly lifeTotal: Float32Array;
  private readonly alphaStart: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private head = 0;

  constructor(capacity: number, colour: string, blending: THREE.Blending, texture: THREE.Texture) {
    this.position = new Float32Array(capacity * 3).fill(-1e6);
    this.color = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.velocity = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.lifeTotal = new Float32Array(capacity);
    this.alphaStart = new Float32Array(capacity);
    const c = new THREE.Color(colour);
    for (let i = 0; i < capacity; i++) this.color.set([c.r, c.g, c.b], i * 3);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.color, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texture }, uScale: { value: POINT_SCALE } },
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, lifeSeconds: number, size: number, alpha: number): void {
    const i = this.head;
    this.head = (i + 1) % this.life.length;
    this.position.set([x, y, z], i * 3);
    this.velocity.set([vx, vy, vz], i * 3);
    this.size[i] = size;
    this.life[i] = lifeSeconds;
    this.lifeTotal[i] = lifeSeconds;
    this.alphaStart[i] = alpha;
  }

  update(dt: number): void {
    for (let i = 0; i < this.life.length; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.life[i] = 0;
        this.alpha[i] = 0;
        this.position[i * 3 + 1] = -1e6;
        continue;
      }
      this.position[i * 3] += this.velocity[i * 3] * dt;
      this.position[i * 3 + 1] += this.velocity[i * 3 + 1] * dt;
      this.position[i * 3 + 2] += this.velocity[i * 3 + 2] * dt;
      this.alpha[i] = this.alphaStart[i] * (this.life[i] / this.lifeTotal[i]);
    }
    for (const name of ['position', 'aAlpha'] as const) this.geometry.getAttribute(name).needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

const POINT_VERTEX = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uScale;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const POINT_FRAGMENT = `
uniform sampler2D uMap;
varying float vAlpha;
varying vec3 vColor;
void main() {
  float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vColor, a);
}
`;

/**
 * A body's fire: a few crossed sheets of flame, each a camera-facing quad that the vertex shader turns to face the camera
 * and bends away from the running direction. The fragment shader draws ragged noise tongues of different heights,
 * yellow-white at the core, orange, and dark red at the edge, and fades them out toward the tips. The sheets stand on the
 * body's feet, so the fire climbs with the level and moves with the body. Nothing is built per frame.
 */
const SHEET_VERTEX = `
uniform float uAngle;
uniform float uWidth;
uniform float uHeight;
uniform float uClimb;
uniform vec2 uBend;
uniform float uTime;
uniform float uPhase;
varying vec2 vUv;
void main() {
  vec3 origin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 toCamera = cameraPosition - origin;
  toCamera.y = 0.0;
  vec3 right0 = normalize(cross(vec3(0.0, 1.0, 0.0), toCamera) + vec3(1e-5, 0.0, 0.0));
  vec3 forward = cross(vec3(0.0, 1.0, 0.0), right0);
  vec3 right = right0 * cos(uAngle) + forward * sin(uAngle);
  float t = position.y;
  float sway = sin(uTime * 9.0 + uPhase + t * 3.0) * 0.08 * t * t;
  float x = (position.x + sway) * uWidth;
  float y = t * uHeight * uClimb;
  vec3 p = origin + right * x + vec3(0.0, y, 0.0) + vec3(uBend.x, 0.0, uBend.y) * t * t;
  vUv = vec2(position.x + 0.5, t);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const SHEET_FRAGMENT = `
uniform float uTime;
uniform float uOpacity;
uniform float uPhase;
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

void main() {
  float edge = abs(vUv.x - 0.5) * 2.0;
  float n = fbm(vec2(vUv.x * 6.0 + uPhase, vUv.y * 3.0 - uTime * 2.5));
  float tip = 0.55 + 0.45 * n;
  float tongue = smoothstep(tip + 0.15, tip - 0.3, vUv.y);
  float body = smoothstep(1.0, 0.55, edge);
  float a = tongue * body * uOpacity * (1.0 - 0.25 * vUv.y);
  vec3 outer = vec3(0.6, 0.08, 0.02);
  vec3 mid = vec3(1.0, 0.42, 0.06);
  vec3 core = vec3(1.0, 0.96, 0.7);
  vec3 col = mix(outer, mid, smoothstep(1.0, 0.4, edge));
  float heat = smoothstep(0.7, 0.0, edge) * (1.0 - vUv.y * 0.6);
  col = mix(col, core, heat * smoothstep(0.4, 0.9, n));
  gl_FragColor = vec4(col * 2.2, a);
}
`;

const SHEET_WIDTH_UNITS = 34;
const SHEET_HEIGHT_UNITS = 60;
const BEND_UNITS = 60;

function sheetGeometry(): THREE.BufferGeometry {
  // A unit quad standing on the feet: x from -0.5 to 0.5, y from 0 at the feet to 1 at the top.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  return geometry;
}

/** A body the fire sits on this frame: its root (the avatar or a corpse, feet at its origin) and the fire's numbers. */
interface Slot {
  readonly group: THREE.Group;
  /** The slot's own materials, so its fade is set per body and disposed with the view. */
  readonly materials: THREE.Material[];
  sheets: THREE.Mesh[];
  sheetMaterials: THREE.ShaderMaterial[];
  /** Ember and smoke emitters' fractional counts, so a rate below one per frame still comes out right. */
  emberDue: number;
  smokeDue: number;
  root: THREE.Object3D | null;
  level: number;
  stature: number;
}

interface Corpse {
  readonly root: THREE.Object3D;
  left: number;
}

/**
 * The first-person screen's fire: one quad over the view, drawn in screen space. Noise tongues rise from the lower edge (up
 * to 12% of the height, denser toward the lower corners) and from the sides (up to 7% of the width), and fade out above
 * the middle of the screen, which stays clear. Dark red outside, orange, and a thin yellow core toward the base.
 */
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

/**
 * The fire on burning bodies, and the flames at the first-person screen's edge.
 *
 * A body's fire is `sheets` crossed camera-facing sheets from its feet (`SHEET_VERTEX`), with embers and dark smoke from the
 * shoulders where the tier has them. It stands on the body's root, so it moves, crouches and lies with the body (the stature
 * sets its height). The shapes are shared and the bodies draw from a fixed pool, so a burning body costs a few writes per
 * frame and no allocation.
 */
export class BurnView {
  private readonly scene: THREE.Scene;
  private readonly sheetGeometry: THREE.BufferGeometry;
  private readonly tier: BurnProfile;
  private readonly slots: Slot[] = [];
  private readonly corpses: Corpse[] = [];
  private used = 0;
  private embers?: Particles;
  private smoke?: Particles;
  private readonly texture: THREE.Texture;
  private readonly screen?: { readonly mesh: THREE.Mesh; readonly material: THREE.ShaderMaterial };
  private readonly camera: THREE.PerspectiveCamera;
  private screenLevel = 0;
  private screenPulse = 0;

  /**
   * `scene` holds the bodies, and `view` and `camera` are the first-person gun's scene, where the screen's fire is drawn. A tier
   * with no screen fire builds none.
   */
  constructor(scene: THREE.Scene, view: THREE.Scene, camera: THREE.PerspectiveCamera, tier: BurnProfile) {
    this.scene = scene;
    this.camera = camera;
    this.tier = tier;
    this.texture = softSpriteTexture();
    this.sheetGeometry = sheetGeometry();
    if (tier.embers > 0) this.embers = new Particles(BURN_SLOTS * EMBERS_PER_BODY, BURN_EMBER, THREE.AdditiveBlending, this.texture);
    if (tier.smoke > 0) this.smoke = new Particles(BURN_SLOTS * SMOKE_PER_BODY, BURN_SMOKE, THREE.NormalBlending, this.texture);
    for (const particles of [this.embers, this.smoke]) if (particles) scene.add(particles.points);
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

  /** Starts a frame's claims: every slot is free again. */
  begin(): void {
    this.used = 0;
  }

  /** Puts the fire on `root` (a body's feet at its origin) for this frame. A body past the pool is left without fire. */
  claim(root: THREE.Object3D, level: number, stature: number, lean: BurnLean, phase: number, elapsed: number): void {
    if (this.used >= BURN_SLOTS) return;
    const slot = (this.slots[this.used] ??= this.makeSlot());
    this.used++;
    this.attach(slot, root, level, stature, lean, phase, elapsed);
  }

  /** A player who dies in the lava leaves a burning body for `seconds`, on the corpse's root. */
  addCorpse(root: THREE.Object3D, seconds: number): void {
    this.corpses.push({ root, left: seconds });
  }

  /** Ends the frame: corpses burn, unclaimed slots go dark, the screen's fire follows the camera, and embers and smoke move on. */
  end(dt: number, elapsed: number): void {
    for (const corpse of this.corpses) corpse.left -= dt;
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      if (this.corpses[i].left <= 0) this.corpses.splice(i, 1);
    }
    for (const corpse of this.corpses) {
      if (this.used >= BURN_SLOTS) break;
      this.claim(corpse.root, 1, BURN_CORPSE_STATURE, { x: 0, z: 0 }, 0, elapsed);
    }
    for (let i = 0; i < this.used; i++) this.emit(this.slots[i], dt);
    for (let i = this.used; i < this.slots.length; i++) {
      const slot = this.slots[i];
      slot.group.removeFromParent();
      slot.root = null;
      slot.level = 0;
    }
    this.embers?.update(dt);
    this.smoke?.update(dt);
    this.placeScreen(elapsed);
  }

  /** The screen's fire, 0 to 1 (zero hides it), and the lava's pulse, 0 to 1, from the fire of the body the player sees. */
  setScreen(level: number, pulse = 0): void {
    this.screenLevel = level;
    this.screenPulse = pulse;
  }

  dispose(): void {
    for (const slot of this.slots) {
      slot.group.removeFromParent();
      for (const material of slot.materials) material.dispose();
    }
    this.embers?.dispose();
    this.smoke?.dispose();
    this.embers?.points.removeFromParent();
    this.smoke?.points.removeFromParent();
    this.sheetGeometry.dispose();
    if (this.screen) {
      this.screen.mesh.removeFromParent();
      this.screen.mesh.geometry.dispose();
      this.screen.material.dispose();
    }
    this.corpses.length = 0;
    this.slots.length = 0;
  }

  private makeSlot(): Slot {
    const slot: Slot = { group: new THREE.Group(), materials: [], sheets: [], sheetMaterials: [], emberDue: 0, smokeDue: 0, root: null, level: 0, stature: 1 };
    const angles = sheetAngles(this.tier.sheets);
    for (const angle of angles) {
      const material = new THREE.ShaderMaterial({
        uniforms: {
          uAngle: { value: angle },
          uWidth: { value: SHEET_WIDTH_UNITS },
          uHeight: { value: BURN_CHEST_UNITS },
          uClimb: { value: 0 },
          uBend: { value: new THREE.Vector2() },
          uTime: { value: 0 },
          uPhase: { value: 0 },
          uOpacity: { value: 0 },
        },
        vertexShader: SHEET_VERTEX,
        fragmentShader: SHEET_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      slot.materials.push(material);
      slot.sheetMaterials.push(material);
      const mesh = new THREE.Mesh(this.sheetGeometry, material);
      mesh.frustumCulled = false;
      slot.sheets.push(mesh);
      slot.group.add(mesh);
    }
    return slot;
  }

  private attach(slot: Slot, root: THREE.Object3D, level: number, stature: number, lean: BurnLean, phase: number, elapsed: number): void {
    if (slot.group.parent !== root) root.add(slot.group);
    slot.root = root;
    slot.level = level;
    slot.stature = stature;
    const flicker = burnFlicker(elapsed, phase);
    for (const material of slot.sheetMaterials) {
      const u = material.uniforms;
      u.uHeight.value = BURN_CHEST_UNITS * 1.15 * stature;
      u.uClimb.value = level;
      u.uTime.value = elapsed + phase * 0.1;
      u.uPhase.value = phase;
      u.uOpacity.value = Math.min(1, BURN_ORANGE_OPACITY * level * flicker);
      // The top leans opposite the motion: the lean's rotation displaces the top by (-z, x) of the lean, in units.
      u.uBend.value.set(-lean.z * BEND_UNITS, lean.x * BEND_UNITS);
    }
  }

  private emit(slot: Slot, dt: number): void {
    const root = slot.root;
    if (!root || slot.level <= 0) return;
    const p = root.position;
    const shoulder = SHOULDER_UNITS * slot.stature;
    if (this.embers && this.tier.embers > 0) {
      slot.emberDue += dt * this.tier.embers * slot.level;
      while (slot.emberDue >= 1) {
        slot.emberDue -= 1;
        const spread = 12;
        this.embers.spawn(
          p.x + (Math.random() - 0.5) * spread, p.y + shoulder + Math.random() * 10, p.z + (Math.random() - 0.5) * spread,
          (Math.random() - 0.5) * 24, 40 + Math.random() * 50, (Math.random() - 0.5) * 24,
          EMBER_LIFE_SECONDS * (0.6 + 0.4 * Math.random()), 6, 1,
        );
      }
    }
    if (this.smoke && this.tier.smoke > 0) {
      slot.smokeDue += dt * this.tier.smoke * slot.level;
      while (slot.smokeDue >= 1) {
        slot.smokeDue -= 1;
        this.smoke.spawn(
          p.x + (Math.random() - 0.5) * 10, p.y + shoulder + 10, p.z + (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 8, 16 + Math.random() * 8, (Math.random() - 0.5) * 8,
          SMOKE_LIFE_SECONDS, 20, 0.45,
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
