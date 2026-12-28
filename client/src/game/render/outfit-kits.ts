import * as THREE from 'three';
import { OUTFITS, type OutfitId, type OutfitKey } from '@calindra-strike/shared';
import { FESTIVE_KITS, type KitBox, mergeKit } from './festive-kits.ts';
import { NORDIC_OUTFIT_KITS } from './outfit-kits-nordic.ts';

/**
 * A player's outfit as boxes. The head is the costume: `helmet` colours the head box and the cap, so no body colour shows between
 * the hat and the neck. The torso kit covers the chest, the shoulder base and the pack, and leaves the torso sides, the shoulder
 * pads, the arms and part of the back in the player colour. The feet kit is drawn on each foot.
 */
export interface OutfitKit {
  readonly key: Exclude<OutfitKey, 'none'>;
  readonly helmet: string;
  readonly head: readonly KitBox[];
  readonly torso: readonly KitBox[];
  readonly feet: readonly KitBox[];
  /** The dark parts of the body (belt, pack, cap under the helmet) in this outfit's colour. */
  readonly trim: string;
  readonly pants: string;
  readonly boots: string;
}

/** The merged meshes of an outfit: head and torso, and the feet when the outfit has any. */
export interface OutfitGeometry {
  readonly head: THREE.BufferGeometry;
  readonly torso: THREE.BufferGeometry;
  readonly feet: THREE.BufferGeometry | null;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, rot?: readonly [number, number, number]): KitBox =>
  ({ w, h, d, x, y, z, color, rot });

/* Bear */
const HONEY = 0xf2b41c;
const HONEY_PALE = 0xfff1cf;
const EAR_PALE = 0xffe9a8;
const NOSE = 0x2a1a10;
const RED = 0xd3202c;
const BELLY = 0xfbeed0;
const POT = 0xb5651d;
/* Frog */
const GREEN = 0x3fb34f;
const GREEN_LIGHT = 0x9ee07a;
const GREEN_FOOT = 0x6cc24f;
const EYE = 0xf8fbef;
const PUPIL = 0x101a10;
const MOUTH = 0x0d3b1c;
const BELLY_FROG = 0xe6f5c4;
/* Capybara */
const CAPY_BROWN = 0x8a5a2e;
const CAPY_DARK = 0x5a3b1f;
const SNOUT = 0x9e6c40;
const NOSTRIL = 0x2c1a0e;
const ORANGE = 0xff8a1e;
const LEAF = 0x3f7d2a;
const LEAF_LIGHT = 0x5aa23a;
const TAN = 0xd0a86e;
/* Duck */
const YELLOW = 0xffd21f;
const BEAK = 0xff7a1a;
const WHITE = 0xf4f4f0;
/* Viking */
const IRON = 0x8e979e;
const IRON_BAND = 0xc9ccd0;
const HORN = 0xf1e8cf;
const FUR = 0xd7cdbb;
const RED_BEARD = 0xb3361f;
const LEATHER = 0x6b4226;
const GOLD = 0xd9a441;

/**
 * Head units follow the soldier's head: y up from the neck, the visor at z -7.4 (y 5.5 to 10.5), the helmet top at 15. Torso units
 * follow the upper body: y 0 at the hips, the chest front at z -7, the pack at z 6.5 to 13.5, the shoulder pads at x ±14.
 * Feet units follow the leg: y 0 at the hip, the boots at y -32 to -27. The keep-clear regions in the test say where the player colour stays.
 */
/** A Christmas outfit: the festive boxes of the kit that the name picks on the Christmas map, in the outfit's own colours. Same boxes, no copy. */
function christmasOutfit(id: 'santa' | 'elf' | 'reindeer', beltColor: number, colours: { readonly helmet: string; readonly trim: string; readonly pants: string; readonly boots: string }): OutfitKit {
  const festive = FESTIVE_KITS.find((k) => k.id === id);
  if (!festive) throw new Error(`no festive kit ${id}`);
  return { key: id, ...colours, head: festive.boxes, torso: [box(24.6, 3.2, 14.6, 0, 1.4, 0, beltColor)], feet: [] };
}

