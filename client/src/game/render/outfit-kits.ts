import * as THREE from 'three';
import { OUTFITS, type OutfitId, type OutfitKey } from '@calindra-strike/shared';
import { type KitBox, mergeKit } from './festive-kits.ts';

/** A player's outfit as boxes: the head kit sits on the helmet, the torso kit on the chest and pack. Look only, no hitbox changes. */
export interface OutfitKit {
  readonly key: Exclude<OutfitKey, 'none'>;
  readonly head: readonly KitBox[];
  readonly torso: readonly KitBox[];
  /** The dark parts of the body (belt, chest plate, pack) in this outfit's colour. */
  readonly trim: string;
  readonly pants: string;
  readonly boots: string;
}

/** The two merged meshes of an outfit: one for the head group, one for the torso group. */
export interface OutfitGeometry {
  readonly head: THREE.BufferGeometry;
  readonly torso: THREE.BufferGeometry;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, rot?: readonly [number, number, number]): KitBox =>
  ({ w, h, d, x, y, z, color, rot });

const HONEY = 0xf2b41c;
const HONEY_LIGHT = 0xffe08a;
const HONEY_DARK = 0x9a6414;
const NOSE = 0x2a1a10;
const RED_SHIRT = 0xd81e2b;
const POT = 0xb5651d;

const GREEN = 0x3fa34d;
const GREEN_DARK = 0x1b6b2e;
const EYE = 0xf4f9dc;
const PUPIL = 0x101a10;
const MOUTH = 0x0d3b1c;
const BELLY = 0xe9f2c6;

const BROWN_CAP = 0x7b4a2a;
const SNOUT = 0x9e6c40;
const NOSTRIL = 0x2c1a0e;
const ORANGE = 0xff8a1e;
const LEAF = 0x3f7d2a;
const TAN = 0xd0a86e;

const YELLOW = 0xffd21f;
const BEAK = 0xff7a1a;
const WHITE = 0xf4f4f0;

const IRON = 0x8e979e;
const HORN = 0xf1e8cf;
const FUR = 0xd7cdbb;
const RED_BEARD = 0xb3361f;
const LEATHER = 0x6b4226;
const GOLD = 0xd9a441;

/**
 * Head units follow the soldier's head (y up from the neck, the visor at z -7.4, y 5.5 to 10.5, the helmet top at 15). Torso units
 * follow the upper body (y 0 at the hips, the chest front at z -7, the pack at z 6.5 to 13.5). The keep-clear regions in the test
 * say where the player colour must stay visible.
 */
