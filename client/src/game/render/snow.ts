import type { SnowTheme, Vec3 } from '@calindra-strike/shared';
import * as THREE from 'three';
import { snowPosition, wrapSnow, type Snowflake } from './snow-motion.ts';
import { surfaceHeight, type RainReach } from './rain-wet.ts';
import { softSpriteTexture } from './soft-sprite.ts';

const FIELD_UNITS = 1120;
const FLAKE_SIZE_UNITS = 3;
const SNOW_COLOR = '#f5faff';
/** How far a flake leans sideways per second at full wind (tuning value, about 16 degrees at a storm's wind). */
const SNOW_LEAN_UNITS_PER_SECOND = 40;
export const WEATHER_FLAKE_SIZE_UNITS = 6;

export class SnowView {
  readonly mesh: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly flakes: Snowflake[];
  private readonly positions: THREE.BufferAttribute;
  private readonly position = { x: 0, y: 0, z: 0 };
  private readonly volume: SnowTheme;
  private readonly surface: RainReach | undefined;
  private seconds = 0;
  private lean = 0;

  /** `size` is the flake's point size in units; the map's own snow keeps the default. */
  constructor(volume: SnowTheme, size = FLAKE_SIZE_UNITS, surface?: RainReach) {
    this.volume = volume;
    this.surface = surface;
    let state = 12345;
    const sample = () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 0x100000000;
    };
    this.flakes = Array.from({ length: volume.flakes }, () => ({
      x: FIELD_UNITS * sample(),
      y: volume.min.y + (volume.max.y - volume.min.y) * sample(),
      z: FIELD_UNITS * sample(),
      pace: 0.65 + sample() * 0.7,
      phase: 2 * Math.PI * sample(),
    }));
    this.positions = new THREE.BufferAttribute(new Float32Array(volume.flakes * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setDrawRange(0, 0);
    const material = new THREE.PointsMaterial({
      color: volume.color ?? SNOW_COLOR, size, map: softSpriteTexture(), transparent: true, opacity: 0.8, depthWrite: false,
    });
    this.mesh = new THREE.Points(geometry, material);
    this.mesh.frustumCulled = false;
  }

  /**
   * `density` (0..1) is the share of the flakes drawn, so a light fall of snow draws fewer; the rest stay where they are.
   * `wind` (0..1) leans the whole fall sideways, summed over time so a change of wind never sweeps the flakes.
   */
  update(dt: number, camera: Vec3, density = 1, wind = 0): void {
    this.seconds += dt;
    this.lean += wind * dt * SNOW_LEAN_UNITS_PER_SECOND;
    const { min, max } = this.volume;
    const left = camera.x - FIELD_UNITS / 2;
    const front = camera.z - FIELD_UNITS / 2;
    const limit = Math.round(this.flakes.length * Math.min(1, Math.max(0, density)));
    let count = 0;
    if (left < max.x && left + FIELD_UNITS > min.x && front < max.z && front + FIELD_UNITS > min.z) {
      for (const flake of this.flakes) {
        if (count >= limit) break;
        snowPosition(flake, this.seconds, this.position);
        const x = wrapSnow(this.position.x + this.lean, left, FIELD_UNITS);
        const z = wrapSnow(this.position.z, front, FIELD_UNITS);
        if (x < min.x || x >= max.x || z < min.z || z >= max.z) continue;
        const y = wrapSnow(this.position.y, min.y, max.y - min.y);
        // A flake under a roof is not drawn: it has landed on the roof or it falls on the floor beside it.
        if (this.surface && y < surfaceHeight(this.surface, x, z)) continue;
        this.positions.setXYZ(count++, x, y, z);
      }
    }
    this.mesh.geometry.setDrawRange(0, count);
    if (count > 0) this.positions.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
