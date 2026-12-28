import { cycleRoll, TICK_MS, type MapProp } from '@calindra-strike/shared';
import * as THREE from 'three';
import { newPropMaterial, Parts } from './prop-parts.ts';
import type { PropGroup } from './props.ts';
import type { QualityProfile } from './quality.ts';

export type ToyTrain = Extract<MapProp, { kind: 'toyTrain' }>;
export interface TrainPose { x: number; y: number; z: number; yaw: number }

export const TRAIN_SPEED_UNITS_PER_SECOND = 30;
/** Wide enough for the inner rail to bend too, and to leave the straight that runs through the tunnel. */
const CORNER_RADIUS_UNITS = 14;
export const TRAIN_ENGINE_OFFSET_UNITS = 19;
const CAR_OFFSETS_UNITS = [TRAIN_ENGINE_OFFSET_UNITS, -3, -23];
const RAIL_HEIGHT_ABOVE_TABLE_UNITS = 4.1;
/** Cross-section of the track, across the centreline (outwards positive) and up from the train's base (units). */
const TRACK_BANDS = [
  { from: -5.5, to: 5.5, bottom: 2, top: 3, color: 0x4a3a2c },
  { from: -4.5, to: -3.5, bottom: 3, top: 4, color: 0xb9c0c7 },
  { from: 3.5, to: 4.5, bottom: 3, top: 4, color: 0xb9c0c7 },
] as const;
const TRACK_CORNER_SEGMENTS = 8;
/** Wooden sleepers about this far apart, lying in the bed and under the rails (units). */
const SLEEPER_PITCH_UNITS = 5.5;
const SLEEPER = { along: 2, across: 10, height: 0.4, color: 0x9a6b43 } as const;
const SMOKESTACK_X_UNITS = 6;
const SMOKESTACK_TOP_UNITS = 15;
/** A puff leaves the stack about every 2.5 s (1.5 to 3.5 s apart), lives 2.2 s and rises 12 units; the pool holds the ones in flight. */
const PUFF_PERIOD_MS = 2500;
const PUFF_JITTER_MS = 1000;
const PUFF_LIFE_MS = 2200;
const PUFF_RISE_UNITS = 12;
const PUFFS_IN_FLIGHT = Math.ceil((PUFF_LIFE_MS + PUFF_JITTER_MS) / PUFF_PERIOD_MS) + 1;

export function trainLoopUnits(train: ToyTrain): number {
  const r = CORNER_RADIUS_UNITS;
  return 4 * (train.halfX + train.halfZ - 2 * r) + 2 * Math.PI * r;
}

/** Distance along the centreline, starting at the middle of the near rail towards local +X. */
export function trainPose(out: TrainPose, train: ToyTrain, serverMs: number, offsetUnits: number): void {
  const r = CORNER_RADIUS_UNITS;
  const long = train.halfX - r;
  const short = train.halfZ - r;
  const arc = Math.PI * r / 2;
  const length = trainLoopUnits(train);
  const half = length / 2;
  const distance = (long + offsetUnits + serverMs * TRAIN_SPEED_UNITS_PER_SECOND / 1000) % length;
  let s = distance < 0 ? distance + length : distance;
  const sign = s < half ? 1 : -1;
  if (sign < 0) s -= half;
  let x: number;
  let z: number;
  let yaw: number;
  if (s < 2 * long) {
    x = s - long;
    z = train.halfZ;
    yaw = 0;
  } else if ((s -= 2 * long) < arc) {
    yaw = s / r;
    x = long + r * Math.sin(yaw);
    z = short + r * Math.cos(yaw);
  } else if ((s -= arc) < 2 * short) {
    x = train.halfX;
    z = short - s;
    yaw = Math.PI / 2;
  } else {
    yaw = Math.PI / 2 + (s - 2 * short) / r;
    x = long + r * Math.sin(yaw);
    z = -short + r * Math.cos(yaw);
  }
  const cos = Math.cos(train.yaw) * sign;
  const sin = Math.sin(train.yaw) * sign;
  out.x = train.x + x * cos + z * sin;
  out.y = train.y + RAIL_HEIGHT_ABOVE_TABLE_UNITS;
  out.z = train.z - x * sin + z * cos;
  out.yaw = train.yaw + yaw + (sign < 0 ? Math.PI : 0);
}

