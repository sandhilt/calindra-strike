import * as THREE from 'three';
import { Parts } from './prop-parts.ts';

/** One box of a kit, centred at (x, y, z) in the avatar's head frame: y up from the neck, -z the way the face looks (units). */
export interface KitBox {
  readonly w: number;
  readonly h: number;
  readonly d: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: number;
  readonly rot?: readonly [number, number, number];
}

export interface FestiveKit {
  readonly id: 'santa' | 'elf' | 'reindeer';
  readonly boxes: readonly KitBox[];
}

const RED = 0xc32038;
const WHITE = 0xf2f8ff;
const GREEN = 0x1f8a3f;
const GOLD = 0xffcc59;
const BROWN = 0x7a4a26;
const NOSE_RED = 0xe0202a;

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, rot?: readonly [number, number, number]): KitBox =>
  ({ w, h, d, x, y, z, color, rot });

/** The helmet cap tops out at y 15, the visor spans y 5.5 to 10.5 on the face at z -7.4, and the chest plate starts under y -5. */
const HELMET_TOP = 15;

/** A scarf round the neck, its end hanging over the chest plate. */
function scarf(band: number, stripe: number): KitBox[] {
  return [
    box(11.4, 3, 11.4, 0, 0.3, 0, band),
    box(11.8, 0.9, 11.8, 0, 0.3, 0, stripe),
    box(3.6, 9, 1.4, 4.2, -5, -9.9, band),
    box(3.8, 0.9, 1.5, 4.2, -5, -9.9, stripe),
  ];
}

/** A pointed hat of stacked boxes whose tip droops back, on a band over the helmet. */
function hat(band: number, cloth: number, tip: number): KitBox[] {
  return [
    box(16.4, 3, 16.4, 0, HELMET_TOP + 1.5, 0, band),
    box(13, 4, 13, 0, HELMET_TOP + 5, 0.3, cloth),
    box(10, 4, 10, 0, HELMET_TOP + 9, 1.8, cloth),
    box(7, 4, 7, 0, HELMET_TOP + 12.5, 4, cloth),
    box(5, 5, 5, 0, HELMET_TOP + 11, 8.6, tip),
  ];
}

function antler(side: 1 | -1): KitBox[] {
  const x = 4.6 * side;
  return [
    box(2, 9, 2, x, HELMET_TOP + 4.5, 0, BROWN),
    box(7, 1.8, 1.8, x + 3.2 * side, HELMET_TOP + 6.5, 0, BROWN, [0, 0, 0.5 * side]),
    box(1.8, 5, 1.8, x + 6 * side, HELMET_TOP + 9.5, 0, BROWN),
    box(1.8, 4, 1.8, x + 1 * side, HELMET_TOP + 11, 0, BROWN),
  ];
}

/** Santa wears the beard that the visor leaves bare, whiskers at the sides and a tuft over the chest. */
export const FESTIVE_KITS: readonly FestiveKit[] = [
  {
    id: 'santa',
    boxes: [
      ...hat(WHITE, RED, WHITE),
      box(14.8, 5, 3, 0, 2.4, -7.2, WHITE),
      box(2, 8, 8, 7.8, 5, -2, WHITE),
      box(2, 8, 8, -7.8, 5, -2, WHITE),
      box(8, 7, 3, 0, -3.5, -8, WHITE),
    ],
  },
  {
    id: 'elf',
    boxes: [
      ...hat(RED, GREEN, GOLD),
      ...scarf(RED, WHITE),
    ],
  },
  {
    id: 'reindeer',
    boxes: [
      ...antler(1),
      ...antler(-1),
      box(3, 3, 3, 0, 3.8, -8.6, NOSE_RED),
      ...scarf(GREEN, WHITE),
    ],
  },
];

/** A stable pick from a player's name, so everyone sees the same kit on the same player. FNV-1a, 32 bits. */
export function festiveKitFor(name: string): FestiveKit {
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) hash = Math.imul(hash ^ name.charCodeAt(i), 0x01000193) >>> 0;
  return FESTIVE_KITS[hash % FESTIVE_KITS.length];
}

/** Merges kit boxes into one vertex-coloured geometry. A kit with no boxes is a bug, so it throws. */
export function mergeKit(label: string, boxes: readonly KitBox[]): THREE.BufferGeometry {
  const parts = new Parts();
  for (const b of boxes) parts.box(b.w, b.h, b.d, b.color, { x: b.x, y: b.y, z: b.z, rot: b.rot });
  const geometry = parts.merge();
  if (!geometry) throw new Error(`${label} has no boxes`);
  return geometry;
}

const geometries = new Map<FestiveKit['id'], THREE.BufferGeometry>();

/** One vertex-coloured geometry per kit, built once and shared by every avatar that wears it, so a kit costs one draw call. */
export function festiveGeometry(kit: FestiveKit): THREE.BufferGeometry {
  const cached = geometries.get(kit.id);
  if (cached) return cached;
  const geometry = mergeKit(`festive kit ${kit.id}`, kit.boxes);
  geometries.set(kit.id, geometry);
  return geometry;
}
