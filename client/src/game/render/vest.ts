import * as THREE from 'three';
import { type KitBox, mergeKit } from './festive-kits.ts';

/** Coyote olive: apart from the dark chest plate, the team colours and every outfit. */
const PLATE = 0x6f6b3f;
const POUCH = 0x4a4a2a;
const STRAP = 0x333520;

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): KitBox => ({ w, h, d, x, y, z, color });

/**
 * The front face of the front plate. It stands just outside the soldier's chest plate and lime strip (z -9.4) and behind the beards and
 * scarves that hang over the chest (z -9.7 and further), so those lie over the vest.
 */
export const VEST_FRONT_Z = -9.6;

/**
 * The vest in the upper body's frame (y 0 at the hips, -z forward; torso 24 wide from y 3.5 to 24.5). The sides and shoulders of the
 * torso stay bare, so the player colour still shows. The straps stay under the backpack harness, which is worn over the vest.
 */
export const VEST_BOXES: readonly KitBox[] = [
  // Front plate and its three pouches, under the hands.
  box(19.8, 14, 2.6, 0, 13.2, VEST_FRONT_Z + 1.3, PLATE),
  ...[-6, 0, 6].map((x) => box(4.8, 4.6, 2, x, 8.7, VEST_FRONT_Z - 0.9, POUCH)),
  // Rear plate, round the built-in pack, so it reads from behind without reaching past the pack's back face.
  box(22.4, 12, 2.2, 0, 11.5, 8.2, PLATE),
  box(17.8, 8, 7.4, 0, 11, 10.1, POUCH),
  // Side straps with a magazine pouch each, below the arms.
  ...[-1, 1].flatMap((s) => [
    box(1.8, 6.4, 15.6, s * 12.7, 9.6, -0.2, STRAP),
    box(2.4, 5.4, 5.2, s * 13.6, 9.4, -1.4, POUCH),
  ]),
  // Shoulder straps: over the top and down to each plate.
  ...[-1, 1].flatMap((s) => [
    box(3.8, 1.1, 17.4, s * 6.9, 25.1, -0.1, STRAP),
    box(3.6, 5.4, 1.8, s * 6.9, 22.4, -8.2, STRAP),
    box(3.6, 7.4, 1.8, s * 6.9, 21.3, 8, STRAP),
  ]),
];

let geometry: THREE.BufferGeometry | null = null;

/** One vertex-coloured geometry for every vest in the match, built the first time somebody wears one: one draw call a figure. */
export function vestGeometry(): THREE.BufferGeometry {
  geometry ??= mergeKit('vest', VEST_BOXES);
  return geometry;
}

/** An outfit's chest decoration that would poke through the front plate. The vest covers it, as a vest covers a shirt. */
export function underVest(b: KitBox): boolean {
  return b.z - b.d / 2 < VEST_FRONT_Z && b.y >= 2 && b.y <= 20.5 && Math.abs(b.x) <= 10;
}
