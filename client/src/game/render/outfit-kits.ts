import * as THREE from 'three';
import { OUTFITS, type OutfitId, type OutfitKey } from '@calindra-strike/shared';
import { FESTIVE_KITS, type KitBox, mergeKit } from './festive-kits.ts';
import { NORDIC_OUTFIT_KITS } from './outfit-kits-nordic.ts';
import { underVest } from './vest.ts';

/** A part painted in one colour of its own, or in the player colour when the avatar says so. */
export interface PaintedPart {
  readonly color: string;
  readonly boxes: readonly KitBox[];
}

/**
 * A player's outfit as boxes. The head is the costume: `helmet` colours the head box and the cap, so no body colour shows between
 * the hat and the neck. The torso kit covers the chest, the shoulder base and the pack. `body` boxes are drawn in the player colour,
 * so the colour shows round a narrow patch on the chest. `shirt` is painted its own colour in free-for-all and the player colour in
 * team modes. The feet kit is drawn on each foot.
 */
export interface OutfitKit {
  readonly key: Exclude<OutfitKey, 'none'>;
  readonly helmet: string;
  readonly head: readonly KitBox[];
  readonly torso: readonly KitBox[];
  readonly body: readonly KitBox[];
  readonly shirt: PaintedPart | null;
  readonly feet: readonly KitBox[];
  /** The dark parts of the body (belt, pack, cap under the helmet) in this outfit's colour. */
  readonly trim: string;
  readonly pants: string;
  readonly boots: string;
}

/** The meshes an outfit draws. Each one replaces the soldier parts it covers (see `outfitParts`). */
export interface OutfitParts {
  /** Replaces the soldier's head box and cap: the helmet colour, one mesh. */
  readonly helmet: THREE.BufferGeometry;
  /** The kit's head boxes, in their own colours. */
  readonly head: THREE.BufferGeometry;
  /** The kit's torso boxes, in their own colours. Null when the kit has none. */
  readonly torso: THREE.BufferGeometry | null;
  /** Replaces the soldier's torso box: the player colour, with the body boxes and, in a team mode, the shirt. */
  readonly playerTorso: THREE.BufferGeometry;
  /** The shirt in its own colour (free-for-all). Null when the kit has none or the shirt follows the team. */
  readonly shirt: THREE.BufferGeometry | null;
  /** Replaces the soldier's boots on each leg, with the kit's feet. Null when the kit has no feet. */
  readonly feet: THREE.BufferGeometry | null;
}

