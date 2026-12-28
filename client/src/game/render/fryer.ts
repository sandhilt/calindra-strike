import * as THREE from 'three';
import type { MapProp } from '@calindra-strike/shared';
import {
  FRYER_BASKET_LOWERED_UNITS,
  FRYER_BUBBLES,
  WISPS_PER_VENT,
  fryBasketAt,
  fryCookFrame,
  fryHandSeed,
  fryerBubblePose,
  fryerFriesBrowning,
  fryerFriesScale,
  newFryCookFrame,
  wispPose,
  type FryBasketPose,
  type FryerBubblePose,
  type WispPose,
} from './prop-motion.ts';
import { newPropMaterial, Parts } from './prop-parts.ts';
import type { QualityProfile } from './quality.ts';

export type Fryer = Extract<MapProp, { kind: 'fryer' }>;

/**
 * Shape of the wire basket, in units. The vat's inner space is about 14.6 by 15.6, and the warmer cabinet over KFG's first
 * fryer ends 4 units from its centre, so the basket stays inside 3.8 units of its centre.
 */
const BASKET_SIDE_UNITS = 7.6;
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
/** Spreads the bubbles and the steam of each fryer apart so no two fryers bubble in step. */
const SEED_STEP = 0.6180339887;

/**
 * The wire basket as one merged geometry, with its bottom at y 0. Every wall, rail and post is inset from the outer
 * planes of the others and stops short of them, so no two faces lie in the same plane and flicker.
 */
function basketGeometry(): THREE.BufferGeometry {
  const parts = new Parts();
  const half = BASKET_SIDE_UNITS / 2;
  const slatHeight = BASKET_WALL_TOP_UNITS - 0.2 - 0.8;
  const slatY = 0.8 + slatHeight / 2;
  const slatInset = WIRE_UNITS * 0.9;
  const railY = BASKET_WALL_TOP_UNITS - WIRE_UNITS / 2;
  const railAt = half - WIRE_UNITS / 2;
  const railLength = BASKET_SIDE_UNITS - WIRE_UNITS * 2;
  parts.box(BASKET_SIDE_UNITS, 0.8, BASKET_SIDE_UNITS, BASKET_COLOR, { x: 0, y: 0.4, z: 0 });
  for (const side of [-1, 1]) {
    for (const at of [-BASKET_SIDE_UNITS * 0.33, 0, BASKET_SIDE_UNITS * 0.33]) {
      parts.box(WIRE_UNITS, slatHeight, WIRE_UNITS * 0.8, BASKET_COLOR, { x: at, y: slatY, z: side * (half - slatInset) });
      parts.box(WIRE_UNITS * 0.8, slatHeight, WIRE_UNITS, BASKET_COLOR, { x: side * (half - slatInset), y: slatY, z: at });
    }
    // The rails stop short of each other, so the corners do not share faces.
    parts.box(railLength, WIRE_UNITS, WIRE_UNITS, BASKET_COLOR, { x: 0, y: railY, z: side * railAt });
    parts.box(WIRE_UNITS, WIRE_UNITS, railLength, BASKET_COLOR, { x: side * railAt, y: railY, z: 0 });
    // The posts end where the handle bar starts, so no top face lies in the bar's plane.
    const postTop = BASKET_HANDLE_TOP_UNITS - WIRE_UNITS;
    parts.box(WIRE_UNITS, postTop - BASKET_WALL_TOP_UNITS, WIRE_UNITS, BASKET_COLOR, {
      x: side * BASKET_SIDE_UNITS * 0.45, y: (postTop + BASKET_WALL_TOP_UNITS) / 2, z: 0,
    });
  }
  parts.box(BASKET_SIDE_UNITS * 0.95, WIRE_UNITS, WIRE_UNITS, BASKET_COLOR, { x: 0, y: BASKET_HANDLE_TOP_UNITS - WIRE_UNITS / 2, z: 0 });
  handleParts(parts);
  return parts.merge() ?? new THREE.BufferGeometry();
}

/**
 * The handle: a bar from the basket's wall out to a black grip over the vat rim. It belongs to the basket, so on the high tier
 * it is part of the moving geometry; on the other tiers one static copy stands where the lowered basket would hold it.
 */