const OUTFIT_KITS: { readonly [K in Exclude<OutfitKey, 'none'>]: OutfitKit } = {
  'honey-bear': {
    key: 'honey-bear',
    helmet: '#f2b41c',
    head: [
      // Round ears on the sides of the head, with a pale inside.
      box(8, 8, 2.4, -8.4, 14, 0, HONEY),
      box(8, 8, 2.4, 8.4, 14, 0, HONEY),
      box(5, 5, 0.8, -8.4, 14, -1.6, EAR_PALE),
      box(5, 5, 0.8, 8.4, 14, -1.6, EAR_PALE),
      // A pale muzzle that sticks out under the visor, with a dark nose on top.
      box(8, 4.4, 3.4, 0, 3.2, -8.6, HONEY_PALE),
      box(6, 3, 1.4, 0, 2.4, -10.8, HONEY_PALE),
      box(3, 2, 1.4, 0, 4.4, -11.2, NOSE),
    ],
    torso: [
      // A red shirt over the chest plate, with a collar at the shoulders' base.
      box(19.6, 9.4, 2.4, 0, 10.5, -10.2, RED),
      box(17.6, 1.8, 6.4, 0, 23.5, -4.2, RED),
      // A pale round belly under the shirt.
      box(9.4, 4, 2.2, 0, 4.2, -10.5, BELLY),
      box(6.6, 2.6, 2.8, 0, 2.6, -10.6, BELLY),
      // The honey pot on the pack, with a dripping rim.
      box(7.4, 6, 7.4, 0, 13.5, 17.6, POT),
      box(8.6, 1.4, 8.6, 0, 16.7, 17.6, HONEY),
      box(1.6, 2.4, 1.6, -3, 15.2, 21.2, HONEY),
      box(1.6, 2.4, 1.6, 3, 15.2, 21.2, HONEY),
    ],
    feet: [box(12.8, 5.6, 15, 0, -29.6, -1.6, HONEY)],
    trim: '#6b4423',
    pants: '#f2c230',
    boots: '#e0a818',
  },
  frog: {
    key: 'frog',
    helmet: '#3fb34f',
    head: [
      // Two big round eyes at the sides of the top of the head, white with black pupils looking forward.
      box(6.4, 6.4, 4.2, -5.2, 15, -3.4, EYE),
      box(4.4, 4.4, 5.2, -5.2, 15, -3.4, EYE),
      box(6.4, 6.4, 4.2, 5.2, 15, -3.4, EYE),
      box(4.4, 4.4, 5.2, 5.2, 15, -3.4, EYE),
      box(3, 3, 1, -5.2, 15.2, -6.3, PUPIL),
      box(3, 3, 1, 5.2, 15.2, -6.3, PUPIL),
      // A wide dark mouth line as wide as the face, under the visor.
      box(12.6, 0.9, 0.9, 0, 3.6, -7.5, MOUTH),
    ],
    torso: [
      // A pale round belly.
      box(9.6, 8, 2.2, 0, 10.2, -10.2, BELLY_FROG),
      box(7.4, 6.4, 1.6, 0, 10.2, -11.7, BELLY_FROG),
    ],
    feet: [box(13.6, 4.2, 16, 0, -30.4, -2.4, GREEN_FOOT)],
    trim: '#2e8a3f',
    pants: '#9ee07a',
    boots: '#6cc24f',
  },
  capybara: {
    key: 'capybara',
    helmet: '#8a5a2e',
    head: [
      // Small ears far back on the head.
      box(3.6, 4.4, 2.6, -5.4, 17.2, 4.4, CAPY_BROWN),
      box(3.6, 4.4, 2.6, 5.4, 17.2, 4.4, CAPY_BROWN),
      // A long blunt snout that sticks out under the visor, with nostrils at its end.
      box(9.6, 4.6, 5.2, 0, 2.8, -9.2, SNOUT),
      box(7.6, 3.6, 1.6, 0, 2.4, -12.2, SNOUT),
      box(1.4, 1, 0.6, -2, 3.4, -13.2, NOSTRIL),
      box(1.4, 1, 0.6, 2, 3.4, -13.2, NOSTRIL),
      // An orange on the head with a green leaf.
      box(5, 5, 5, 0, 17.6, -1.6, ORANGE),
      box(3, 0.5, 1.6, 1.8, 20.2, -1.8, LEAF, [0, 0, -0.5]),
      box(1.6, 0.5, 1.2, 3.4, 20.6, -1.6, LEAF_LIGHT, [0, 0, -0.8]),
    ],
    torso: [
      // A warm tan belly.
      box(9, 7, 2.4, 0, 10.5, -10.4, TAN),
      box(6.4, 5.2, 1.4, 0, 10.5, -11.8, TAN),
    ],
    feet: [box(12.4, 4.4, 15.2, 0, -30.2, -1.8, CAPY_DARK)],
    trim: '#6a4324',
    pants: '#a06b3a',
    boots: '#5a3b1f',
  },
  'debug-duck': {
    key: 'debug-duck',
    helmet: '#ffd21f',
    head: [
      // A round yellow head with a small tuft.
      box(16.4, 4, 16.4, 0, 13.6, 0.2, YELLOW),
      box(13.4, 2.6, 13.4, 0, 16.6, 0.2, YELLOW),
      box(2.2, 3.4, 2.2, 0.6, 19.6, 0.2, YELLOW),
      // A flat, wide orange beak under the visor.
      box(9.8, 2.4, 5.2, 0, 3.4, -9.4, BEAK),
      box(7, 1.4, 2.4, 0, 2.3, -12.4, BEAK),
    ],
    torso: [
      // A white chest with a rounded front.
      box(9, 7, 2.4, 0, 10.4, -10.4, WHITE),
      box(6, 6, 1.2, 0, 10.4, -11.9, WHITE),
      // Small wings on the sides of the pack, and a tail that points up.
      box(1.6, 9, 5, -9.6, 14, 11.6, YELLOW),
      box(1.6, 9, 5, 9.6, 14, 11.6, YELLOW),
      box(4.6, 6, 3.2, 0, 24.6, 14.8, YELLOW),
    ],
    feet: [box(14.4, 3.6, 17.2, 0, -30.8, -3, BEAK)],
    trim: '#e0b000',
    pants: '#ffd21f',
    boots: '#e8b800',
  },
  viking: {
    key: 'viking',
    helmet: '#8e979e',
    head: [
      // A domed iron helmet with a rim band.
      box(13.4, 3, 13.4, 0, 15.1, 0, IRON),
      box(9.6, 2, 9.6, 0, 17.6, 0, IRON),
      box(16.2, 1.4, 16.2, 0, 11.4, 0, IRON_BAND),
      // A nose guard beside the visor.
      box(1.2, 6.2, 1.2, -6.9, 8.1, -7.9, IRON),
      box(1.2, 6.2, 1.2, 6.9, 8.1, -7.9, IRON),
      // Horns that curve outwards from the sides.
      box(2.4, 4.4, 2.4, -8.2, 14.8, 0, HORN, [0, 0, 0.5]),
      box(2.4, 4.4, 2.4, 8.2, 14.8, 0, HORN, [0, 0, -0.5]),
      box(2.2, 4, 2.2, -10.2, 18.2, 0, HORN, [0, 0, 0.9]),
      box(2.2, 4, 2.2, 10.2, 18.2, 0, HORN, [0, 0, -0.9]),
      box(1.8, 3.4, 1.8, -11.8, 21.2, 0, HORN, [0, 0, 1.3]),
      box(1.8, 3.4, 1.8, 11.8, 21.2, 0, HORN, [0, 0, -1.3]),
      // A long red beard in two braids over the chest, and its top under the visor.
      box(9, 5.2, 2.8, 0, 2.6, -7.8, RED_BEARD),
      box(2.2, 9, 2.2, -2.2, -3.6, -8.6, RED_BEARD),
      box(2.2, 9, 2.2, 2.2, -3.6, -8.6, RED_BEARD),
      // A thick pale fur collar at the neck.
      box(14.6, 4, 14.6, 0, 0.2, 0, FUR),
    ],
    torso: [
      // A thick pale fur collar over the shoulders' base.
      box(16, 3, 15, 0, 24.8, 0, FUR),
      // A brown belt with a gold buckle.
      box(24.6, 3.2, 14.6, 0, 1.4, 0, LEATHER),
      box(3.6, 3, 1, 0, 1.4, -7.8, GOLD),
    ],
    feet: [],
    trim: '#4b3a2a',
    pants: '#4a4238',
    boots: '#2a211b',
  },
  santa: christmasOutfit('santa', 0xf2f8ff, { helmet: '#c32038', trim: '#f2f8ff', pants: '#5e1b22', boots: '#1a1410' }),
  elf: christmasOutfit('elf', 0xc32038, { helmet: '#1f8a3f', trim: '#c32038', pants: '#1f6b35', boots: '#5a3b1f' }),
  reindeer: christmasOutfit('reindeer', 0x1f8a3f, { helmet: '#7a4a26', trim: '#1f8a3f', pants: '#6b4423', boots: '#3b2414' }),
  ...NORDIC_OUTFIT_KITS,
};

const built = new Map<OutfitKey, OutfitGeometry>();

/** The kit of an outfit by its index in `OUTFITS`, or null for the plain soldier. */
export function outfitKitFor(id: OutfitId): OutfitKit | null {
  const key = OUTFITS[id]?.key;
  if (!key || key === 'none') return null;
  return OUTFIT_KITS[key];
}

/** Merged meshes built once per outfit and shared by every avatar that wears it, so an outfit costs two or three draw calls. */
export function outfitGeometry(kit: OutfitKit): OutfitGeometry {
  const cached = built.get(kit.key);
  if (cached) return cached;
  const geometry: OutfitGeometry = {
    head: mergeKit(`outfit ${kit.key} head`, kit.head),
    torso: mergeKit(`outfit ${kit.key} torso`, kit.torso),
    feet: kit.feet.length > 0 ? mergeKit(`outfit ${kit.key} feet`, kit.feet) : null,
  };
  built.set(kit.key, geometry);
  return geometry;
}
