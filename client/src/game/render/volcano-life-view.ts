import * as THREE from 'three';
import { PLATFORM_TOP, poolDepth } from './lava-pool.ts';
import { TICK_RATE, floodReaches, type EruptionState, type MapDef } from '@calindra-strike/shared';
import { ASH_COLOUR, LAVA_BLOCK_COLOURS, EMBER_COLOUR } from '../eruption-fx.ts';
import type { EruptionView } from '../eruption.ts';
import type { QualityProfile } from './quality.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import {
  SMALL_ERUPTION_LIFE_MS, TRAIL_LIFE_S, TRAIL_PER_S, type SmallEruption, apexSpeedUnits, bubbleGlow, bubbleStretchShare, coneSurfaceUnits, emberRatePerSecond, sprayRgb,
  fountainVelocity, smallGlowShare, swellShare, volcanoNear,
} from './volcano-life.ts';

/**
 * The living volcano: the bubbles in the crater lake and the pools, the small eruptions (blocks and embers thrown a little
 * way, a dark puff, a short glow), the big eruption's fountain of blocks, the falling ash and the rising embers. One draw
 * call per kind: four instanced meshes (blocks and drops, domes, rings) and one point cloud (embers, ash, smoke).
 * Look only. It is built on the tiers with `volcanoLife` (high, and half the particles on low), never on performance.
 *
 * Every particle lives in a fixed pool of a `Store`, written in place, so nothing is allocated per frame.
 */

// Tuning values. Counts are at the full share (high); the tier scales every pool and rate.
const BUBBLE_RATE_PER_POOL_PER_S = 2.2;
const BUBBLE_RADIUS_UNITS = [6, 13] as const;
const BUBBLE_LIFE_MS = [1200, 2200] as const;
const FLOOD_BUBBLE_RATE_PER_S = 2.5;
const FLOOD_BUBBLE_RADIUS_UNITS = [5, 9] as const;
const FLOOD_BUBBLE_MIN_SHARE = 0.6;
const DROP_UNITS = [0.6, 1.1] as const;
const SPIT_BLOCKS = [14, 24] as const;
const SPIT_BLOCK_UNITS = [4, 9] as const;
const SPIT_APEX_UNITS = [60, 120] as const;
const SPIT_EMBERS = 30;
const SMOKE_PUFFS = 6;
const SMOKE_UNITS = [40, 120] as const;
const SMOKE_COLOUR = [0.17, 0.15, 0.14] as const;
const FOUNTAIN_BLOCKS_PER_S = 7;
const FOUNTAIN_BLOCK_UNITS = [6, 14] as const;
const FOUNTAIN_APEX_UNITS = [150, 300] as const;
const FOUNTAIN_REACH_UNITS = [40, 110] as const;
const FOUNTAIN_LIFE_S = 6;
/** The fountain's spray: many small drops, stretched along their flight, that fan out and land on the cone (tuning values). */
const SPRAY_PER_S = 90;
const SPRAY_APEX_UNITS = [150, 300] as const;
const SPRAY_REACH_UNITS = [60, 180] as const;
const SPRAY_SIZE_UNITS = [1.5, 3] as const;
const SPRAY_LIFE_S = [1.5, 3.5] as const;
/** The flood's vent glows in proportion to the flood, up to this share. */
const FLOOD_VENT_GLOW = 0.7;
const ASH_PER_S = 14;
const ASH_LIFE_S = 7;
const ASH_UNITS = 6;
const ASH_SPREAD_UNITS = 320;
const EMBER_LIFE_S = [3, 5] as const;
const EMBER_UNITS = 4;
const SPLASH_LIFE_S = 0.5;
const SPLASH_UNITS = [4, 16] as const;
const BURST_LIFE_S = 0.5;

/** Fields of one particle in a `Store`, each a float in the same row. */
const X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, AGE = 6, LIFE = 7, S0 = 8, S1 = 9, GRAV = 10, DRAG = 11, R = 12, G = 13, B = 14, SPIN = 15, ALPHA = 16;
const STRIDE = 17;