/** The shirt's colour for a match: its own colour in free-for-all, the player colour (null) in a team mode. */
export function shirtColorFor(kit: OutfitKit, teams: boolean): string | null {
  if (!kit.shirt || teams) return null;
  return kit.shirt.color;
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

/** The chest in the player colour. A narrow patch of the outfit's colour sits on it, so the body colour shows on both sides. */
const PLAYER_CHEST: readonly KitBox[] = [box(18, 9, 2.2, 0, 10.5, -10.2, 0)];

/**
 * Head units follow the soldier's head: y up from the neck, the visor at z -7.4 (y 5.5 to 10.5), the helmet top at 15. Torso units
 * follow the upper body: y 0 at the hips, the chest front at z -7, the pack at z 6.5 to 13.5, the shoulder pads at x ±14.
 * Feet units follow the leg: y 0 at the hip, the boots at y -32 to -27. The keep-clear regions in the test say where the player colour stays.
 */
/** A Christmas outfit: the festive boxes of the kit that the name picks on the Christmas map, in the outfit's own colours. Same boxes, no copy. */
function christmasOutfit(id: 'santa' | 'elf' | 'reindeer', beltColor: number, colours: { readonly helmet: string; readonly trim: string; readonly pants: string; readonly boots: string }): OutfitKit {
  const festive = FESTIVE_KITS.find((k) => k.id === id);
  if (!festive) throw new Error(`no festive kit ${id}`);
  return { key: id, ...colours, head: festive.boxes, torso: [box(24.6, 3.2, 14.6, 0, 1.4, 0, beltColor)], body: [], shirt: null, feet: [] };
}

const OUTFIT_KITS: { readonly [K in Exclude<OutfitKey, 'none'>]: OutfitKit } = {
  'honey-bear': {
    key: 'honey-bear',
    helmet: '#f2b41c',
    head: [
      // Round ears on the sides of the head, lower down, with a pale inside.
      box(8, 8, 2.4, -8.4, 11.5, 0, HONEY),
      box(8, 8, 2.4, 8.4, 11.5, 0, HONEY),
      box(5, 5, 0.8, -8.4, 11.5, -1.6, EAR_PALE),
      box(5, 5, 0.8, 8.4, 11.5, -1.6, EAR_PALE),
      // A pale muzzle that sticks out under the visor, with a dark nose on top.
      box(8, 4.4, 3.4, 0, 3.2, -8.6, HONEY_PALE),
      box(6, 3, 1.4, 0, 2.4, -10.8, HONEY_PALE),
      box(3, 2, 1.4, 0, 4.4, -11.2, NOSE),
    ],
    torso: [
      // A pale round belly under the shirt.
      box(9.4, 4, 2.2, 0, 4.2, -10.5, BELLY),
      box(6.6, 2.6, 2.8, 0, 2.6, -10.6, BELLY),
      // The honey pot on the pack, with a dripping rim.
      box(7.4, 6, 7.4, 0, 13.5, 17.6, POT),
      box(8.6, 1.4, 8.6, 0, 16.7, 17.6, HONEY),
      box(1.6, 2.4, 1.6, -3, 15.2, 21.2, HONEY),
      box(1.6, 2.4, 1.6, 3, 15.2, 21.2, HONEY),
    ],
    body: [],
    // A red shirt over the chest plate, with a collar at the shoulders' base.
    shirt: {
      color: '#d3202c',
      boxes: [
        box(19.6, 9.4, 2.4, 0, 10.5, -10.2, RED),
        box(17.6, 1.8, 6.4, 0, 23.5, -4.2, RED),
      ],
    },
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
      ...[-1, 1].flatMap((s) => [
        box(6.4, 5, 4.4, s * 6, 15.2, -3.6, EYE),
        box(5, 6.2, 3.6, s * 6, 15.2, -3.6, EYE),
        box(2.8, 3, 1, s * 6, 15.4, -6.2, PUPIL),
      ]),
      // A wide dark mouth line as wide as the face, under the visor.
      box(12.6, 0.9, 0.9, 0, 3.6, -7.5, MOUTH),
    ],
    torso: [box(6, 7, 1.2, 0, 10.5, -12.2, BELLY_FROG)],
    body: PLAYER_CHEST,
    shirt: null,
    feet: [box(13.6, 4.2, 16, 0, -30.4, -2.4, GREEN_FOOT)],
    trim: '#2e8a3f',
    pants: '#9ee07a',
    boots: '#6cc24f',
  },
  capybara: {
    key: 'capybara',
    helmet: '#8a5a2e',
    head: [
      // Small ears far back on the head, further apart.
      box(2.4, 2.8, 2, -6.4, 16.4, 3.6, CAPY_BROWN),
      box(2.4, 2.8, 2, 6.4, 16.4, 3.6, CAPY_BROWN),
      // A long, square snout that sticks out under the visor, with nostrils at its end.
      box(9, 4.6, 8.4, 0, 2.8, -10.4, SNOUT),
      box(8.6, 4, 1.6, 0, 2.6, -14.8, SNOUT),
      box(1.4, 1, 0.6, -2, 3.4, -16.1, NOSTRIL),
      box(1.4, 1, 0.6, 2, 3.4, -16.1, NOSTRIL),
      // An orange on the head with a green leaf.
      box(5, 5, 5, 0, 17.6, -1.6, ORANGE),
      box(3, 0.5, 1.6, 1.8, 20.2, -1.8, LEAF, [0, 0, -0.5]),
      box(1.6, 0.5, 1.2, 3.4, 20.6, -1.6, LEAF_LIGHT, [0, 0, -0.8]),
    ],
    torso: [box(6, 7, 1.2, 0, 10.5, -12.2, TAN)],
    body: PLAYER_CHEST,
    shirt: null,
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
      // A thick, flat, wide orange beak that sticks out under the visor.
      box(12, 3.2, 6, 0, 3.2, -9.6, BEAK),
      box(9, 2, 2.6, 0, 1.8, -13.2, BEAK),
    ],
    torso: [
      // A white patch on the chest.
      box(6, 7, 1.2, 0, 10.5, -12.2, WHITE),
      // Small wings on the sides of the pack, and a tail that points up.
      box(1.6, 9, 5, -9.6, 14, 11.6, YELLOW),
      box(1.6, 9, 5, 9.6, 14, 11.6, YELLOW),
      box(4.6, 6, 3.2, 0, 24.6, 14.8, YELLOW),
    ],
    body: PLAYER_CHEST,
    shirt: null,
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
      // Thick horns that curve outwards from the sides.
      ...[-1, 1].flatMap((s) => [
        box(3, 4.6, 3, s * 8.4, 14.4, 0, HORN, [0, 0, -s * 0.35]),
        box(2.8, 4, 2.8, s * 10.4, 17.8, 0, HORN, [0, 0, -s * 0.8]),
        box(2.6, 3.4, 2.6, s * 11.8, 20.8, 0, HORN, [0, 0, -s * 1.2]),
        box(2.2, 2.4, 2.2, s * 12.4, 23.4, 0, HORN, [0, 0, -s * 1.6]),
      ]),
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
    body: [],
    shirt: null,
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

/** The kit of an outfit by its index in `OUTFITS`, or null for the plain soldier. */
export function outfitKitFor(id: OutfitId): OutfitKit | null {
  const key = OUTFITS[id]?.key;
  if (!key || key === 'none') return null;
  return OUTFIT_KITS[key];
}

// Two shared meshes replace the chest plates, pack and empty support arm on every tier.
let suit: { lapels: THREE.BufferGeometry; case: THREE.BufferGeometry } | undefined;
export function vipKit() {
  return suit ??= {
    lapels: mergeKit('VIP jacket', [
      box(10, 12.6, 1, 0, 18, -7.1, 0xf2f4ef),
      box(5, 16, 1.6, -5.6, 16.3, -7.6, 0x39435a, [0, 0, 0.36]),
      box(5, 16, 1.6, 5.6, 16.3, -7.6, 0x39435a, [0, 0, -0.36]),
      box(3, 3, 1.3, 0, 22, -8.2, 0xe23c43, [0, 0, Math.PI / 4]),
      box(2.5, 11, 1.2, 0, 15, -8.1, 0xb71e31),
      box(2, 2, 1, 0, 9.7, -8, 0xb71e31, [0, 0, Math.PI / 4]),
      box(4, 1.4, 0.9, 8.5, 15, -7.4, 0xf2f4ef),
    ]),
    case: mergeKit('VIP briefcase', [
      box(5.8, 18, 6, -16, -9, 0, 0x192235, [0, 0, -0.18]),
      box(5.4, 2.2, 5.6, -17.6, -18, 0, 0xf2f4ef),
      box(2, 5, 8, -18, -23, 0, 0x281b17),
      box(7, 13, 20, -18, -31, 0, 0x733e24),
      box(7.6, 5, 20.6, -18, -26.8, 0, 0x512d20),
      box(1, 3, 3, -21.9, -29, -6, 0xf7c253),
      box(1, 3, 3, -21.9, -29, 6, 0xf7c253),
    ]),
  };
}

const optional = (label: string, boxes: readonly KitBox[]): THREE.BufferGeometry | null => (boxes.length > 0 ? mergeKit(label, boxes) : null);

/** A colour as the vertex colour a box takes. */
const colorNumber = (hex: string): number => Number.parseInt(hex.slice(1), 16);

const partsCache = new Map<string, OutfitParts>();

/**
 * The kit's head, torso and feet meshes as a plain-soldier view: the torso is the player torso, which carries the body boxes.
 * Kept for the avatar tests that check where an outfit's meshes attach.
 */
export function outfitGeometry(kit: OutfitKit): { head: THREE.BufferGeometry; torso: THREE.BufferGeometry; feet: THREE.BufferGeometry | null } {
  const parts = outfitParts(kit, false);
  return { head: parts.head, torso: parts.playerTorso, feet: parts.feet };
}

/**
 * The meshes an outfit draws, built once per kit and shirt rule. Each one replaces the soldier parts it covers, so an outfit adds
 * at most two draw calls: the helmet replaces the head box and cap, the player torso replaces the torso box, and the feet replace the boots.
 */
export function outfitParts(kit: OutfitKit, shirtOwnColour: boolean, vested = false): OutfitParts {
  const id = `${kit.key}:${shirtOwnColour}:${vested}`;
  const cached = partsCache.get(id);
  if (cached) return cached;
  const shown = (boxes: readonly KitBox[]): readonly KitBox[] => (vested ? boxes.filter((b) => !underVest(b)) : boxes);
  const shirtBoxes = shown(kit.shirt?.boxes ?? []);
  const shirtInBody = shirtOwnColour ? [] : shirtBoxes;
  const built: OutfitParts = {
    helmet: mergeKit(`outfit ${kit.key} helmet`, [box(14, 12, 14, 0, 8.5, 0, 0), box(15, 3, 15, 0, 13.5, 0, 0)]),
    head: mergeKit(`outfit ${kit.key} head`, kit.head),
    torso: optional(`outfit ${kit.key} torso`, shown(kit.torso)),
    playerTorso: mergeKit(`outfit ${kit.key} player torso`, [box(24, 21, 14, 0, 14, 0, 0), ...shown(kit.body), ...shirtInBody]),
    shirt: shirtOwnColour ? optional(`outfit ${kit.key} shirt`, shirtBoxes) : null,
    feet: kit.feet.length > 0 ? mergeKit(`outfit ${kit.key} feet`, [box(10, 5, 12.8, 0, -29.5, -1.6, colorNumber(kit.boots)), ...kit.feet]) : null,
  };
  partsCache.set(id, built);
  return built;
}