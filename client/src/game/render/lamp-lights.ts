import * as THREE from 'three';
import type { BaseLampDef, Box, Vec3 } from '@calindra-strike/shared';
import type { LampRgb } from './base-scenery.ts';

// Tuning values: the lamps add depth nearby without replacing the base's dark ambient look.
const REACH_UNITS = 320;
/** Lamps stand about 320 units apart, so a lamp is lit from farther than its light reaches: the viewer sees its pool ahead. */
const SELECT_UNITS = 900;
const SAME_LEVEL_UNITS = 150;
const SELECT_SECONDS = 0.3;
const FADE_PER_SECOND = 5;
/**
 * Only the high tier has these lights, so they must not show players better than the other tiers do: at night 4 raises a
 * figure's contrast by 12% at most, 8 by up to 30% and 16 by up to 55%.
 */
const LIGHT_INTENSITY = 4;
/** A soft falloff: a steeper one burns a white spot into corridor walls 50 units away before it lights the floor. */
const LIGHT_DECAY = 0.5;

/** A segment from the lamp to the eye crosses a solid map box before reaching the eye. */
function blocked(box: Box, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  if (!box.solid) return false;
  let entry = 0;
  let exit = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  if (Math.abs(dx) < 0.00001) {
    if (ax < box.min.x || ax > box.max.x) return false;
  } else {
    const near = (box.min.x - ax) / dx;
    const far = (box.max.x - ax) / dx;
    entry = Math.max(entry, Math.min(near, far));
    exit = Math.min(exit, Math.max(near, far));
    if (entry > exit) return false;
  }
  if (Math.abs(dy) < 0.00001) {
    if (ay < box.min.y || ay > box.max.y) return false;
  } else {
    const near = (box.min.y - ay) / dy;
    const far = (box.max.y - ay) / dy;
    entry = Math.max(entry, Math.min(near, far));
    exit = Math.min(exit, Math.max(near, far));
    if (entry > exit) return false;
  }
  if (Math.abs(dz) < 0.00001) {
    if (az < box.min.z || az > box.max.z) return false;
  } else {
    const near = (box.min.z - az) / dz;
    const far = (box.max.z - az) / dz;
    entry = Math.max(entry, Math.min(near, far));
    exit = Math.min(exit, Math.max(near, far));
    if (entry > exit) return false;
  }
  return entry < 0.995 && exit > 0.005;
}

function floorIndex(floors: readonly { y: number }[], height: number): number {
  for (let i = floors.length - 1; i >= 0; i--) if (height >= floors[i].y) return i;
  return -1;
}

/** Fixed shader light count; only intensity, colour and position change while playing. */
export class LampLights {
  readonly group = new THREE.Group();
  private readonly lamps: readonly BaseLampDef[];
  private readonly boxes: readonly Box[];
  private readonly floors: readonly { y: number }[];
  private readonly lights: THREE.PointLight[] = [];
  private readonly active: Int32Array;
  private readonly wanted: Int32Array;
  private readonly best: Int32Array;
  private readonly bestDistance: Float32Array;
  private readonly colors: Float32Array;
  private readonly levels: Float32Array;
  private selectIn = 0;

  constructor(
    lamps: readonly BaseLampDef[],
    boxes: readonly Box[],
    count: number,
    floors: readonly { y: number }[] = [],
  ) {
    this.group.name = 'scenery-lamp-lights';
    this.lamps = lamps;
    this.boxes = boxes;
    this.floors = floors;
    this.active = new Int32Array(count).fill(-1);
    this.wanted = new Int32Array(count).fill(-1);
    this.best = new Int32Array(count).fill(-1);
    this.bestDistance = new Float32Array(count);
    this.colors = new Float32Array(lamps.length * 3);
    this.levels = new Float32Array(lamps.length);
    for (let i = 0; i < count; i++) {
      const light = new THREE.PointLight(0xffffff, 0, REACH_UNITS, LIGHT_DECAY);
      light.castShadow = false;
      this.lights.push(light);
      this.group.add(light);
    }
  }