/** A fixed pool of particles in one Float32Array. A slot is live while its life is above zero and its age is below it. */
class Store {
  readonly data: Float32Array;
  readonly cap: number;
  private cursor = 0;

  constructor(cap: number) {
    this.cap = Math.max(0, cap);
    this.data = new Float32Array(this.cap * STRIDE);
  }

  /** Writes a particle into the next slot; with every slot live the oldest is overwritten. Returns its index. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, grav: number, drag: number, colour: readonly number[], alpha = 1): number {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.cap;
    const o = i * STRIDE;
    const d = this.data;
    d[o + X] = x; d[o + Y] = y; d[o + Z] = z;
    d[o + VX] = vx; d[o + VY] = vy; d[o + VZ] = vz;
    d[o + AGE] = 0; d[o + LIFE] = life; d[o + S0] = s0; d[o + S1] = s1;
    d[o + GRAV] = grav; d[o + DRAG] = drag;
    d[o + R] = colour[0]; d[o + G] = colour[1]; d[o + B] = colour[2];
    d[o + SPIN] = Math.random() * 6; d[o + ALPHA] = alpha;
    return i;
  }

  /** Moves every live particle by dt under its gravity and drag. `landed` is called when a slot with `lands` reaches the surface there. */
  step(dt: number, lands: boolean, surface: ((x: number, z: number) => number) | undefined, ended: (i: number, landed: boolean) => void): void {
    const d = this.data;
    for (let i = 0; i < this.cap; i++) {
      const o = i * STRIDE;
      if (d[o + LIFE] <= 0) continue;
      d[o + AGE] += dt;
      if (d[o + AGE] >= d[o + LIFE]) {
        d[o + LIFE] = 0;
        ended(i, false);
        continue;
      }
      d[o + VY] -= d[o + GRAV] * dt;
      const damp = Math.exp(-d[o + DRAG] * dt);
      d[o + VX] *= damp; d[o + VY] *= damp; d[o + VZ] *= damp;
      d[o + X] += d[o + VX] * dt;
      d[o + Y] += d[o + VY] * dt;
      d[o + Z] += d[o + VZ] * dt;
      if (lands && surface && d[o + VY] < 0 && d[o + Y] <= surface(d[o + X], d[o + Z])) {
        d[o + Y] = surface(d[o + X], d[o + Z]);
        d[o + LIFE] = 0;
        ended(i, true);
      }
    }
  }

  clear(): void {
    for (let i = 0; i < this.cap; i++) this.data[i * STRIDE + LIFE] = 0;
  }
}

/** One lava surface the bubbles sit on: a footprint and its top. */
interface Pool {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly top: number;
  /** One of the platform's holes, whose lava lies deep until the warning fills it (`poolDepth`). */
  readonly sunken: boolean;
}

/** What the view needs from the game each frame. */
export interface LifeFrame {
  /** The server clock in ms, the clock the eruption and the small eruptions run on. */
  readonly nowMs: number;
  /** The big eruption in progress, or null. */
  readonly eruption: EruptionView | null;
  /** The flood's share 0..1 (the lava's rise and sink, see `floodShare` in eruption.ts). */
  readonly flood: number;
  /** Height of the flood's surface over the floor, in units. */
  readonly lavaY: number;
  /** The weather's embers level, 0..1: thicker embers in the brasas climate. */
  readonly embers: number;
  /** The small eruption whose puff is up at `nowMs`, or null. */
  readonly small: SmallEruption | null;
  readonly camera: THREE.PerspectiveCamera;
  /** Height of the drawing surface in device pixels, for the point size. */
  readonly viewportHeightPx: number;
}

const ORANGE = [1, 0.42, 0.08] as const;
const BRIGHT = [1, 0.78, 0.3] as const;
const EMBER = hexRgb(EMBER_COLOUR);
const ASH = hexRgb(ASH_COLOUR);
const LAVA_COLOURS = LAVA_BLOCK_COLOURS.map(hexRgb);
/** A ring adds its light, so a white one fades through grey on the dark crust: it is molten orange and fades to a dull red. */
const RING_COLOUR = [1, 0.14, 0.01] as const;
/** How wide the ring of a burst grows, in bubble radii: a wider one leaves the pool and hangs in the air. */
const BURST_RING_REACH = 1.8;
/** How far a bubble goes from orange to the bright yellow: all the way reads as a flat yellow ball (tuning value). */
const BUBBLE_WARM_MAX = 0.35;
/** The share of light the bubble's cooling skin keeps on its top, and of its patches (tuning values). */
const BUBBLE_SKIN = { top: 0.3, patches: 0.45, green: 0.42, blue: 0.1 } as const;