/** The closed centreline the train drives, sampled at the ends of the straights and along the corners. */
export function trackLoop(train: ToyTrain): TrainPose[] {
  const r = CORNER_RADIUS_UNITS;
  const arc = Math.PI * r / 2;
  const points: TrainPose[] = [];
  // Distance 0 of the loop is the start of the near straight, half a straight before the resting point of `trainPose`.
  let start = -(train.halfX - r);
  for (const straight of [train.halfX - r, train.halfZ - r, train.halfX - r, train.halfZ - r]) {
    start += 2 * straight;
    for (let i = 0; i <= TRACK_CORNER_SEGMENTS; i++) {
      const pose: TrainPose = { x: 0, y: 0, z: 0, yaw: 0 };
      trainPose(pose, train, 0, start + arc * i / TRACK_CORNER_SEGMENTS);
      points.push(pose);
    }
    start += arc;
  }
  return points;
}

/** One band of the track swept round the whole loop: its top and both sides, with no ends to leave open. */
function bandGeometry(loop: readonly TrainPose[], baseY: number, band: (typeof TRACK_BANDS)[number]): THREE.BufferGeometry {
  const corners = loop.map((p) => {
    const point = (across: number, up: number) => [p.x + across * Math.sin(p.yaw), baseY + up, p.z + across * Math.cos(p.yaw)] as const;
    return {
      innerTop: point(band.from, band.top), outerTop: point(band.to, band.top),
      innerBottom: point(band.from, band.bottom), outerBottom: point(band.to, band.bottom),
    };
  });
  const positions: number[] = [];
  const quad = (a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]) => positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  corners.forEach((here, i) => {
    const next = corners[(i + 1) % corners.length];
    quad(here.outerTop, next.outerTop, next.innerTop, here.innerTop);
    quad(here.outerBottom, next.outerBottom, next.outerTop, here.outerTop);
    quad(next.innerBottom, here.innerBottom, here.innerTop, next.innerTop);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function addTrack(parts: Parts, train: ToyTrain): void {
  const loop = trackLoop(train);
  for (const band of TRACK_BANDS) parts.add(bandGeometry(loop, train.y, band), band.color, { x: 0, y: 0, z: 0 });
  const length = trainLoopUnits(train);
  const count = Math.round(length / SLEEPER_PITCH_UNITS);
  const pose: TrainPose = { x: 0, y: 0, z: 0, yaw: 0 };
  for (let i = 0; i < count; i++) {
    trainPose(pose, train, 0, length * i / count);
    parts.at(pose.x, train.y + TRACK_BANDS[0].top, pose.z, pose.yaw);
    parts.box(SLEEPER.along, SLEEPER.height, SLEEPER.across, SLEEPER.color, { x: 0, y: SLEEPER.height / 2, z: 0 });
  }
}

function lastEventMs(nowMs: number, periodMs: number, jitterMs: number, salt: number): number {
  const slot = Math.floor(nowMs / periodMs);
  const at = slot * periodMs + cycleRoll(slot + salt) * jitterMs;
  if (at <= nowMs) return at;
  return (slot - 1) * periodMs + cycleRoll(slot - 1 + salt) * jitterMs;
}

/** When the `back`th latest puff (0 is the newest) left the stack, as of `serverMs`. */
export function trainPuffAt(serverMs: number, back = 0): number {
  const emitted = (slot: number) => slot * PUFF_PERIOD_MS + cycleRoll(slot) * PUFF_JITTER_MS;
  let slot = Math.floor(serverMs / PUFF_PERIOD_MS);
  if (emitted(slot) > serverMs) slot--;
  return emitted(slot - back);
}
export const trainHornAt = (serverMs: number): number => lastEventMs(serverMs, 35000, 10000, 761);

function addCar(parts: Parts, engine: boolean): void {
  parts.box(16, 3, 9, 0x282828, { x: 0, y: 1.5, z: 0 });
  parts.box(16, 7, 9, engine ? 0xe4002b : 0x1f6fd1, { x: 0, y: 6.5, z: 0 });
  if (!engine) return;
  parts.box(7, 5, 9, 0xe4002b, { x: -5, y: 12.5, z: 0 });
  parts.box(3, 5, 3, 0x282828, { x: SMOKESTACK_X_UNITS, y: 12.5, z: 0 });
}

export function buildToyTrains(
  trains: readonly ToyTrain[], profile: QualityProfile, smokeTexture: () => THREE.Texture,
): PropGroup | null {
  if (!trains.length) return null;
  const object = new THREE.Group();
  const pose: TrainPose = { x: 0, y: 0, z: 0, yaw: 0 };
  const parts = new Parts();
  const engine = new Parts();
  const car = new Parts();
  addCar(engine, true);
  addCar(car, false);
  const engineGeometry = engine.merge();
  const carGeometry = car.merge();
  if (!engineGeometry || !carGeometry) return null;
  const material = newPropMaterial();
  const moving = new THREE.Group();
  const engines = new THREE.InstancedMesh(engineGeometry, material, trains.length);
  const cars = new THREE.InstancedMesh(carGeometry, material, trains.length * 2);
  engines.frustumCulled = false;
  cars.frustumCulled = false;
  moving.add(engines, cars);
  const slots = trains.flatMap((train, n) => CAR_OFFSETS_UNITS.map((offset, i) => {
    trainPose(pose, train, 0, offset);
    parts.at(pose.x, pose.y, pose.z, pose.yaw);
    addCar(parts, i === 0);
    return { train, offset, mesh: i === 0 ? engines : cars, instance: i === 0 ? n : n * 2 + i - 1 };
  }));
  const rest = new THREE.Mesh(parts.merge() ?? undefined, material);
  for (const train of trains) addTrack(parts.at(0, 0, 0), train);
  const track = new THREE.Mesh(parts.merge() ?? undefined, material);
  const matrix = new THREE.Matrix4();
  object.add(rest, moving, track);

  let puffs: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>[] = [];
  const setQuality = (next: QualityProfile) => {
    rest.visible = !next.toyTrainMotion;
    moving.visible = next.toyTrainMotion;
    if (next.toyTrainMotion && !puffs.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
      const texture = smokeTexture();
      puffs = trains.flatMap(() => Array.from({ length: PUFFS_IN_FLIGHT }, () => {
        const puff = new THREE.Points(geometry, new THREE.PointsMaterial({
          map: texture, color: 0xdbe5ed, size: 4, transparent: true, depthWrite: false,
        }));
        puff.visible = false;
        object.add(puff);
        return puff;
      }));
    } else if (!next.toyTrainMotion && puffs.length) {
      puffs[0].geometry.dispose();
      puffs[0].material.map?.dispose();
      for (const puff of puffs) {
        puff.removeFromParent();
        puff.material.dispose();
      }
      puffs = [];
    }
  };

  const update = (_dt: number, serverTick: number) => {
    if (!moving.visible) return;
    const now = serverTick * TICK_MS;
    for (let i = 0; i < slots.length; i++) {
      const { train, offset, mesh, instance } = slots[i];
      trainPose(pose, train, now, offset);
      mesh.setMatrixAt(instance, matrix.makeRotationY(pose.yaw).setPosition(pose.x, pose.y, pose.z));
    }
    engines.instanceMatrix.needsUpdate = true;
    cars.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < puffs.length; i++) {
      const puff = puffs[i];
      const at = trainPuffAt(now, i % PUFFS_IN_FLIGHT);
      const life = (now - at) / PUFF_LIFE_MS;
      puff.visible = life < 1;
      if (!puff.visible) continue;
      trainPose(pose, trains[Math.floor(i / PUFFS_IN_FLIGHT)], at, CAR_OFFSETS_UNITS[0]);
      puff.position.set(pose.x + SMOKESTACK_X_UNITS * Math.cos(pose.yaw),
        pose.y + SMOKESTACK_TOP_UNITS + life * PUFF_RISE_UNITS,
        pose.z - SMOKESTACK_X_UNITS * Math.sin(pose.yaw));
      puff.material.opacity = 0.6 * Math.sin(Math.PI * life);
      puff.material.size = 4 + 7 * life;
    }
  };
  setQuality(profile);
  update(0, 0);
  return { object, update, setQuality };
}