  setState(index: number, rgb: LampRgb): void {
    const offset = index * 3;
    this.colors[offset] = rgb.r;
    this.colors[offset + 1] = rgb.g;
    this.colors[offset + 2] = rgb.b;
    this.levels[index] = rgb.halo;
  }

  private choose(eye: Vec3): void {
    this.best.fill(-1);
    this.bestDistance.fill(Infinity);
    const maxDistance = SELECT_UNITS * SELECT_UNITS;
    const eyeFloor = floorIndex(this.floors, eye.y - 20);
    for (let i = 0; i < this.lamps.length; i++) {
      const lamp = this.lamps[i];
      const ly = lamp.y - (lamp.fixture === 'bulkhead' ? 2 : 8);
      if (Math.abs(ly - eye.y) > SAME_LEVEL_UNITS) continue;
      if (this.floors.length > 0 && floorIndex(this.floors, ly - 10) !== eyeFloor) continue;
      const dx = lamp.x - eye.x;
      const dy = ly - eye.y;
      const dz = lamp.z - eye.z;
      const distance = dx * dx + dy * dy + dz * dz;
      if (distance >= maxDistance || distance >= this.bestDistance[this.bestDistance.length - 1]) continue;
      let clear = true;
      for (const box of this.boxes) {
        if (blocked(box, lamp.x, ly, lamp.z, eye.x, eye.y, eye.z)) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      for (let slot = 0; slot < this.best.length; slot++) {
        if (distance >= this.bestDistance[slot]) continue;
        for (let shift = this.best.length - 1; shift > slot; shift--) {
          this.best[shift] = this.best[shift - 1];
          this.bestDistance[shift] = this.bestDistance[shift - 1];
        }
        this.best[slot] = i;
        this.bestDistance[slot] = distance;
        break;
      }
    }

    // Keep a light in its old slot while it is still selected, avoiding pointless fades on camera motion.
    this.wanted.fill(-1);
    for (let slot = 0; slot < this.active.length; slot++) {
      for (let rank = 0; rank < this.best.length; rank++) {
        if (this.active[slot] !== this.best[rank] || this.active[slot] < 0) continue;
        this.wanted[slot] = this.active[slot];
        this.best[rank] = -1;
        break;
      }
    }
    for (let rank = 0; rank < this.best.length; rank++) {
      const candidate = this.best[rank];
      if (candidate < 0) continue;
      for (let slot = 0; slot < this.wanted.length; slot++) {
        if (this.wanted[slot] >= 0) continue;
        this.wanted[slot] = candidate;
        break;
      }
    }
  }

  update(dt: number, eye: Vec3): void {
    this.selectIn -= dt;
    if (this.selectIn <= 0) {
      this.choose(eye);
      this.selectIn = SELECT_SECONDS;
    }
    const step = Math.min(1, Math.max(0, dt) * FADE_PER_SECOND);
    for (let slot = 0; slot < this.lights.length; slot++) {
      const light = this.lights[slot];
      let index = this.active[slot];
      const wanted = this.wanted[slot];
      if (index !== wanted) {
        light.intensity += (0 - light.intensity) * step;
        if (light.intensity > 0.02) continue;
        this.active[slot] = wanted;
        index = wanted;
      }
      if (index < 0) {
        light.intensity = 0;
        continue;
      }
      const lamp = this.lamps[index];
      const offset = index * 3;
      light.position.set(lamp.x, lamp.y - (lamp.fixture === 'bulkhead' ? 2 : 8), lamp.z);
      light.color.setRGB(this.colors[offset], this.colors[offset + 1], this.colors[offset + 2]);
      light.intensity += (LIGHT_INTENSITY * this.levels[index] - light.intensity) * step;
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.clear();
    this.lights.length = 0;
  }
}
