import { denseFogShare, surfaceHeight, type RainReach, type Vec3, type WeatherMix } from '@calindra-strike/shared';
import * as THREE from 'three';
import { clamp01, createPuffTexture, hash01 } from './base-hazard-shared.ts';
import { wrapSnow } from './snow-motion.ts';

/** Preview count of drifting outdoor fog banks at full quality (tuning value). */
export const FOG_BANK_COUNT = 34;
/** Half-width of the square around the viewer where banks drift, in world units (preview walk radius). */
export const FOG_BANK_RANGE_UNITS = 620;
/** Cameras at or below this height are underground, so fog banks never show (preview threshold). */
export const FOG_BANK_UNDERGROUND_Y = -20;
/** Maximum surface height considered open outdoor ground for a fog bank centre (excludes roofs and crawl vents). */
export const FOG_BANK_OUTDOOR_MAX_SURFACE_Y = 1;
const FOG_BANK_BASE_Y = 18;
const FOG_BANK_HEIGHT_SPREAD_UNITS = 46;
const FOG_BANK_WIDTH_UNITS = 420;
const FOG_BANK_HEIGHT_UNITS = 120;
const FOG_BANK_BASE_SPEED = 14;
const FOG_BANK_SPEED_STEP = 7;
const FOG_BANK_EASE_PER_SECOND = 0.7;
const FOG_BANK_VISIBILITY_FLOOR = 0.02;
const FOG_BANK_PEAK_OPACITY = 0.3;
const FOG_BANK_FADE_START_UNITS = 90;
const FOG_BANK_FADE_SPAN_UNITS = 160;
const FOG_BANK_TINT_MIX = 0.6;
const FOG_BANK_BASE_COLOR = 0x7d8a90;

/** Fog-bank strength (0..1): only dense fog without dust or snow (excludes sandstorms and blizzards). */
export function fogBankTarget(mix: Pick<WeatherMix, 'fog' | 'dust' | 'snow'>): number {
  return clamp01(denseFogShare(mix.fog) * (1 - clamp01(mix.dust)) * (1 - clamp01(mix.snow)));
}

/** Bank opacity fades smoothly near the viewer so walking through a bank never flashes a hard sprite plane. */
export function fogBankOpacity(level: number, distanceUnits: number): number {
  return clamp01(level) * FOG_BANK_PEAK_OPACITY * clamp01((distanceUnits - FOG_BANK_FADE_START_UNITS) / FOG_BANK_FADE_SPAN_UNITS);
}

/** True when no roof, duct or crawl vent stands over `(x, z)`. */
export function isOutdoorPoint(reach: RainReach, x: number, z: number): boolean {
  return surfaceHeight(reach, x, z) <= FOG_BANK_OUTDOOR_MAX_SURFACE_Y;
}

/** True when the camera is above ground and not sheltered beneath a roof or vent. */
export function isViewerOutdoors(reach: RainReach, camera: Vec3): boolean {
  return camera.y > FOG_BANK_UNDERGROUND_Y && camera.y + 2 >= surfaceHeight(reach, camera.x, camera.z);
}

interface FogBank {
  readonly sprite: THREE.Sprite;
  readonly material: THREE.SpriteMaterial;
  readonly baseX: number;
  readonly baseZ: number;
  readonly y: number;
  readonly speed: number;
  drift: number;
}

/**
 * Slow soft fog banks drifting outdoors on the Base Militar in the fog climate.
 * Never rendered inside buildings or underground, never allocates per frame, and builds nothing when `share <= 0`.
 */
export class FogBanksView {
  readonly group = new THREE.Group();
  readonly share: number;
  private readonly reach: RainReach;
  private readonly banks: FogBank[] = [];
  private readonly puffTexture: THREE.DataTexture | null;
  private readonly baseColor = new THREE.Color(FOG_BANK_BASE_COLOR);
  private readonly fogColor = new THREE.Color(FOG_BANK_BASE_COLOR);
  private readonly tintColor = new THREE.Color(FOG_BANK_BASE_COLOR);
  private level = 0;
  private started = false;
  private disposed = false;

