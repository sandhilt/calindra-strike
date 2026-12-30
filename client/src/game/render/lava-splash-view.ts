import * as THREE from 'three';
import { SPLASH_LIFT_UNITS, moltenRgb, splashDrops, splashGlowShare, type Vec3 } from '../lava-splash.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import { LIFE_GRAVITY_UNITS } from './volcano-life.ts';

/** Most drops and glows alive at once (tuning values). A full splash is 14 drops, so this holds about 35 splashes at once. */
const DROP_CAP = 480;
const GLOW_CAP = 24;
const DROP_SIZE_UNITS = 7;
const GLOW_SIZE_UNITS = 44;
/** The flood's sheet is transparent too: the splashes draw after it, or it would cover them. */
const RENDER_ORDER = 8;
/** Where a drop that has landed waits for its slot to be reused, out of sight (units). */
const PARKED_Y = -1e5;
/** The glow is molten orange; it adds its light, so it fades to nothing as it goes out. */
const GLOW_RGB = [1, 0.6, 0.22] as const;

/**
 * Lava splashes: the molten drops a round throws off a pool or the flood, arcing up and cooling from yellow to dark red as they
 * fall, and a short glow where it went in. Two point clouds written in place from fixed pools, so nothing is allocated per
 * frame. Built only where `QualityProfile.lavaSplash` is above zero, with the tier's share of the drops; on performance the
 * caller draws the cheap sparks of `Effects.moltenSparks` instead.
 */
export class LavaSplashes {
  readonly root = new THREE.Group();
  private readonly share: number;
  private readonly random: () => number;
  private readonly dropPos = new Float32Array(DROP_CAP * 3);
  private readonly dropVel = new Float32Array(DROP_CAP * 3);
  private readonly dropAge = new Float32Array(DROP_CAP);
  private readonly dropLife = new Float32Array(DROP_CAP);
  private readonly dropRgb = new Float32Array(DROP_CAP * 3);
  private readonly glowPos = new Float32Array(GLOW_CAP * 3);
  private readonly glowAge = new Float32Array(GLOW_CAP);
  private readonly glowLive = new Uint8Array(GLOW_CAP);
  private readonly glowRgb = new Float32Array(GLOW_CAP * 3);
  private readonly dropGeo = new THREE.BufferGeometry();
  private readonly glowGeo = new THREE.BufferGeometry();
  private readonly sprite = softSpriteTexture();
  private readonly dropMat: THREE.PointsMaterial;
  private readonly glowMat: THREE.PointsMaterial;
  private dropCursor = 0;
  private glowCursor = 0;

  constructor(share: number, random: () => number = Math.random) {
    this.share = Math.min(1, Math.max(0, share));
    this.random = random;
    this.dropPos.fill(PARKED_Y);
    this.dropGeo.setAttribute('position', new THREE.BufferAttribute(this.dropPos, 3));
    this.dropGeo.setAttribute('color', new THREE.BufferAttribute(this.dropRgb, 3));
    this.glowGeo.setAttribute('position', new THREE.BufferAttribute(this.glowPos, 3));
    this.glowGeo.setAttribute('color', new THREE.BufferAttribute(this.glowRgb, 3));
    this.dropMat = new THREE.PointsMaterial({ size: DROP_SIZE_UNITS, map: this.sprite, alphaTest: 0.35, vertexColors: true, transparent: true, depthWrite: false });
    this.glowMat = new THREE.PointsMaterial({ size: GLOW_SIZE_UNITS, sizeAttenuation: true, map: this.sprite, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const drops = new THREE.Points(this.dropGeo, this.dropMat);
    const glows = new THREE.Points(this.glowGeo, this.glowMat);
    drops.renderOrder = RENDER_ORDER;
    glows.renderOrder = RENDER_ORDER;
    drops.frustumCulled = false;
    glows.frustumCulled = false;
    this.root.add(drops, glows);
  }

  /** A round went into the lava at `at`: its drops are thrown up and its glow lights where it went in. */
  splash(at: Vec3): void {
    const y = at.y + SPLASH_LIFT_UNITS;
    for (const drop of splashDrops(this.share, this.random)) {
      const i = this.dropCursor;
      this.dropCursor = (this.dropCursor + 1) % DROP_CAP;
      const o = i * 3;
      this.dropPos[o] = at.x;
      this.dropPos[o + 1] = y;
      this.dropPos[o + 2] = at.z;
      this.dropVel[o] = drop.vx;
      this.dropVel[o + 1] = drop.vy;
      this.dropVel[o + 2] = drop.vz;
      this.dropAge[i] = 0;
      this.dropLife[i] = drop.life;
      moltenRgb(0, this.dropRgb, o);
    }
    const g = this.glowCursor;
    this.glowCursor = (this.glowCursor + 1) % GLOW_CAP;
    this.glowPos[g * 3] = at.x;
    this.glowPos[g * 3 + 1] = y;
    this.glowPos[g * 3 + 2] = at.z;
    this.glowAge[g] = 0;
    this.glowLive[g] = 1;
    this.glowRgb.set(GLOW_RGB, g * 3);
  }

  /** Moves the drops under gravity and lights the glows; a drop that has landed is parked until its slot is reused. */
  update(dt: number): void {
    for (let i = 0; i < DROP_CAP; i++) {
      const life = this.dropLife[i];
      if (life <= 0) continue;
      const age = this.dropAge[i] + dt;
      const o = i * 3;
      if (age >= life) {
        this.dropLife[i] = 0;
        this.dropPos[o + 1] = PARKED_Y;
        continue;
      }
      this.dropAge[i] = age;
      this.dropVel[o + 1] -= LIFE_GRAVITY_UNITS * dt;
      this.dropPos[o] += this.dropVel[o] * dt;
      this.dropPos[o + 1] += this.dropVel[o + 1] * dt;
      this.dropPos[o + 2] += this.dropVel[o + 2] * dt;
      moltenRgb(age / life, this.dropRgb, o);
    }
    for (let g = 0; g < GLOW_CAP; g++) {
      if (this.glowLive[g] === 0) continue;
      const age = this.glowAge[g] + dt;
      const o = g * 3;
      const share = splashGlowShare(age);
      if (share <= 0) {
        this.glowLive[g] = 0;
        this.glowRgb[o] = 0;
        this.glowRgb[o + 1] = 0;
        this.glowRgb[o + 2] = 0;
        continue;
      }
      this.glowAge[g] = age;
      this.glowRgb[o] = GLOW_RGB[0] * share;
      this.glowRgb[o + 1] = GLOW_RGB[1] * share;
      this.glowRgb[o + 2] = GLOW_RGB[2] * share;
    }
    this.dropGeo.attributes.position.needsUpdate = true;
    this.dropGeo.attributes.color.needsUpdate = true;
    this.glowGeo.attributes.position.needsUpdate = true;
    this.glowGeo.attributes.color.needsUpdate = true;
  }

  clear(): void {
    this.dropLife.fill(0);
    this.dropPos.fill(PARKED_Y);
    this.glowLive.fill(0);
    this.glowRgb.fill(0);
    this.dropGeo.attributes.position.needsUpdate = true;
    this.glowGeo.attributes.color.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.dropGeo.dispose();
    this.glowGeo.dispose();
    this.dropMat.dispose();
    this.glowMat.dispose();
    this.sprite.dispose();
  }
}