const OUTFIT_KITS: { readonly [K in Exclude<OutfitKey, 'none'>]: OutfitKit } = {
  'honey-bear': {
    key: 'honey-bear',
    head: [
      box(15.6, 4, 15.6, 0, 13.5, 0, HONEY),
      box(5.4, 5.4, 2.4, -6.8, 17.6, 0, HONEY),
      box(5.4, 5.4, 2.4, 6.8, 17.6, 0, HONEY),
      box(3.2, 3.2, 0.6, -6.8, 17.6, -1.3, HONEY_DARK),
      box(3.2, 3.2, 0.6, 6.8, 17.6, -1.3, HONEY_DARK),
      box(6.6, 4, 2.2, 0, 3.4, -7.6, HONEY_LIGHT),
      box(2.2, 1.6, 0.8, 0, 3.6, -9, NOSE),
    ],
    torso: [
      box(18.4, 9, 1.2, 0, 10.5, -9.9, RED_SHIRT),
      box(7, 6, 7, 0, 14, 17.2, POT),
      box(7.8, 2, 7.8, 0, 18, 17.2, HONEY),
    ],
    trim: '#6b4423',
    pants: '#2f5ea8',
    boots: '#4a2c14',
  },
  frog: {
    key: 'frog',
    head: [
      box(15.6, 4.2, 15.6, 0, 13.6, 0, GREEN),
      box(5, 5, 4.6, -3.6, 17.6, -2.4, EYE),
      box(5, 5, 4.6, 3.6, 17.6, -2.4, EYE),
      box(2.2, 2.2, 0.8, -3.6, 18.6, -4.9, PUPIL),
      box(2.2, 2.2, 0.8, 3.6, 18.6, -4.9, PUPIL),
      box(10, 0.9, 0.9, 0, 3.6, -7.6, MOUTH),
    ],
    torso: [box(12.6, 9, 1.2, 0, 10.5, -9.9, BELLY)],
    trim: '#1b6b2e',
    pants: '#2c7a3a',
    boots: '#143f20',
  },
  capybara: {
    key: 'capybara',
    head: [
      box(15.6, 4.2, 15.6, 0, 13.6, 0, BROWN_CAP),
      box(2.8, 2.6, 1.8, -5.2, 16.8, 0.6, BROWN_CAP),
      box(2.8, 2.6, 1.8, 5.2, 16.8, 0.6, BROWN_CAP),
      box(8.6, 4.2, 2.8, 0, 2.7, -8, SNOUT),
      box(1.2, 0.8, 0.6, -1.9, 3, -9.6, NOSTRIL),
      box(1.2, 0.8, 0.6, 1.9, 3, -9.6, NOSTRIL),
      box(4.2, 4.2, 4.2, 0, 17.7, -1.4, ORANGE),
      box(2.2, 0.4, 1.2, 0.6, 19.9, -1.4, LEAF),
    ],
    torso: [box(12.6, 9, 1.2, 0, 10.5, -9.9, TAN)],
    trim: '#5c3b1e',
    pants: '#7a5230',
    boots: '#3a2616',
  },
  'debug-duck': {
    key: 'debug-duck',
    head: [
      box(15.8, 4.4, 15.8, 0, 13.5, 0.2, YELLOW),
      box(10, 4, 10, 0, 17.6, -0.4, YELLOW),
      box(7.6, 2.6, 3.4, 0, 3.4, -8.2, BEAK),
    ],
    torso: [
      box(12.6, 9, 1.2, 0, 10.5, -9.9, WHITE),
      box(4.4, 3.4, 3, 0, 22.4, 15, YELLOW),
    ],
    trim: '#e0b000',
    pants: '#3d6fb4',
    boots: '#ff7a1a',
  },
  viking: {
    key: 'viking',
    head: [
      box(15.8, 4.2, 15.8, 0, 13.6, 0, IRON),
      box(14.4, 1.4, 2, 0, 11.6, -7.6, IRON),
      box(2.2, 6, 2.2, -7.8, 17.2, 0, HORN, [0, 0, 0.3]),
      box(2.2, 6, 2.2, 7.8, 17.2, 0, HORN, [0, 0, -0.3]),
      box(1.6, 3.2, 1.6, -9.4, 21.6, 0, HORN),
      box(1.6, 3.2, 1.6, 9.4, 21.6, 0, HORN),
      box(12.6, 3.2, 12.8, 0, 0.2, 0, FUR),
      box(9.4, 5.2, 2.6, 0, 2.7, -7.6, RED_BEARD),
    ],
    torso: [
      box(24.6, 3.2, 14.6, 0, 1.4, 0, LEATHER),
      box(3.6, 3, 1, 0, 1.4, -7.8, GOLD),
    ],
    trim: '#4b3a2a',
    pants: '#4a4238',
    boots: '#2a211b',
  },
};

const built = new Map<OutfitKey, OutfitGeometry>();

/** The kit of an outfit by its index in `OUTFITS`, or null for the plain soldier. */
export function outfitKitFor(id: OutfitId): OutfitKit | null {
  const key = OUTFITS[id]?.key;
  if (!key || key === 'none') return null;
  return OUTFIT_KITS[key];
}

/** One merged mesh per part, built once per outfit and shared by every avatar that wears it: an outfit costs two draw calls. */
export function outfitGeometry(kit: OutfitKit): OutfitGeometry {
  const cached = built.get(kit.key);
  if (cached) return cached;
  const geometry = { head: mergeKit(`outfit ${kit.key} head`, kit.head), torso: mergeKit(`outfit ${kit.key} torso`, kit.torso) };
  built.set(kit.key, geometry);
  return geometry;
}
