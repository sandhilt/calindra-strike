import * as THREE from 'three';
import type { MapProp } from '@calindra-strike/shared';
import {
  FRYER_BUBBLES,
  WISPS_PER_VENT,
  fryerBasketPose,
  fryerBubblePose,
  wispPose,
  type FryerBasketPose,
  type FryerBubblePose,
  type WispPose,
} from './prop-motion.ts';
import { newPropMaterial, Parts } from './prop-parts.ts';
import type { QualityProfile } from './quality.ts';

export type Fryer = Extract<MapProp, { kind: 'fryer' }>;

/** Shape of the wire basket, in units (the vat's inner space is about 16 by 16). */
const BASKET_SIDE_UNITS = 11.4;
const BASKET_WALL_TOP_UNITS = 10;
const BASKET_HANDLE_TOP_UNITS = 12.8;
const WIRE_UNITS = 0.5;
const BASKET_COLOR = 0xb9bec6;
const BUBBLE_COLOR = 0xfff3cf;
const BUBBLE_SIZE_UNITS = 2.4;
const STEAM_COLOR = 0xdfe6ec;
const STEAM_SIZE_UNITS = 8;
/** Steam is drawn a little stronger than the vent vapour, so it still reads from the far side of the food court (tuning value). */
const STEAM_ALPHA_SHARE = 1.8;
/** The oil plate of the vat is one unit thick, so its surface lies one unit above the vat top. */
const OIL_ABOVE_VAT_UNITS = 1;
/** Steam starts this far above the oil. */
const STEAM_START_UNITS = 2;
/** Spreads the fryers' cycles apart so they never dip in step. */
const SEED_STEP = 0.6180339887;

/**
 * The wire basket as one merged geometry, with its bottom at y 0. The walls stop short of the top rail and the slats
 * stop short of the rail's top, so no two faces lie in the same plane and flicker.
 */
function basketGeometry(): THREE.BufferGeometry {
  const parts = new Parts();
  const half = BASKET_SIDE_UNITS / 2;
  const slatTop = BASKET_WALL_TOP_UNITS - 0.2;
  const slatHeight = slatTop - 0.8;
  const slatY = 0.8 + slatHeight / 2;
  const railY = BASKET_WALL_TOP_UNITS - WIRE_UNITS / 2;
  parts.box(BASKET_SIDE_UNITS, 0.8, BASKET_SIDE_UNITS, BASKET_COLOR, { x: 0, y: 0.4, z: 0 });
  for (const side of [-1, 1]) {
    for (const at of [-3.8, 0, 3.8]) {
      parts.box(WIRE_UNITS, slatHeight, WIRE_UNITS * 0.8, BASKET_COLOR, { x: at, y: slatY, z: side * half });
      parts.box(WIRE_UNITS * 0.8, slatHeight, WIRE_UNITS, BASKET_COLOR, { x: side * half, y: slatY, z: at });
    }
    // The rails stop short of each other, so the corners do not share faces.
    parts.box(BASKET_SIDE_UNITS - WIRE_UNITS * 2, WIRE_UNITS, WIRE_UNITS, BASKET_COLOR, { x: 0, y: railY, z: side * half });
    parts.box(WIRE_UNITS, WIRE_UNITS, BASKET_SIDE_UNITS - WIRE_UNITS * 2, BASKET_COLOR, { x: side * half, y: railY, z: 0 });
    parts.box(WIRE_UNITS, BASKET_HANDLE_TOP_UNITS - BASKET_WALL_TOP_UNITS, WIRE_UNITS, BASKET_COLOR, {
      x: side * 5.2, y: (BASKET_HANDLE_TOP_UNITS + BASKET_WALL_TOP_UNITS) / 2, z: 0,
    });
  }
  parts.box(10.9, WIRE_UNITS, WIRE_UNITS, BASKET_COLOR, { x: 0, y: BASKET_HANDLE_TOP_UNITS - WIRE_UNITS / 2, z: 0 });
  return parts.merge() ?? new THREE.BufferGeometry();
}

/** Points with a colour and alpha per vertex, so each bubble or wisp fades on its own. */
function pointsOf(count: number, color: number, size: number, map: THREE.Texture): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  const colors = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
  colors.setUsage(THREE.DynamicDrawUsage);
  const rgb = new THREE.Color(color);
  for (let i = 0; i < count; i++) colors.setXYZW(i, rgb.r, rgb.g, rgb.b, 0);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', colors);
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    size, map, vertexColors: true, transparent: true, depthWrite: false,
  }));
  points.frustumCulled = false;
  return points;
}