const HANDLE_ARM_COLOR = 0xaab1ba;
const HANDLE_GRIP_COLOR = 0x2b2b2b;
const HANDLE_ARM_WIDTH_UNITS = 2;
const HANDLE_ARM_HEIGHT_UNITS = 2;
const HANDLE_ARM_FROM_Z_UNITS = 3.5;
const HANDLE_ARM_TO_Z_UNITS = 18.5;
const HANDLE_GRIP_WIDTH_UNITS = 4;
const HANDLE_GRIP_HEIGHT_UNITS = 3;
const HANDLE_GRIP_FROM_Z_UNITS = 17.5;
const HANDLE_GRIP_TO_Z_UNITS = 24.5;
/** Height of the handle's middle above the basket bottom (units): the arm and grip overlap there. */
const HANDLE_MIDDLE_UNITS = 3;

/** The handle in basket-local units, its bottom at y 0 and its centre on the basket's centre. */
function handleParts(parts: Parts): void {
  const armLength = HANDLE_ARM_TO_Z_UNITS - HANDLE_ARM_FROM_Z_UNITS;
  parts.box(HANDLE_ARM_WIDTH_UNITS, HANDLE_ARM_HEIGHT_UNITS, armLength, HANDLE_ARM_COLOR, {
    x: 0, y: HANDLE_MIDDLE_UNITS, z: (HANDLE_ARM_FROM_Z_UNITS + HANDLE_ARM_TO_Z_UNITS) / 2,
  });
  parts.box(HANDLE_GRIP_WIDTH_UNITS, HANDLE_GRIP_HEIGHT_UNITS, HANDLE_GRIP_TO_Z_UNITS - HANDLE_GRIP_FROM_Z_UNITS, HANDLE_GRIP_COLOR, {
    x: 0, y: HANDLE_MIDDLE_UNITS, z: (HANDLE_GRIP_FROM_Z_UNITS + HANDLE_GRIP_TO_Z_UNITS) / 2,
  });
}

/** The static handle of the other tiers: the lowered basket's handle, at the vat, never moving. */
function staticHandleGeometry(): THREE.BufferGeometry {
  const parts = new Parts();
  handleParts(parts);
  return parts.merge() ?? new THREE.BufferGeometry();
}

/** The fries: a raw base and a few sticks of different heights and tilts, all inside the basket's walls (units). */
const FRIES_BASE_SIDE_UNITS = 5.6;
const FRIES_BASE_HEIGHT_UNITS = 1.2;
const FRIES_STICK_UNITS = 0.5;
/** Sticks as [x, z, height above the base, tilt in radians]. */
const FRIES_STICKS: readonly (readonly [number, number, number, number])[] = [
  [-1.6, -1.2, 3.2, 0.15], [0.4, -1.8, 4.2, -0.12], [1.8, 0.6, 2.4, 0.2], [-0.8, 1.4, 4.6, -0.1],
  [1.2, -0.2, 3.6, 0.08], [-2.0, 0.2, 2.6, -0.2], [0.2, 2.0, 3.0, 0.12],
];
/** Colour of the fries as they brown: raw pale yellow, golden in the oil, dark when they come out. */
const FRIES_PALE = new THREE.Color(0xf6dc8a);
const FRIES_GOLDEN = new THREE.Color(0xe8b23c);
const FRIES_DARK = new THREE.Color(0xa8601a);

/** The fries as one merged geometry in white: the instance colour tints them as they brown. */
function friesGeometry(): THREE.BufferGeometry {
  const parts = new Parts();
  const baseTop = 0.8 + FRIES_BASE_HEIGHT_UNITS;
  parts.box(FRIES_BASE_SIDE_UNITS, FRIES_BASE_HEIGHT_UNITS, FRIES_BASE_SIDE_UNITS, 0xffffff, { x: 0, y: 0.8 + FRIES_BASE_HEIGHT_UNITS / 2, z: 0 });
  for (const [x, z, height, tilt] of FRIES_STICKS) {
    parts.box(FRIES_STICK_UNITS, height, FRIES_STICK_UNITS, 0xffffff, {
      x, y: baseTop - 0.1 + height / 2, z, rot: [tilt, 0, tilt * 0.5],
    });
  }
  return parts.merge() ?? new THREE.BufferGeometry();
}