/** A half sphere whose skin is glowing at the foot, where the hot lava is, and darkens in patches toward the top. */
function bubbleGeometry(): THREE.BufferGeometry {
  const hemi = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const at = hemi.getAttribute('position');
  const shade = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const patch = 0.5 + 0.5 * Math.sin(at.getX(i) * 7 + at.getY(i) * 5) * Math.cos(at.getZ(i) * 6 - at.getY(i) * 4);
    const light = (1 - (1 - BUBBLE_SKIN.top) * at.getY(i) ** 1.5) * (1 - BUBBLE_SKIN.patches * patch);
    // The cooler the skin, the redder: green and blue fall faster than red.
    shade.set([light, light ** 1.7 * BUBBLE_SKIN.green, light ** 2.4 * BUBBLE_SKIN.blue], i * 3);
  }
  hemi.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  return hemi;
}

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function clampUnit01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function between(range: readonly [number, number], random: () => number): number {
  return lerp(range[0], range[1], random());
}

const POINT_VERTEX = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColour;
uniform float uScale;
varying float vAlpha;
varying vec3 vColour;
void main() {
  vAlpha = aAlpha;
  vColour = aColour;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(-mv.z, 1.0);
  gl_Position = projectionMatrix * mv;
}`;
const POINT_FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
varying float vAlpha;
varying vec3 vColour;
void main() {
  float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColour, a);
}`;

export class VolcanoLife {
  readonly root = new THREE.Group();
  private readonly pools: readonly Pool[];
  private readonly vent: THREE.Vector3;
  private readonly share: number;
  private readonly bounds: MapDef['bounds'];
  private readonly blocks: Store;
  private readonly sprays: Store;
  private sprayCarry = 0;
  private readonly drops: Store;
  private readonly domes: Store;
  private readonly rings: Store;
  private readonly air: Store;
  private readonly blockMesh: THREE.InstancedMesh;
  private readonly domeMesh: THREE.InstancedMesh;
  private readonly ringMesh: THREE.InstancedMesh;
  private readonly airPoints: THREE.Points;
  private readonly airPositions: THREE.Float32BufferAttribute;
  private readonly airSizes: THREE.Float32BufferAttribute;
  private readonly airAlphas: THREE.Float32BufferAttribute;
  private readonly airColours: THREE.Float32BufferAttribute;
  private readonly glow: THREE.Sprite;
  private readonly glowMaterial: THREE.SpriteMaterial;
  private readonly matrix = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly position = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly direction = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly uScale = { value: 1 };
  private readonly floodState: { kind: 'flood'; untilTick: number } = { kind: 'flood', untilTick: 0 };
  private emberCarry = 0;
  private fountainCarry = 0;
  private ashCarry = 0;
  private bubbleCarry = 0;
  private floodCarry = 0;
  private lastSmall = -1;
  private live = true;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: (THREE.Material | THREE.Texture)[] = [];