interface FryerMotion {
  readonly object: THREE.Group;
  update(dt: number): void;
  dispose(): void;
}

/** The moving parts of every fryer: one instanced basket, one Points for the bubbles and one for the steam. */
function createFryerMotion(items: readonly Fryer[], softBlob: () => THREE.Texture): FryerMotion {
  const count = items.length;
  const texture = softBlob();
  const basketGeo = basketGeometry();
  const basketMaterial = newPropMaterial();
  const basket = new THREE.InstancedMesh(basketGeo, basketMaterial, count);
  basket.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  basket.frustumCulled = false;
  const bubbles = pointsOf(count * FRYER_BUBBLES, BUBBLE_COLOR, BUBBLE_SIZE_UNITS, texture);
  const steam = pointsOf(count * WISPS_PER_VENT, STEAM_COLOR, STEAM_SIZE_UNITS, texture);
  const object = new THREE.Group();
  object.add(basket, bubbles, steam);

  const transform = new THREE.Object3D();
  const basketPose: FryerBasketPose = { lift: 0, shakeX: 0, shakeZ: 0 };
  const bubblePose: FryerBubblePose = { dx: 0, dz: 0, rise: 0, alpha: 0 };
  const wisp: WispPose = { out: 0, down: 0, side: 0, alpha: 0 };
  const bubblePositions = bubbles.geometry.getAttribute('position') as THREE.BufferAttribute;
  const bubbleColors = bubbles.geometry.getAttribute('color') as THREE.BufferAttribute;
  const steamPositions = steam.geometry.getAttribute('position') as THREE.BufferAttribute;
  const steamColors = steam.geometry.getAttribute('color') as THREE.BufferAttribute;
  let seconds = 0;

  function update(dt: number): void {
    seconds += dt;
    for (let i = 0; i < count; i++) {
      const fryer = items[i];
      const seed = (i * SEED_STEP) % 1;
      fryerBasketPose(basketPose, seconds, seed);
      transform.position.set(fryer.x + basketPose.shakeX, fryer.y + basketPose.lift, fryer.z + basketPose.shakeZ);
      transform.updateMatrix();
      basket.setMatrixAt(i, transform.matrix);

      const oilY = fryer.y + OIL_ABOVE_VAT_UNITS;
      for (let j = 0; j < FRYER_BUBBLES; j++) {
        fryerBubblePose(bubblePose, j, seconds, seed);
        const k = i * FRYER_BUBBLES + j;
        bubblePositions.setXYZ(k, fryer.x + bubblePose.dx, oilY + bubblePose.rise, fryer.z + bubblePose.dz);
        bubbleColors.setW(k, bubblePose.alpha);
      }
      for (let j = 0; j < WISPS_PER_VENT; j++) {
        wispPose(wisp, j, seconds, seed);
        const k = i * WISPS_PER_VENT + j;
        steamPositions.setXYZ(k, fryer.x + wisp.side, oilY + STEAM_START_UNITS + wisp.out * 0.6, fryer.z);
        steamColors.setW(k, wisp.alpha * STEAM_ALPHA_SHARE);
      }
    }
    basket.instanceMatrix.needsUpdate = true;
    bubblePositions.needsUpdate = true;
    bubbleColors.needsUpdate = true;
    steamPositions.needsUpdate = true;
    steamColors.needsUpdate = true;
  }

  update(0);
  return {
    object,
    update,
    dispose() {
      object.removeFromParent();
      basketGeo.dispose();
      basket.dispose();
      basketMaterial.dispose();
      for (const points of [bubbles, steam]) {
        points.geometry.dispose();
        points.material.dispose();
      }
      texture.dispose();
    },
  };
}

export interface FryerGroup {
  readonly object: THREE.Group;
  update(dt: number): void;
  setQuality(profile: QualityProfile): void;
}

/** The fryers' motion, built only where `QualityProfile.fryerMotion` is on and dropped when the tier turns it off mid match. */
export function buildFryers(items: readonly Fryer[], profile: QualityProfile, softBlob: () => THREE.Texture): FryerGroup {
  const object = new THREE.Group();
  let motion: FryerMotion | null = null;
  function setQuality(next: QualityProfile): void {
    if (next.fryerMotion && !motion && items.length > 0) {
      motion = createFryerMotion(items, softBlob);
      object.add(motion.object);
    } else if (!next.fryerMotion && motion) {
      motion.dispose();
      motion = null;
    }
  }
  setQuality(profile);
  return {
    object,
    update: (dt) => motion?.update(dt),
    setQuality,
  };
}
