import type { MapDef, WeatherMix } from '@calindra-strike/shared';
import * as THREE from 'three';
import { SnowView, WEATHER_FLAKE_SIZE_UNITS } from './snow.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import {
  DUST_STREAKS,
  EMBER_SPARKS,
  RAIN_BAND_UNITS,
  RAIN_STREAKS,
  dustHead,
  dustTail,
  emberPosition,
  fieldAround,
  rainHead,
  rainTail,
  seedSpecks,
  windDrift,
  type Field,
  type Point3,
} from './weather-motion.ts';
import type { Snowflake } from './snow-motion.ts';

// Tuning values: how many particles a full level draws at the top tier (the tier's share scales them).
const SNOW_FLAKES = 5000;
const RAIN_SEED = 4242;
const EMBER_SEED = 777;
const DUST_SEED = 9001;
const EMBER_SIZE_UNITS = 6;

/**
 * The particles of a map's weather: rain streaks, wind-blown dust, falling snow and rising embers, each drawn only while
 * its level in the mix is up. `share` (0..1) is the tier's budget, so a weaker tier draws fewer of each. Nothing is
 * allocated per frame: positions are written into buffers built once, and only the first `count` of them are drawn.
 */
export class WeatherView {
  readonly root = new THREE.Group();
  private readonly rainSpecks: Snowflake[];
  private readonly rain: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly rainPositions: THREE.BufferAttribute;
  private readonly dustSpecks: Snowflake[];
  private readonly dust: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly dustPositions: THREE.BufferAttribute;
  private readonly emberSpecks: Snowflake[];
  private readonly embers: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly emberPositions: THREE.BufferAttribute;
  private readonly snow: SnowView;
  private readonly field: Field = { left: 0, front: 0 };
  private readonly head: Point3 = { x: 0, y: 0, z: 0 };
  private readonly tail: Point3 = { x: 0, y: 0, z: 0 };
  private seconds = 0;
  /** The wind's lean so far, summed over time (see `windDrift`). */
  private drift = 0;

  constructor(readonly share: number, bounds: MapDef['bounds']) {
    const streaks = Math.round(RAIN_STREAKS * share);
    this.rainSpecks = seedSpecks(streaks, RAIN_SEED);
    this.rainPositions = new THREE.BufferAttribute(new Float32Array(streaks * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.rain = this.streaks(this.rainPositions, '#c9d6e8', 0.4);

    const dusts = Math.round(DUST_STREAKS * share);
    this.dustSpecks = seedSpecks(dusts, DUST_SEED);
    this.dustPositions = new THREE.BufferAttribute(new Float32Array(dusts * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.dust = this.streaks(this.dustPositions, '#c9a06a', 0.6);

    const sparks = Math.round(EMBER_SPARKS * share);
    this.emberSpecks = seedSpecks(sparks, EMBER_SEED);
    this.emberPositions = new THREE.BufferAttribute(new Float32Array(sparks * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const emberGeometry = new THREE.BufferGeometry();
    emberGeometry.setAttribute('position', this.emberPositions);
    emberGeometry.setDrawRange(0, 0);
    // Normal blending in a warm orange, not tone-mapped: additive light washes out to cream over the bright yard.
    this.embers = new THREE.Points(emberGeometry, new THREE.PointsMaterial({
      color: '#ff6a1f', size: EMBER_SIZE_UNITS, map: softSpriteTexture(), transparent: true, opacity: 0.9,
      depthWrite: false, toneMapped: false,
    }));
    this.embers.frustumCulled = false;

    this.snow = new SnowView({
      min: { x: bounds.minX, y: 0, z: bounds.minZ },
      max: { x: bounds.maxX, y: RAIN_BAND_UNITS, z: bounds.maxZ },
      flakes: Math.round(SNOW_FLAKES * share),
    }, WEATHER_FLAKE_SIZE_UNITS);
    this.root.add(this.rain, this.dust, this.embers, this.snow.mesh);
  }

  /** Two-point segments, one per streak, in a buffer built once; the draw range is the streaks in view. */
  private streaks(positions: THREE.BufferAttribute, color: string, opacity: number): THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', positions);
    geometry.setDrawRange(0, 0);
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    lines.frustumCulled = false;
    return lines;
  }

  update(dt: number, camera: Point3, mix: WeatherMix): void {
    this.seconds += dt;
    this.drift = windDrift(this.drift, mix.wind, dt);
    fieldAround(camera, this.field);
    this.updateRain(mix.rain, mix.wind);
    this.updateDust(mix.dust);
    this.updateEmbers(mix.embers);
    this.snow.update(dt, camera, mix.snow, mix.wind);
  }

  private updateRain(level: number, wind: number): void {
    const count = Math.round(this.rainSpecks.length * level);
    for (let i = 0; i < count; i++) {
      rainHead(this.rainSpecks[i], this.seconds, this.drift, this.field, this.head);
      rainTail(this.head, wind, this.tail);
      this.rainPositions.setXYZ(2 * i, this.head.x, this.head.y, this.head.z);
      this.rainPositions.setXYZ(2 * i + 1, this.tail.x, this.tail.y, this.tail.z);
    }
    this.rain.geometry.setDrawRange(0, 2 * count);
    if (count > 0) this.rainPositions.needsUpdate = true;
  }

  private updateDust(level: number): void {
    const count = Math.round(this.dustSpecks.length * level);
    for (let i = 0; i < count; i++) {
      dustHead(this.dustSpecks[i], this.seconds, this.field, this.head);
      dustTail(this.head, this.tail);
      this.dustPositions.setXYZ(2 * i, this.head.x, this.head.y, this.head.z);
      this.dustPositions.setXYZ(2 * i + 1, this.tail.x, this.tail.y, this.tail.z);
    }
    this.dust.geometry.setDrawRange(0, 2 * count);
    if (count > 0) this.dustPositions.needsUpdate = true;
  }

  private updateEmbers(level: number): void {
    const count = Math.round(this.emberSpecks.length * level);
    for (let i = 0; i < count; i++) {
      emberPosition(this.emberSpecks[i], this.seconds, this.field, this.head);
      this.emberPositions.setXYZ(i, this.head.x, this.head.y, this.head.z);
    }
    this.embers.geometry.setDrawRange(0, count);
    if (count > 0) this.emberPositions.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const lines of [this.rain, this.dust]) {
      lines.geometry.dispose();
      lines.material.dispose();
    }
    this.embers.geometry.dispose();
    this.embers.material.dispose();
    this.snow.dispose();
  }
}
