import type { MapDef, WeatherMix } from '@calindra-strike/shared';
import * as THREE from 'three';
import { SnowView, WEATHER_FLAKE_SIZE_UNITS } from './snow.ts';
import { clearOfSurface, type RainReach } from './rain-wet.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import {
  DUST_MOTE,
  DUST_MOTES,
  DUST_WISP,
  DUST_WISPS,
  EMBER_SPARKS,
  RAIN_BAND_UNITS,
  RAIN_STREAKS,
  dustGust,
  dustPosition,
  emberPosition,
  fieldAround,
  rainHead,
  rainTail,
  seedSpecks,
  windDrift,
  type DustLayer,
  type Field,
  type Point3,
} from './weather-motion.ts';
import type { Snowflake } from './snow-motion.ts';

// Tuning values: how many particles a full level draws at the top tier (the tier's share scales them).
const SNOW_FLAKES = 5000;
const RAIN_SEED = 4242;
const EMBER_SEED = 777;
const EMBER_SIZE_UNITS = 6;
// Dust: motes are small and dense, wisps are big and faint. The opacities are the full-gale peaks (the level and the gust scale them).
const DUST_MOTE_SIZE_UNITS = 6;
const DUST_WISP_SIZE_UNITS = 70;
const DUST_MOTE_OPACITY = 0.6;
const DUST_WISP_OPACITY = 0.22;
const DUST_MOTE_SEED = 9001;
const DUST_WISP_SEED = 9002;

/** One layer of blown dust: its seeded specks, the point cloud that draws them and the peak opacity. */
interface DustCloud {
  readonly layer: DustLayer;
  readonly specks: Snowflake[];
  readonly positions: THREE.BufferAttribute;
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  readonly opacity: number;
}

/**
 * The particles of a map's weather: rain streaks, wind-blown dust (soft motes and wisps), falling snow and rising embers, each drawn only while
 * its level in the mix is up. `share` (0..1) is the tier's budget, so a weaker tier draws fewer of each. Nothing is
 * allocated per frame: positions are written into buffers built once, and only the first `count` of them are drawn.
 */
export class WeatherView {
  readonly root = new THREE.Group();
  private readonly rainSpecks: Snowflake[];
  private readonly rain: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly rainPositions: THREE.BufferAttribute;
  private readonly dust: readonly DustCloud[];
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

  /** `surface` is where rain and snow stop: the streaks end on a roof and the flakes do not fall beneath one. */
  constructor(readonly share: number, bounds: MapDef['bounds'], private readonly surface: RainReach) {
    const streaks = Math.round(RAIN_STREAKS * share);
    this.rainSpecks = seedSpecks(streaks, RAIN_SEED);
    this.rainPositions = new THREE.BufferAttribute(new Float32Array(streaks * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.rain = this.streaks(this.rainPositions, '#c9d6e8', 0.4);

    this.dust = [
      this.dustCloud(DUST_MOTE, Math.round(DUST_MOTES * share), DUST_MOTE_SEED, '#d9b987', DUST_MOTE_SIZE_UNITS, DUST_MOTE_OPACITY),
      this.dustCloud(DUST_WISP, Math.round(DUST_WISPS * share), DUST_WISP_SEED, '#c9a77a', DUST_WISP_SIZE_UNITS, DUST_WISP_OPACITY),
    ];

    const sparks = Math.round(EMBER_SPARKS * share);
    this.emberSpecks = seedSpecks(sparks, EMBER_SEED);
    this.emberPositions = new THREE.BufferAttribute(new Float32Array(sparks * 3), 3).setUsage(THREE.DynamicDrawUsage);
    // Normal blending in a warm orange: additive light washes out to cream over the bright yard.
    this.embers = this.softPoints(this.emberPositions, '#ff6a1f', EMBER_SIZE_UNITS, 0.9);

    this.snow = new SnowView({
      min: { x: bounds.minX, y: 0, z: bounds.minZ },
      max: { x: bounds.maxX, y: RAIN_BAND_UNITS, z: bounds.maxZ },
      flakes: Math.round(SNOW_FLAKES * share),
    }, WEATHER_FLAKE_SIZE_UNITS, surface);
    this.root.add(this.rain, ...this.dust.map(({ points }) => points), this.embers, this.snow.mesh);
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

  /** Round soft points in a buffer built once, not tone-mapped; the draw range is the points in view. */
  private softPoints(positions: THREE.BufferAttribute, color: string, size: number, opacity: number): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', positions);
    geometry.setDrawRange(0, 0);
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      color, size, map: softSpriteTexture(), transparent: true, opacity, depthWrite: false, toneMapped: false,
    }));
    points.frustumCulled = false;
    return points;
  }

  private dustCloud(layer: DustLayer, count: number, seed: number, color: string, size: number, opacity: number): DustCloud {
    const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    return { layer, specks: seedSpecks(count, seed), positions, points: this.softPoints(positions, color, size, opacity), opacity };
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
      // A streak stops on the roof under its head or under its tail, so the tail cannot poke through one.
      this.head.y = clearOfSurface(this.surface, this.head.x, this.head.y, this.head.z);
      this.tail.y = clearOfSurface(this.surface, this.tail.x, this.tail.y, this.tail.z);
      this.rainPositions.setXYZ(2 * i, this.head.x, this.head.y, this.head.z);
      this.rainPositions.setXYZ(2 * i + 1, this.tail.x, this.tail.y, this.tail.z);
    }
    this.rain.geometry.setDrawRange(0, 2 * count);
    if (count > 0) this.rainPositions.needsUpdate = true;
  }

  /** Dust fades in with the level (so a gale that is rising or dying thickens and thins, never pops) and swells with each gust. */
  private updateDust(level: number): void {
    const gust = dustGust(this.seconds);
    for (const cloud of this.dust) {
      const count = Math.round(cloud.specks.length * level);
      for (let i = 0; i < count; i++) {
        dustPosition(cloud.specks[i], this.seconds, cloud.layer, this.field, this.head);
        cloud.positions.setXYZ(i, this.head.x, this.head.y, this.head.z);
      }
      cloud.points.geometry.setDrawRange(0, count);
      cloud.points.material.opacity = cloud.opacity * level * gust;
      if (count > 0) cloud.positions.needsUpdate = true;
    }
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
    this.rain.geometry.dispose();
    this.rain.material.dispose();
    for (const points of [this.embers, ...this.dust.map((cloud) => cloud.points)]) {
      points.geometry.dispose();
      points.material.dispose();
    }
    this.snow.dispose();
  }
}
