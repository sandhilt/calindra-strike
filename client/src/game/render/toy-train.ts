import { cycleRoll, TICK_MS, type MapProp } from '@calindra-strike/shared';
import * as THREE from 'three';
import { newPropMaterial, Parts } from './prop-parts.ts';
import type { PropGroup } from './props.ts';
import type { QualityProfile } from './quality.ts';

export type ToyTrain = Extract<MapProp, { kind: 'toyTrain' }>;
export interface TrainPose { x: number; y: number; z: number; yaw: number }

export const TRAIN_SPEED_UNITS_PER_SECOND = 30;
const CORNER_RADIUS_UNITS = 6;
export const TRAIN_ENGINE_OFFSET_UNITS = 19;
const CAR_OFFSETS_UNITS = [TRAIN_ENGINE_OFFSET_UNITS, -3, -23];
const RAIL_HEIGHT_ABOVE_TABLE_UNITS = 4.1;
const SMOKESTACK_X_UNITS = 6;
const SMOKESTACK_TOP_UNITS = 15;
const PUFF_LIFE_MS = 950;
const PUFF_RISE_UNITS = 8;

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

function lastEventMs(nowMs: number, periodMs: number, jitterMs: number, salt: number): number {
  const slot = Math.floor(nowMs / periodMs);
  const at = slot * periodMs + cycleRoll(slot + salt) * jitterMs;
  if (at <= nowMs) return at;
  return (slot - 1) * periodMs + cycleRoll(slot - 1 + salt) * jitterMs;
}

export const trainPuffAt = (serverMs: number): number => lastEventMs(serverMs, 9000, 3000, 0);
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
  const matrix = new THREE.Matrix4();
  object.add(rest, moving);

  let puffs: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>[] = [];
  const setQuality = (next: QualityProfile) => {
    rest.visible = !next.toyTrainMotion;
    moving.visible = next.toyTrainMotion;
    if (next.toyTrainMotion && !puffs.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
      const texture = smokeTexture();
      puffs = trains.map(() => {
        const puff = new THREE.Points(geometry, new THREE.PointsMaterial({
          map: texture, color: 0xdbe5ed, size: 3, transparent: true, depthWrite: false,
        }));
        puff.visible = false;
        object.add(puff);
        return puff;
      });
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
    const at = trainPuffAt(now);
    const life = (now - at) / PUFF_LIFE_MS;
    for (let i = 0; i < puffs.length; i++) {
      const puff = puffs[i];
      puff.visible = life < 1;
      if (!puff.visible) continue;
      trainPose(pose, trains[i], at, CAR_OFFSETS_UNITS[0]);
      puff.position.set(pose.x + SMOKESTACK_X_UNITS * Math.cos(pose.yaw),
        pose.y + SMOKESTACK_TOP_UNITS + life * PUFF_RISE_UNITS,
        pose.z - SMOKESTACK_X_UNITS * Math.sin(pose.yaw));
      puff.material.opacity = 0.55 * Math.sin(Math.PI * life);
      puff.material.size = 3 + 4 * life;
    }
  };
  setQuality(profile);
  update(0, 0);
  return { object, update, setQuality };
}