  constructor(map: Pick<MapDef, 'boxes' | 'bounds'>, vent: THREE.Vector3, quality: Pick<QualityProfile, 'volcanoLife'>) {
    this.share = quality.volcanoLife;
    this.vent = vent.clone();
    this.bounds = map.bounds;
    this.pools = map.boxes.filter((box) => box.mat === 'lava').map((box) => ({
      minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z, top: box.min.y === PLATFORM_TOP ? box.min.y : box.max.y, sunken: box.min.y === PLATFORM_TOP,
    }));
    const scaled = (n: number) => Math.round(n * this.share);
    this.blocks = new Store(scaled(160));
    this.drops = new Store(scaled(120));
    this.domes = new Store(scaled(72));
    this.rings = new Store(scaled(64));
    this.air = new Store(scaled(640));
    this.sprays = new Store(scaled(360));

    const box = this.track(new THREE.BoxGeometry(1, 1, 1));
    const hemi = this.track(bubbleGeometry());
    const ring = this.track(new THREE.RingGeometry(0.8, 1, 24));
    ring.rotateX(-Math.PI / 2);

    const blockMat = this.material(new THREE.MeshBasicMaterial({ toneMapped: false }));
    this.blockMesh = this.instanced(box, blockMat, this.blocks.cap + this.drops.cap + this.sprays.cap);
    const domeMat = this.material(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.domeMesh = this.instanced(hemi, domeMat, this.domes.cap);
    const ringMat = this.material(new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.ringMesh = this.instanced(ring, ringMat, this.rings.cap);

    const count = this.air.cap;
    this.airPositions = new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.airSizes = new THREE.Float32BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
    this.airAlphas = new THREE.Float32BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
    this.airColours = new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const airGeometry = new THREE.BufferGeometry();
    airGeometry.setAttribute('position', this.airPositions);
    airGeometry.setAttribute('aSize', this.airSizes);
    airGeometry.setAttribute('aAlpha', this.airAlphas);
    airGeometry.setAttribute('aColour', this.airColours);
    this.geometries.push(airGeometry);
    const airMaterial = this.material(new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this.track(softSpriteTexture()) }, uScale: this.uScale },
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthWrite: false,
    }));
    this.airPoints = new THREE.Points(airGeometry, airMaterial);

    this.glowMaterial = new THREE.SpriteMaterial({ color: '#ff6a1a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, map: this.track(softSpriteTexture()) });
    this.materials.push(this.glowMaterial);
    this.glow = new THREE.Sprite(this.glowMaterial);
    this.glow.position.set(this.vent.x, this.vent.y + 30, this.vent.z);
    this.glow.scale.set(340, 340, 1);

    for (const object of [this.blockMesh, this.domeMesh, this.ringMesh, this.airPoints, this.glow]) {
      object.frustumCulled = false;
      this.root.add(object);
    }
    this.root.visible = false;
  }

  private track<T extends THREE.BufferGeometry | THREE.Texture>(item: T): T {
    if (item instanceof THREE.BufferGeometry) this.geometries.push(item);
    else this.materials.push(item);
    return item;
  }

  private material<T extends THREE.Material>(material: T): T {
    this.materials.push(material);
    return material;
  }

  private instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * 3), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = count;
    return mesh;
  }

  /** One frame: spawns what the state asks for, steps every pool and writes the meshes. A volcano out of range draws nothing. */
  update(dt: number, frame: LifeFrame): void {
    const distance = Math.hypot(frame.camera.position.x - this.vent.x, frame.camera.position.y - this.vent.y, frame.camera.position.z - this.vent.z);
    if (!volcanoNear(distance) || this.share <= 0) {
      if (this.live) this.clearAll();
      this.root.visible = false;
      return;
    }
    this.root.visible = true;
    this.live = true;
    this.spawn(dt, frame);
    this.blocks.step(dt, true, coneSurfaceUnits, (i, landed) => this.onBlockEnd(i, landed));
    this.trails(dt, Math.random);
    this.sprays.step(dt, true, coneSurfaceUnits, () => undefined);
    this.drops.step(dt, false, undefined, () => undefined);
    this.domes.step(dt, false, undefined, (i) => this.onDomeEnd(i));
    this.rings.step(dt, false, undefined, () => undefined);
    this.air.step(dt, false, undefined, () => undefined);
    this.writeMeshes();
    this.writeAir();
    this.glowMaterial.opacity = Math.max(0.55 * smallGlowShare(frame.small?.ageMs ?? -1), FLOOD_VENT_GLOW * frame.flood);
    this.uScale.value = frame.viewportHeightPx / (2 * Math.tan(THREE.MathUtils.degToRad(frame.camera.fov) / 2));
  }

  private spawn(dt: number, frame: LifeFrame): void {
    const random = Math.random;
    if (frame.small && frame.small.index !== this.lastSmall) {
      this.lastSmall = frame.small.index;
      this.spit();
    }
    const flooding = frame.eruption?.phase === 'flood';

    const holesFull = poolDepth(frame.eruption, frame.nowMs, 0) < 1;
    this.bubbleCarry += dt * BUBBLE_RATE_PER_POOL_PER_S * this.pools.length * this.share;
    while (this.bubbleCarry >= 1) {
      this.bubbleCarry -= 1;
      const pool = this.pools[Math.floor(random() * this.pools.length)];
      if (pool.sunken && !holesFull) continue;
      this.dome(pool, between(BUBBLE_RADIUS_UNITS, random), pool.top + 0.2, random);
    }
    if (frame.flood >= FLOOD_BUBBLE_MIN_SHARE) {
      this.floodCarry += dt * FLOOD_BUBBLE_RATE_PER_S * this.share;
      while (this.floodCarry >= 1) {
        this.floodCarry -= 1;
        this.floodBubble(frame, random);
      }
    }
    if (flooding) {
      this.sprayCarry += dt * SPRAY_PER_S * this.share;
      while (this.sprayCarry >= 1) {
        this.sprayCarry -= 1;
        this.sprayDrop(random);
      }
      this.fountainCarry += dt * FOUNTAIN_BLOCKS_PER_S * this.share;
      while (this.fountainCarry >= 1) {
        this.fountainCarry -= 1;
        this.fountainBlock(random);
      }
      this.ashCarry += dt * ASH_PER_S * this.share;
      while (this.ashCarry >= 1) {
        this.ashCarry -= 1;
        this.ash(frame.camera, random);
      }
    }
    this.emberCarry += dt * emberRatePerSecond(frame.embers, this.share);
    while (this.emberCarry >= 1) {
      this.emberCarry -= 1;
      this.ember(random);
    }
  }

  /** A bubble swells on a pool, then bursts with a ring and a few drops. */
  private dome(pool: Pool, radius: number, y: number, random: () => number): void {
    const margin = Math.min(BUBBLE_RADIUS_UNITS[1], (pool.maxX - pool.minX) / 2 - 1);
    const x = lerp(pool.minX + margin, pool.maxX - margin, random());
    const z = lerp(pool.minZ + margin, pool.maxZ - margin, random());
    this.domes.add(x, y, z, 0, 0, 0, between(BUBBLE_LIFE_MS, random) / 1000, radius, radius, 0, 0, ORANGE);
  }

  /** On the near floor, a bubble where the flood has reached (the server's own rule for the lava's front). */
  private floodBubble(frame: LifeFrame, random: () => number): void {
    if (!frame.eruption) return;
    const x = frame.camera.position.x + (random() - 0.5) * 2 * 320;
    const z = frame.camera.position.z + (random() - 0.5) * 2 * 320;
    const tick = (frame.nowMs * TICK_RATE) / 1000;
    this.floodState.untilTick = (frame.eruption.untilMs * TICK_RATE) / 1000;
    if (!floodReaches({ bounds: this.bounds }, this.floodState as EruptionState, tick, { x, y: 0, z })) return;
    this.domes.add(x, frame.lavaY, z, 0, 0, 0, between(BUBBLE_LIFE_MS, random) / 1000, between(FLOOD_BUBBLE_RADIUS_UNITS, random), 0, 0, 0, ORANGE);
  }

  /** The small eruption: blocks thrown into the air, a few embers, a dark puff and the glow, read by `glow` from its age. */
  private spit(): void {
    const random = Math.random;
    const count = Math.round(between(SPIT_BLOCKS, random) * this.share);
    for (let i = 0; i < count; i++) {
      const apex = between(SPIT_APEX_UNITS, random);
      const v = fountainVelocity(apex, 30 + random() * 60, random() * Math.PI * 2, 20);
      this.blocks.add(this.vent.x, this.vent.y, this.vent.z, v.vx, v.vy, v.vz, SMALL_ERUPTION_LIFE_MS / 1000, between(SPIT_BLOCK_UNITS, random), 0.5, 900, 0, LAVA_COLOURS[i % LAVA_COLOURS.length]);
    }
    for (let i = 0; i < Math.round(SPIT_EMBERS * this.share); i++) this.ember(random, true);
    for (let i = 0; i < Math.round(SMOKE_PUFFS * this.share); i++) {
      this.air.add(this.vent.x + (random() - 0.5) * 40, this.vent.y + 10, this.vent.z + (random() - 0.5) * 40, 0, 28 + random() * 20, 0, SMALL_ERUPTION_LIFE_MS / 1000, between(SMOKE_UNITS, random) * 0.3, between(SMOKE_UNITS, random), 0, 0.3, SMOKE_COLOUR, 0.55);
    }
  }

  /** Each block still in the air leaves a short trail of glowing specks behind it. */
  private trails(dt: number, random: () => number): void {
    const d = this.blocks.data;
    for (let i = 0; i < this.blocks.cap; i++) {
      const o = i * STRIDE;
      if (d[o + LIFE] <= 0 || d[o + GRAV] <= 0 || random() >= dt * TRAIL_PER_S) continue;
      this.air.add(d[o + X], d[o + Y], d[o + Z], 0, 0, 0, TRAIL_LIFE_S, d[o + S0] * 0.6, 0.2, 0, 0.5, BRIGHT, 0.8);
    }
  }

  private fountainBlock(random: () => number): void {
    const apex = between(FOUNTAIN_APEX_UNITS, random);
    const v = fountainVelocity(apex, between(FOUNTAIN_REACH_UNITS, random), random() * Math.PI * 2);
    const colour = LAVA_COLOURS[Math.floor(random() * LAVA_COLOURS.length)];
    this.blocks.add(this.vent.x, this.vent.y, this.vent.z, v.vx, v.vy, v.vz, FOUNTAIN_LIFE_S, between(FOUNTAIN_BLOCK_UNITS, random), between(FOUNTAIN_BLOCK_UNITS, random), 0, 0, colour);
  }

  private ash(camera: THREE.PerspectiveCamera, random: () => number): void {
    const x = camera.position.x + (random() - 0.5) * 2 * ASH_SPREAD_UNITS;
    const z = camera.position.z + (random() - 0.5) * 2 * ASH_SPREAD_UNITS;
    this.air.add(x, camera.position.y + 150 + random() * 150, z, 0, -40 - random() * 20, 0, ASH_LIFE_S, ASH_UNITS, ASH_UNITS, 0, 0.05, ASH, 0.6);
  }

  /** An ember rises off the crater or a pool. Half of the crater's and the pools' embers come from a pool's surface. */
  private ember(random: () => number, fromCrater = false): void {
    let x = this.vent.x + (random() - 0.5) * 120;
    let y = this.vent.y + 4;
    let z = this.vent.z + (random() - 0.5) * 120;
    if (!fromCrater && this.pools.length > 0 && random() < 0.5) {
      const pool = this.pools[Math.floor(random() * this.pools.length)];
      x = lerp(pool.minX, pool.maxX, random());
      z = lerp(pool.minZ, pool.maxZ, random());
      y = pool.top + 2;
    }
    this.air.add(x, y, z, (random() - 0.5) * 16, 30 + random() * 60, (random() - 0.5) * 16, between(EMBER_LIFE_S, random), EMBER_UNITS, EMBER_UNITS * 0.4, 0, 0.2, EMBER, 1);
  }

  private onBlockEnd(i: number, landed: boolean): void {
    if (!landed) return;
    const o = i * STRIDE;
    const d = this.blocks.data;
    const size = d[o + S0];
    if (size < 5) return;
    this.rings.add(d[o + X], d[o + Y] + 0.5, d[o + Z], 0, 0, 0, SPLASH_LIFE_S, SPLASH_UNITS[0], SPLASH_UNITS[1], 0, 0, RING_COLOUR);
  }

  private onDomeEnd(i: number): void {
    const o = i * STRIDE;
    const d = this.domes.data;
    const radius = d[o + S0];
    const x = d[o + X], y = d[o + Y], z = d[o + Z];
    this.rings.add(x, y + 0.5, z, 0, 0, 0, BURST_LIFE_S, radius * 1.1, radius * BURST_RING_REACH, 0, 0, RING_COLOUR);
    const drops = 5;
    for (let k = 0; k < drops; k++) {
      const angle = (k / drops) * Math.PI * 2 + Math.random();
      this.drops.add(x, y, z, Math.cos(angle) * 40, 70 + Math.random() * 40, Math.sin(angle) * 40, 0.8, between(DROP_UNITS, Math.random), 0.4, 900, 0, ORANGE);
    }
  }

  private writeMeshes(): void {
    const blocks = this.blocks;
    const drops = this.drops;
    let index = 0;
    for (const store of [blocks, drops]) {
      for (let i = 0; i < store.cap; i++, index++) {
        this.writeBody(store, i, index, store === blocks ? 'block' : 'drop');
      }
    }
    for (let i = 0; i < this.sprays.cap; i++) this.writeSpray(i);
    this.blockMesh.instanceMatrix.needsUpdate = true;
    if (this.blockMesh.instanceColor) this.blockMesh.instanceColor.needsUpdate = true;
    for (let i = 0; i < this.domes.cap; i++) this.writeDome(i);
    this.domeMesh.instanceMatrix.needsUpdate = true;
    if (this.domeMesh.instanceColor) this.domeMesh.instanceColor.needsUpdate = true;
    for (let i = 0; i < this.rings.cap; i++) this.writeRing(i);
    this.ringMesh.instanceMatrix.needsUpdate = true;
    if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
  }

  private writeBody(store: Store, i: number, index: number, kind: 'block' | 'drop'): void {
    const o = i * STRIDE;
    const d = store.data;
    const live = d[o + LIFE] > 0;
    const t = live ? d[o + AGE] / d[o + LIFE] : 1;
    const size = live ? lerp(d[o + S0], d[o + S1], t) : 0;
    const spin = d[o + SPIN] + d[o + AGE] * 3;
    this.position.set(d[o + X], d[o + Y], d[o + Z]);
    this.euler.set(spin, spin * 0.7, spin * 0.4);
    this.quaternion.setFromEuler(this.euler);
    this.scale.set(size, size, size);
    this.matrix.compose(this.position, this.quaternion, this.scale);
    this.blockMesh.setMatrixAt(kind === 'block' ? index : this.blocks.cap + i, this.matrix);
    this.colour.setRGB(d[o + R], d[o + G], d[o + B]);
    this.blockMesh.setColorAt(kind === 'block' ? index : this.blocks.cap + i, this.colour);
  }

  private sprayDrop(random: () => number): void {
    const v = fountainVelocity(between(SPRAY_APEX_UNITS, random), between(SPRAY_REACH_UNITS, random), random() * Math.PI * 2, 40);
    this.sprays.add(this.vent.x, this.vent.y, this.vent.z, v.vx, v.vy, v.vz, between(SPRAY_LIFE_S, random), between(SPRAY_SIZE_UNITS, random), 0.6, 900, 0, ORANGE);
  }

  /** A spray drop is a box stretched along its velocity, so a fast drop reads as a streak, and it glows hottest at the vent. */
  private writeSpray(i: number): void {
    const o = i * STRIDE;
    const d = this.sprays.data;
    const live = d[o + LIFE] > 0;
    const t = live ? d[o + AGE] / d[o + LIFE] : 1;
    const vx = d[o + VX], vy = d[o + VY], vz = d[o + VZ];
    const speed = Math.hypot(vx, vy, vz);
    const thick = d[o + S0] * 0.6;
    const length = live ? d[o + S0] * (1 + Math.min(4, speed / 60)) : 0;
    this.position.set(d[o + X], d[o + Y], d[o + Z]);
    if (speed > 1e-3) this.quaternion.setFromUnitVectors(this.up, this.direction.set(vx / speed, vy / speed, vz / speed));
    this.scale.set(thick, length, thick);
    this.matrix.compose(this.position, this.quaternion, this.scale);
    const index = this.blocks.cap + this.drops.cap + i;
    this.blockMesh.setMatrixAt(index, this.matrix);
    const [r, g, b] = sprayRgb(t);
    const glow = 1 + 0.6 * (1 - Math.min(1, t));
    this.colour.setRGB(r * glow, g * glow, b * glow);
    this.blockMesh.setColorAt(index, this.colour);
  }

  private writeDome(i: number): void {
    const o = i * STRIDE;
    const d = this.domes.data;
    const live = d[o + LIFE] > 0;
    const share = live ? swellShare(d[o + AGE] * 1000, d[o + LIFE] * 1000) : 0;
    const radius = d[o + S0] * share;
    const life = live ? d[o + AGE] / d[o + LIFE] : 1;
    this.position.set(d[o + X], d[o + Y], d[o + Z]);
    this.quaternion.identity();
    this.scale.set(radius, radius * bubbleStretchShare(life), radius);
    this.matrix.compose(this.position, this.quaternion, this.scale);
    this.domeMesh.setMatrixAt(i, this.matrix);
    // Orange turning to a hotter orange as it swells, past 1 so it glows. The skin's own shades are in `bubbleGeometry`.
    const glow = bubbleGlow(life);
    const warm = clampUnit01(life) * BUBBLE_WARM_MAX;
    this.colour.setRGB(
      lerp(d[o + R], BRIGHT[0], warm) * glow,
      lerp(d[o + G], BRIGHT[1], warm) * glow,
      lerp(d[o + B], BRIGHT[2], warm) * glow,
    );
    this.domeMesh.setColorAt(i, this.colour);
  }

  private writeRing(i: number): void {
    const o = i * STRIDE;
    const d = this.rings.data;
    const live = d[o + LIFE] > 0;
    const t = live ? d[o + AGE] / d[o + LIFE] : 1;
    const radius = live ? lerp(d[o + S0], d[o + S1], t) : 0;
    this.position.set(d[o + X], d[o + Y], d[o + Z]);
    this.quaternion.identity();
    this.scale.set(radius, 1, radius);
    this.matrix.compose(this.position, this.quaternion, this.scale);
    this.ringMesh.setMatrixAt(i, this.matrix);
    const fade = live ? 1 - t : 0;
    this.colour.setRGB(d[o + R] * fade, d[o + G] * fade, d[o + B] * fade);
    this.ringMesh.setColorAt(i, this.colour);
  }

  private writeAir(): void {
    const d = this.air.data;
    const pos = this.airPositions.array as Float32Array;
    const sizes = this.airSizes.array as Float32Array;
    const alphas = this.airAlphas.array as Float32Array;
    const cols = this.airColours.array as Float32Array;
    for (let i = 0; i < this.air.cap; i++) {
      const o = i * STRIDE;
      const live = d[o + LIFE] > 0;
      const t = live ? d[o + AGE] / d[o + LIFE] : 1;
      pos[i * 3] = d[o + X]; pos[i * 3 + 1] = d[o + Y]; pos[i * 3 + 2] = d[o + Z];
      sizes[i] = live ? lerp(d[o + S0], d[o + S1], t) : 0;
      alphas[i] = live ? d[o + ALPHA] * fadeInOut(t) : 0;
      cols[i * 3] = d[o + R]; cols[i * 3 + 1] = d[o + G]; cols[i * 3 + 2] = d[o + B];
    }
    this.airPositions.needsUpdate = true;
    this.airSizes.needsUpdate = true;
    this.airAlphas.needsUpdate = true;
    this.airColours.needsUpdate = true;
  }

  /** Drops every particle at once (the volcano went out of range). */
  private clearAll(): void {
    this.blocks.clear();
    this.drops.clear();
    this.sprays.clear();
    this.domes.clear();
    this.rings.clear();
    this.air.clear();
    this.live = false;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of [this.blockMesh, this.domeMesh, this.ringMesh]) mesh.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.glow.removeFromParent();
  }
}

/** Fades a point in at its birth and out at its death, so a puff or an ember never pops. */
function fadeInOut(t: number): number {
  return Math.min(1, t * 8) * (1 - smoothStep(0.6, 1, t));
}

function smoothStep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