/** The browning colour for a share 0 (raw) to 1 (dark), golden at the middle. */
function friesColor(out: THREE.Color, browning: number): THREE.Color {
  return browning < 0.5
    ? out.copy(FRIES_PALE).lerp(FRIES_GOLDEN, browning * 2)
    : out.copy(FRIES_GOLDEN).lerp(FRIES_DARK, browning * 2 - 1);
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

/** The clock the whole scene shares (props.ts), so a fry cook's hand and its basket move in step. */
export interface FryerClock {
  readonly seconds: number;
}

/** The side of the cook's hand that works a basket, or null for a basket nobody holds. */
function handSideOf(fryer: Fryer): 1 | -1 | null {
  if (fryer.hand === undefined) return null;
  return fryer.hand === 'right' ? 1 : -1;
}

/** The offset (x, z) of a fryer's frame turned by its yaw into the world (units), as `makeRotationY` turns it. */
function turnedOffset(out: { x: number; z: number }, yaw: number, x: number, z: number): { x: number; z: number } {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  out.x = x * c + z * s;
  out.z = -x * s + z * c;
  return out;
}

interface FryerMotion {
  readonly object: THREE.Group;
  update(): void;
  dispose(): void;
}

/**
 * The moving parts of every fryer: one instanced basket (and its fries), one Points for the bubbles and one for the steam.
 * A basket moves only in the hands of its fry cook; the others rest on the grate, bubbling.
 */
function createFryerMotion(items: readonly Fryer[], softBlob: () => THREE.Texture, clock: FryerClock): FryerMotion {
  const count = items.length;
  const texture = softBlob();
  const basketGeo = basketGeometry();
  const basketMaterial = newPropMaterial();
  const basket = new THREE.InstancedMesh(basketGeo, basketMaterial, count);
  basket.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  basket.frustumCulled = false;
  const friesGeo = friesGeometry();
  const friesMaterial = newPropMaterial();
  const fries = new THREE.InstancedMesh(friesGeo, friesMaterial, count);
  fries.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fries.frustumCulled = false;
  const friesTint = new THREE.Color();
  const bubbles = pointsOf(count * FRYER_BUBBLES, BUBBLE_COLOR, BUBBLE_SIZE_UNITS, texture);
  const steam = pointsOf(count * WISPS_PER_VENT, STEAM_COLOR, STEAM_SIZE_UNITS, texture);
  const object = new THREE.Group();
  object.add(basket, fries, bubbles, steam);

  const transform = new THREE.Object3D();
  const frame = newFryCookFrame();
  const basketPose: FryBasketPose = { x: 0, lift: FRYER_BASKET_LOWERED_UNITS, z: 0 };
  const offset = { x: 0, z: 0 };
  const bubblePose: FryerBubblePose = { dx: 0, dz: 0, rise: 0, alpha: 0 };
  const wisp: WispPose = { out: 0, down: 0, side: 0, alpha: 0 };
  const bubblePositions = bubbles.geometry.getAttribute('position') as THREE.BufferAttribute;
  const bubbleColors = bubbles.geometry.getAttribute('color') as THREE.BufferAttribute;
  const steamPositions = steam.geometry.getAttribute('position') as THREE.BufferAttribute;
  const steamColors = steam.geometry.getAttribute('color') as THREE.BufferAttribute;

  function update(): void {
    const seconds = clock.seconds;
    for (let i = 0; i < count; i++) {
      const fryer = items[i];
      const side = handSideOf(fryer);
      const seed = (i * SEED_STEP) % 1;
      let immersion = 1;
      let fryScale = 1;
      let browning = 0.5;
      basketPose.x = 0;
      basketPose.z = 0;
      basketPose.lift = FRYER_BASKET_LOWERED_UNITS;
      if (side !== null) {
        const handSeed = fryHandSeed(side);
        fryCookFrame(frame, side, seconds, handSeed);
        fryBasketAt(basketPose, side, frame.basket);
        immersion = 1 - frame.lift;
        fryScale = fryerFriesScale(seconds, handSeed);
        browning = fryerFriesBrowning(seconds, handSeed);
      }
      turnedOffset(offset, fryer.yaw, basketPose.x, basketPose.z);
      transform.position.set(fryer.x + offset.x, fryer.y + basketPose.lift, fryer.z + offset.z);
      transform.rotation.set(0, fryer.yaw, 0);
      transform.scale.setScalar(1);
      transform.updateMatrix();
      basket.setMatrixAt(i, transform.matrix);
      transform.scale.setScalar(fryScale);
      transform.updateMatrix();
      fries.setMatrixAt(i, transform.matrix);
      fries.setColorAt(i, friesColor(friesTint, browning));

      const oilY = fryer.y + OIL_ABOVE_VAT_UNITS;
      for (let j = 0; j < FRYER_BUBBLES; j++) {
        fryerBubblePose(bubblePose, j, seconds, seed);
        const k = i * FRYER_BUBBLES + j;
        turnedOffset(offset, fryer.yaw, bubblePose.dx, bubblePose.dz);
        bubblePositions.setXYZ(k, fryer.x + offset.x, oilY + bubblePose.rise, fryer.z + offset.z);
        bubbleColors.setW(k, bubblePose.alpha * immersion);
      }
      for (let j = 0; j < WISPS_PER_VENT; j++) {
        wispPose(wisp, j, seconds, seed);
        const k = i * WISPS_PER_VENT + j;
        turnedOffset(offset, fryer.yaw, wisp.side, 0);
        steamPositions.setXYZ(k, fryer.x + offset.x, oilY + STEAM_START_UNITS + wisp.out * 0.6, fryer.z + offset.z);
        steamColors.setW(k, wisp.alpha * STEAM_ALPHA_SHARE * immersion);
      }
    }
    basket.instanceMatrix.needsUpdate = true;
    fries.instanceMatrix.needsUpdate = true;
    if (fries.instanceColor) fries.instanceColor.needsUpdate = true;
    bubblePositions.needsUpdate = true;
    bubbleColors.needsUpdate = true;
    steamPositions.needsUpdate = true;
    steamColors.needsUpdate = true;
  }

  update();
  return {
    object,
    update,
    dispose() {
      object.removeFromParent();
      basketGeo.dispose();
      basket.dispose();
      basketMaterial.dispose();
      friesGeo.dispose();
      fries.dispose();
      friesMaterial.dispose();
      for (const points of [bubbles, steam]) {
        points.geometry.dispose();
        points.material.dispose();
      }
      texture.dispose();
    },
  };
}

/** One static handle per fryer, at the grate's place: the basket rests there and the fry cook's hand, when there is one, holds it. */
function createStaticHandles(items: readonly Fryer[]): THREE.InstancedMesh {
  const geometry = staticHandleGeometry();
  const handles = new THREE.InstancedMesh(geometry, newPropMaterial(), items.length);
  const transform = new THREE.Object3D();
  items.forEach((fryer, i) => {
    transform.position.set(fryer.x, fryer.y + FRYER_BASKET_LOWERED_UNITS, fryer.z);
    transform.rotation.set(0, fryer.yaw, 0);
    transform.updateMatrix();
    handles.setMatrixAt(i, transform.matrix);
  });
  handles.frustumCulled = false;
  return handles;
}

export interface FryerGroup {
  readonly object: THREE.Group;
  update(): void;
  setQuality(profile: QualityProfile): void;
}

/**
 * The fryers' motion, built only where `QualityProfile.fryerMotion` is on and dropped when the tier turns it off mid match.
 * Off, the fryers keep one static handle each, so every tier shows the handle.
 */
export function buildFryers(items: readonly Fryer[], profile: QualityProfile, softBlob: () => THREE.Texture, clock: FryerClock): FryerGroup {
  const object = new THREE.Group();
  let motion: FryerMotion | null = null;
  let handles: THREE.InstancedMesh | null = null;
  function setQuality(next: QualityProfile): void {
    if (next.fryerMotion && !motion && items.length > 0) {
      handles?.removeFromParent();
      if (handles) {
        handles.geometry.dispose();
        (handles.material as THREE.Material).dispose();
        handles.dispose();
      }
      handles = null;
      motion = createFryerMotion(items, softBlob, clock);
      object.add(motion.object);
    } else if (!next.fryerMotion && motion) {
      motion.dispose();
      motion = null;
    }
    if (!motion && !handles && items.length > 0) {
      handles = createStaticHandles(items);
      object.add(handles);
    }
  }
  setQuality(profile);
  return {
    object,
    update: () => motion?.update(),
    setQuality,
  };
}