  constructor(reach: RainReach, share: number) {
    this.group.name = 'base-fog-banks';
    this.reach = reach;
    this.share = Math.max(0, Math.min(1, share));
    const count = Math.round(FOG_BANK_COUNT * this.share);
    if (count === 0) {
      this.puffTexture = null;
      return;
    }
    this.puffTexture = createPuffTexture();
    const span = FOG_BANK_RANGE_UNITS * 2;
    for (let i = 0; i < count; i++) {
      const material = new THREE.SpriteMaterial({
        map: this.puffTexture,
        color: FOG_BANK_BASE_COLOR,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      });
      const sprite = new THREE.Sprite(material);
      sprite.name = `base-fog-bank-${i}`;
      sprite.visible = false;
      const scale = 0.8 + ((i * 0.6180339887498949) % 1) * 0.7;
      sprite.scale.set(FOG_BANK_WIDTH_UNITS * scale, FOG_BANK_HEIGHT_UNITS * scale, 1);
      this.group.add(sprite);
      this.banks.push({
        sprite,
        material,
        baseX: (hash01(i, 11) * 2 - 1) * FOG_BANK_RANGE_UNITS,
        baseZ: (hash01(i, 23) * 2 - 1) * FOG_BANK_RANGE_UNITS,
        y: FOG_BANK_BASE_Y + hash01(i, 37) * FOG_BANK_HEIGHT_SPREAD_UNITS,
        speed: FOG_BANK_BASE_SPEED + (i % 5) * FOG_BANK_SPEED_STEP,
        drift: hash01(i, 53) * span,
      });
    }
  }

  /** Tints the banks from the current look's fog colour so they darken naturally at night. */
  setFogColor(color: THREE.Color): void {
    this.fogColor.copy(color);
    this.tintColor.copy(this.baseColor).lerp(this.fogColor, FOG_BANK_TINT_MIX);
    for (const bank of this.banks) bank.material.color.copy(this.tintColor);
  }

  /** Current eased density (0..1), exposed for tests. */
  get density(): number {
    return this.level;
  }

  update(dt: number, camera: Vec3, mix: WeatherMix): void {
    if (this.disposed || this.banks.length === 0) return;
    const target = fogBankTarget(mix);
    if (!this.started) {
      // Settle on the first weather frame so late joins and paused explorer stills start at the right density.
      this.level = target;
      this.started = true;
    } else {
      this.level += (target - this.level) * Math.min(1, Math.max(0, dt) * FOG_BANK_EASE_PER_SECOND);
    }

    const active = this.level > FOG_BANK_VISIBILITY_FLOOR && isViewerOutdoors(this.reach, camera);
    if (!active) {
      for (const bank of this.banks) bank.sprite.visible = false;
      return;
    }

    const span = FOG_BANK_RANGE_UNITS * 2;
    const minX = camera.x - FOG_BANK_RANGE_UNITS;
    const minZ = camera.z - FOG_BANK_RANGE_UNITS;
    for (const bank of this.banks) {
      bank.drift += Math.max(0, dt) * bank.speed;
      const x = wrapSnow(bank.baseX + bank.drift, minX, span);
      const z = wrapSnow(bank.baseZ, minZ, span);
      if (!isOutdoorPoint(this.reach, x, z)) {
        bank.sprite.visible = false;
        continue;
      }
      bank.sprite.visible = true;
      bank.sprite.position.set(x, bank.y, z);
      const distance = Math.hypot(x - camera.x, z - camera.z);
      bank.material.opacity = fogBankOpacity(this.level, distance);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const bank of this.banks) {
      bank.sprite.removeFromParent();
      bank.material.dispose();
    }
    this.banks.length = 0;
    this.puffTexture?.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
