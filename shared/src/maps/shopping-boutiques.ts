import { saleEasel, saleRibbon } from './shopping-scenery.ts';
import { brandMat, STORE_BRANDS, type BoutiqueBrand } from './brands.ts';
import type { MapBuilder } from './builder.ts';
import { FACADE_Z, ROOF, DECK3, Z } from './shopping-levels.ts';
import { outfit, Room, seeded } from './room.ts';
import { wallShelves } from './shopping-stores.ts';
import { placeStoreScreen } from './store-screens.ts';

/**
 * The boutiques along the back wall of the Mirante: open storefronts like the pharmacy, smaller than a ground floor
 * store, each one a brand's `dress` function in a Room whose width is the slot between two partitions.
 * Authored for the north half, inside `b.mirrored`.
 */

export type SmallBoutique = 'pandorgas' | 'lucciano';
/** The shops either side of the cafe's partition on the Mirante lounge, one per half. */
export type LoungeBoutique = 'pe-leve' | 'essencia';
export type CornerBoutique = 'linha-fina' | 'papel-e-cor';
/** The design and gift shop in the gap between the corner boutique and the first large one, one per half. */
export type GiftBoutique = 'lendarium' | 'tique-toque';
export type LargeBoutique = 'samsong' | 'ray-bao' | 'sentauro' | 'to-de-brinques' | 'multishop' | 'ipera';

/** Partitions and the storefront stand this tall; the doorway is the full width between the wall returns. */
export const SHOP_WALL_HEIGHT = 176;
export const DOORWAY_HEIGHT = 132;
const SHOP_DEPTH = FACADE_Z + Z;
const WALL_THICK = 16;
/** Wall returns frame the doorway; a narrow shop gets shorter ones so its doorway stays wide enough to walk. */
const RETURN_WIDTH = 64;
const SIGN_WIDTH = 180;
const LINTEL_TRIM = 6;
const COUNTER_Z = 52;
const CEILING = SHOP_WALL_HEIGHT;
/** The back wall paint stands in front of the lounge's trim along the outer wall (3 deep), so the two never share a plane. */
const BACK_WALL_DEPTH = 4;

type Hex = number;

interface Boutique {
  /** Wall paint and the colour of the lintel over the doorway. */
  paint: Hex;
  trim: Hex;
  floor: Hex;
  /** Where along the shop's width bots browse: in the open aisle, clear of the fixtures. */
  browseX: number;
  dress(r: Room, half: number): void;
  /** Height of the grille's centre and its height, where the shop's shelves leave room for it. */
  vent?: { readonly y: number; readonly height: number };
}

/** The cashier's cubby: the space between the back wall and the till, closed on both sides so only the cashier stands in it. */
const CUBBY_FRONT_Z = COUNTER_Z - 17;
const CUBBY_MID_Z = (BACK_WALL_DEPTH + CUBBY_FRONT_Z) / 2;
/** A cashier is 16 units deep: clear of the back shelves (to z 17) and of the till top, which starts at z 33. */
const CASHIER_Z = CUBBY_FRONT_Z - 10;

/**
 * A till is taller than the 45 unit jump, so nobody can climb onto it from the floor and drop into the cubby behind.
 * Standing on the aisle's bench or display (38 units) and jumping still reaches only 83, which is the one edge left.
 */
const TILL_HEIGHT = 50;

function till(r: Room, x: number, width: number, tint: Hex): void {
  r.solid(x, COUNTER_Z, width, 34, TILL_HEIGHT, 0, 'white', tint);
  r.box(x, COUNTER_Z, width + 4, 38, 2, TILL_HEIGHT, 'white', 0xf5f5f5);
  r.box(x - width / 4, COUNTER_Z - 2, 14, 10, 10, TILL_HEIGHT + 2, 'charcoal', 0x1b1b1b);
  r.box(x - width / 4, COUNTER_Z - 7.5, 12, 1, 7, TILL_HEIGHT + 6, 'screen');
  for (const side of [-1, 1]) r.solid(x + (side * width) / 2, CUBBY_MID_Z, 2, CUBBY_FRONT_Z - BACK_WALL_DEPTH, TILL_HEIGHT, 0, 'white', tint);
}

const SMALL_TILL = 70;
const CHARMS = [0xe77aa6, 0xc0c4cc, 0xf2c200, 0x8a6fc0, 0xffffff, 0x4fb0c6];

/** A side-wall display stands flush against the wall: a panel, then boards out into the room with goods on each. */
const SIDE_PANEL_UNITS = 1;
const SIDE_BOARD_DEPTH = 12;
const SIDE_BOARD_THICK = 1.6;
const SIDE_PITCH = 9;
const SIDE_PANEL_TOP_UNITS = 40;

/** Goods on a side-wall board, at (x, z) on the board's top at height y. `index` counts across all boards of the unit. */
type SideItem = (r: Room, x: number, z: number, y: number, index: number) => void;

/**
 * A display on a side wall: a panel flush with the wall, a board for each height in `boards` standing out from it, and
 * `item` on each board every `pitch` units along the wall between `z1` and `z2`. Look only: boards and goods are not solid.
 */
function sideWallUnit(r: Room, side: -1 | 1, half: number, z1: number, z2: number, boards: readonly number[], panel: Hex, item: SideItem, pitch = SIDE_PITCH): void {
  const zc = (z1 + z2) / 2;
  const xBoard = side * (half - SIDE_PANEL_UNITS - SIDE_BOARD_DEPTH / 2);
  const bottom = boards[0] - 2;
  const top = boards[boards.length - 1] + SIDE_PANEL_TOP_UNITS;
  r.box(side * (half - SIDE_PANEL_UNITS / 2), zc, SIDE_PANEL_UNITS, z2 - z1, top - bottom, bottom, 'white', panel);
  let index = 0;
  for (const y of boards) {
    r.box(xBoard, zc, SIDE_BOARD_DEPTH, z2 - z1, SIDE_BOARD_THICK, y, 'desk', panel);
    for (let z = z1 + pitch / 2; z + pitch / 2 <= z2; z += pitch) item(r, xBoard, z, y + SIDE_BOARD_THICK, index++);
  }
}

/** One box of goods per slot, its height and tint rolled from `heights` and `palette` by a seeded roll, so a seed always stocks the same shelf. */
function goodsItem(palette: readonly Hex[], seed: number, heights: readonly number[] = [9, 12, 15]): SideItem {
  const rnd = seeded(seed);
  return (r, x, z, y) => {
    const h = heights[Math.floor(rnd() * heights.length)];
    r.box(x, z, 8, 7, h, y, 'white', palette[Math.floor(rnd() * palette.length)]);
  };
}

function pandorgas(r: Room, half: number): void {
  const spacing = half / 2;
  r.box(0, 12, 2 * half - 16, 16, 3, 74, 'wood', 0xc0c4cc);
  for (const x of [-spacing, 0, spacing]) {
    r.box(x, 12, 24, 10, 11, 77, 'charcoal');
    r.box(x, 12, 13, 10, 12, 88, 'charcoal');
    r.box(x, 17.5, 12, 1, 1.5, 89, 'white', 0xf2c200);
    r.box(x, 18, 4, 2, 4, 85, 'white', 0xf2c200);
  }
  till(r, 0, SMALL_TILL, 0xe77aa6);
  const trayX = 28 - half;
  r.solid(trayX, 150, 48, 40, 36, 0, 'white', 0xf4eef1);
  for (const z of [139, 159]) {
    r.box(trayX, z, 40, 16, 2, 36, 'sofa', 0x54243e);
    for (const dx of [-12, 0, 12]) {
      r.box(trayX + dx, z, 5, 4, 3, 38, 'white', z === 139 ? 0xf2c200 : 0xc0c4cc);
      r.box(trayX + dx, z, 3, 3, 2, 41, 'glass', CHARMS[(dx + 12) / 12]);
    }
  }
  for (const side of [-1, 1] as const) sideWallUnit(r, side, half, 60, 104, [40, 70], 0xf4eef1, goodsItem(CHARMS, 81 + side));
  r.box(0, 190, 2 * half - 20, 60, 0.8, 0, 'carpet', 0xe9c8d6);
}

const PROVENCE = [0xf2c200, 0x8a6fc0, 0xffffff, 0xf4e3a6, 0x6b8f4a, 0x1c3a6b];

function lucciano(r: Room, half: number): void {
  wallShelves(r, 0, 10, 2 * half - 14, 14, 2, PROVENCE, 93, 0xf1e6c4);
  till(r, 0, SMALL_TILL, 0x1c3a6b);
  const tableX = 27 - half;
  r.solid(tableX, 164, 46, 56, 30, 0, 'wood', 0xd8b878);
  r.box(tableX, 164, 50, 60, 2, 30, 'wood', 0xf4e3a6);
  for (const dx of [-14, 0, 14]) {
    r.box(tableX + dx, 176, 11, 17, 4, 32, 'white', PROVENCE[(dx + 14) / 14 + 1]);
    r.box(tableX + dx, 176, 4, 17, 0.5, 36, 'white', 0xf4e3a6);
    r.box(tableX + dx, 145, 9, 9, 6, 32, 'wood');
    r.box(tableX + dx, 145, 3, 3, 12, 38, 'plant', 0x6b8f4a);
    r.box(tableX + dx, 145, 6, 5, 7, 46, 'white', 0x8a6fc0);
  }
  for (const side of [-1, 1] as const) sideWallUnit(r, side, half, 60, 130, [40, 70, 100], 0xf1e6c4, goodsItem(PROVENCE, 95 + side));
}

const SHOES = [0xf4e3b0, 0x1f3d2b, 0xd7263d, 0xf5f5f5, 0x6b4a32, 0x1b1b1b];
/** The sole of every shoe, so a test can count the pairs on a shop's shelves. */
export const SHOE_SOLE_TINT = 0xe1ddd2;

function shoe(r: Room, x: number, z: number, y: number, tint: Hex): void {
  r.box(x, z, 9, 20, 2, y, 'white', SHOE_SOLE_TINT);
  r.box(x, z, 9, 19, 4, y + 2, 'white', tint);
  r.box(x, z - 4, 9, 10, 4, y + 6, 'white', tint);
}

function shoeWall(r: Room, x: number, width: number, levels: readonly number[]): void {
  const step = width / SHOES.length;
  for (const y of levels) {
    SHOES.forEach((tint, i) => {
      const shoeX = x - width / 2 + step * (i + 0.5);
      r.box(shoeX, 15, 20, 22, 3, y, 'wood', 0xc5a078);
      shoe(r, shoeX, 15, y + 3, tint);
    });
  }
}

const PE_LEVE_TRIM = 0x1f3d2b;

/** A shoe on a side-wall board, its pair beside it: the tint changes every two shoes. */
const shoeItem: SideItem = (r, x, z, y, index) => shoe(r, x, z, y, SHOES[Math.floor(index / 2) % SHOES.length]);
/** A shoe is 20 units long; the pitch leaves a gap between two shoes on a board. */
const SHOE_PITCH = 22;

function peLeve(r: Room, half: number): void {
  // The shelves start above a standing cashier's head, which is 84 units high. The backing panel is the shop's trim, and
  // the grille hangs above the top shelf (see the boutique's `vent`).
  r.box(0, BACK_WALL_DEPTH + 0.75, 2 * half - 20, 1.5, 66, 80, 'white', PE_LEVE_TRIM);
  shoeWall(r, 0, 2 * half - 20, [86, 108, 130]);
  till(r, 0, 100, 0x1f3d2b);
  const benchX = half - 34;
  r.solid(benchX, 172, 50, 90, 16, 0, 'wood', 0xb98a58);
  r.box(benchX, 172, 52, 92, 5, 16, 'sofa', 0x1f3d2b);
  for (const side of [-1, 1] as const) sideWallUnit(r, side, half, 36, 100, [40, 70, 100], 0xdbe5dd, shoeItem, SHOE_PITCH);
  r.box(0, 190, 2 * half - 20, 60, 0.8, 0, 'carpet', 0xd9e6dc);
}

const SCENTS = [0xf3c6dd, 0x8a6fc0, 0xf2c200, 0x4fb0c6, 0xffffff, 0xd7263d];

function perfume(r: Room, x: number, z: number, y: number, tint: Hex): void {
  r.box(x, z, 8, 7, 10, y, 'glass', tint);
  r.box(x, z + 3.7, 5, 0.6, 4, y + 3, 'white', 0xf6ecf2);
  r.box(x, z, 4, 4, 4, y + 10, 'white', 0xd8af55);
}

function essencia(r: Room, half: number): void {
  wallShelves(r, 0, 10, 2 * half - 14, 14, 2, SCENTS, 102, 0xf6ecf2);
  till(r, 0, 100, 0x7a2f5a);
  for (const z of [127, 199]) {
    const x = half - 29;
    r.solid(x, z, 38, 38, 42, 0, 'white', 0xe9d3e0);
    r.box(x, z, 44, 44, 3, 42, 'wood', 0x7a2f5a);
    for (const dx of [-12, 0, 12]) perfume(r, x + dx, z + 7, 45, SCENTS[(dx + 12) / 12]);
  }
  const x = 38 - half;
  r.solid(x, 170, 64, 58, 30, 0, 'white', 0xf6ecf2);
  for (const tier of [0, 1, 2]) {
    const z = 186 - tier * 16;
    const y = 30 + tier * 12;
    const count = 5 - tier * 2;
    r.box(x, z, 12 * count + 2, 15, 2 + tier * 12, 30, 'wood', 0x7a2f5a);
    for (let i = 0; i < count; i++) perfume(r, x + (i - (count - 1) / 2) * 12, z, y + 2, SCENTS[i + tier]);
  }
  r.box(0, 190, 2 * half - 20, 60, 0.8, 0, 'carpet', 0xe9c8d6);
}

function displayScreen(r: Room, x: number, z: number, y: number, width: number, height: number, tint: Hex): void {
  r.box(x, z, width, 2, height, y, 'charcoal', 0x161616);
  r.box(x, z + 1.3, width - 2, 0.6, height - 2, y + 1, 'screen', tint);
}

/** Tints that tell the three parts of a Semsunga computer apart on the map, so a test can count them. */
export const COMPUTER_TINTS = {
  tower: 0x2d3038,
  keyboard: 0xd9dde4,
  mouse: 0xf0f0f0,
} as const;

/** The Semsunga table centre line and top, from the table centre toward the customer at +z. */
export const SEMSUNGA_TABLE_Z = 140;
export const SEMSUNGA_TABLE_TOP = 34;

/** Each computer's screen colour and the accent of its power lights, so the three read as different machines. */
interface ComputerSpec {
  readonly screen: Hex;
  readonly accent: Hex;
}


/** Sizes in units. Z offsets are from the table centre line, toward the customer at +z. */
const FACE_PROUD_UNITS = 0.4;
const MONITOR_Z_OFFSET = -9;
const MONITOR_DEPTH = 2;
const MONITOR_WIDTH = 22;
const CHIN_HEIGHT = 2.5;
const BEZEL_HEIGHT = 15.5;
const SCREEN_WIDTH = 20;
const SCREEN_HEIGHT = 13.5;
const FOOT_WIDTH = 9;
const FOOT_DEPTH = 10;
const FOOT_HEIGHT = 0.8;
const NECK_WIDTH = 3;
const NECK_HEIGHT = 5.7;
const TOWER_Z_OFFSET = -21;
const TOWER_WIDTH = 9;
const TOWER_DEPTH = 10;
const TOWER_HEIGHT = 26;
const DRIVE_HEIGHT = 1.2;
const DRIVE_WIDTH = 6;
const LED_SIZE = 1.2;
const VENT_WIDTH = 5;
const VENT_HEIGHT = 0.5;
const CABLE_WIDTH = 0.8;
const CABLE_X_OFFSET = 4.9;
const KEYBOARD_Z_OFFSET = 9;
const KEYBOARD_X_OFFSET = -6;
const KEYBOARD_WIDTH = 14;
const KEYBOARD_DEPTH = 6;
const KEYBOARD_HEIGHT = 1.2;
const KEY_ROW_HEIGHT = 0.6;
const KEY_ROW_DEPTH = 1.2;
const KEY_ROW_WIDTH = 12;
const PAD_X_OFFSET = 8;
const PAD_WIDTH = 8;
const PAD_DEPTH = 7;
const PAD_HEIGHT = 0.4;
const MOUSE_WIDTH = 3.2;
const MOUSE_DEPTH = 5;
const MOUSE_HEIGHT = 1.8;
const TAG_X_OFFSET = -10;
const TAG_Z_OFFSET = -25;
const TAG_WIDTH = 6;
const TAG_DEPTH = 0.6;
const TAG_HEIGHT = 4;

const BEZEL_TINT = 0x1b1d22;
const SILVER_TINT = 0xc9ced6;
const DRIVE_TINT = 0x0b0c0f;
const VENT_TINT = 0x0b0c0f;
const KEY_TINT = 0x3a3f4a;
const PAD_TINT = 0x2b2f36;
const TAG_TINT = 0xffe14d;

/** One desk computer, standing at `x` on the table top: foot, neck, bezel with a silver chin, tower, cable, keyboard, mouse and price card. */
export function computer(r: Room, x: number, spec: ComputerSpec): void {
  const top = SEMSUNGA_TABLE_TOP;
  const z = SEMSUNGA_TABLE_Z;
  const monitorZ = z + MONITOR_Z_OFFSET;
  const monitorFront = monitorZ + MONITOR_DEPTH / 2;
  const towerZ = z + TOWER_Z_OFFSET;
  const towerFront = towerZ + TOWER_DEPTH / 2;

  r.box(x, towerZ, TOWER_WIDTH, TOWER_DEPTH, TOWER_HEIGHT, top, 'charcoal', COMPUTER_TINTS.tower);
  r.box(x, towerFront + FACE_PROUD_UNITS / 2, DRIVE_WIDTH, FACE_PROUD_UNITS, DRIVE_HEIGHT, top + 18, 'charcoal', DRIVE_TINT);
  r.box(x + 3, towerFront + FACE_PROUD_UNITS / 2, LED_SIZE, FACE_PROUD_UNITS, LED_SIZE, top + 14, 'white', spec.accent);
  for (const vent of [6, 9, 12]) {
    r.box(x, towerFront + FACE_PROUD_UNITS / 2, VENT_WIDTH, FACE_PROUD_UNITS, VENT_HEIGHT, top + vent, 'charcoal', VENT_TINT);
  }

  r.box(x, monitorZ, FOOT_WIDTH, FOOT_DEPTH, FOOT_HEIGHT, top, 'metal');
  r.box(x, monitorZ, NECK_WIDTH, NECK_WIDTH, NECK_HEIGHT, top + FOOT_HEIGHT, 'metal');
  const chinY = top + NECK_HEIGHT + FOOT_HEIGHT - 0.5;
  const bezelY = chinY + CHIN_HEIGHT;
  r.box(x, monitorZ, MONITOR_WIDTH, MONITOR_DEPTH, CHIN_HEIGHT, chinY, 'white', SILVER_TINT);
  r.box(x + MONITOR_WIDTH / 2 - 2, monitorFront + FACE_PROUD_UNITS / 2, LED_SIZE, FACE_PROUD_UNITS, LED_SIZE, chinY + 0.8, 'white', spec.accent);
  r.box(x, monitorZ, MONITOR_WIDTH, MONITOR_DEPTH, BEZEL_HEIGHT, bezelY, 'charcoal', BEZEL_TINT);
  r.box(x, monitorFront + FACE_PROUD_UNITS / 2, SCREEN_WIDTH, FACE_PROUD_UNITS, SCREEN_HEIGHT, bezelY, 'screen', spec.screen);

  const cableFrom = towerFront;
  const cableTo = monitorZ - MONITOR_DEPTH / 2;
  r.box(x + CABLE_X_OFFSET, (cableFrom + cableTo) / 2, CABLE_WIDTH, cableTo - cableFrom, CABLE_WIDTH, top, 'charcoal', DRIVE_TINT);

  const keyboardZ = z + KEYBOARD_Z_OFFSET;
  const keyboardX = x + KEYBOARD_X_OFFSET;
  r.box(keyboardX, keyboardZ, KEYBOARD_WIDTH, KEYBOARD_DEPTH, KEYBOARD_HEIGHT, top, 'white', COMPUTER_TINTS.keyboard);
  for (const row of [-1.5, 0, 1.5]) {
    r.box(keyboardX, keyboardZ + row, KEY_ROW_WIDTH, KEY_ROW_DEPTH, KEY_ROW_HEIGHT, top + KEYBOARD_HEIGHT, 'charcoal', KEY_TINT);
  }

  const padX = x + PAD_X_OFFSET;
  r.box(padX, keyboardZ + 0.5, PAD_WIDTH, PAD_DEPTH, PAD_HEIGHT, top, 'charcoal', PAD_TINT);
  r.box(padX, keyboardZ - 0.5, MOUSE_WIDTH, MOUSE_DEPTH, MOUSE_HEIGHT, top + PAD_HEIGHT, 'white', COMPUTER_TINTS.mouse);

  r.box(x + TAG_X_OFFSET, z + TAG_Z_OFFSET, TAG_WIDTH, TAG_DEPTH, TAG_HEIGHT, top, 'white', TAG_TINT);
}

/** Semsunga's blue: the till, the shop trim, the sign's wordmark and the giant phone's body. */
const SEMSUNGA_BLUE = 0x1428a0;
/** Phone finishes on the tables and the case wall, each its own tint. */
export const PHONE_FINISHES = { navy: SEMSUNGA_BLUE, sky: 0x7fb2ff, mint: 0x8fe3c7, lilac: 0xc9b6ff, white: 0xf5f7fb } as const;
const CASE_TINTS: readonly Hex[] = Object.values(PHONE_FINISHES);
/** The lit glass of a phone on show, the dark hinge of a foldable, the yellow price card and the laptop on the service counter. */
export const PHONE_SCREEN_TINT = 0xc3eeff;
export const FOLDABLE_HINGE_TINT = 0x161616;
export const PRICE_TAG_TINT = 0xffe14d;
export const LAPTOP_SCREEN_TINT = 0xd8d4ff;
/** The giant phone's body and the launch totem's body, so a test can find them. */
export const GIANT_PHONE_TINT = 0x0d1b5e;
export const TOTEM_TINT = 0x2a2e38;

/** Slab phone bodies in units: width and height, the small and the big model. */
const SLAB_SIZES = { small: { width: 6.5, height: 13 }, big: { width: 8, height: 17 } } as const;
type SlabSize = keyof typeof SLAB_SIZES;
const PHONE_DEPTH = 1.2;
const SCREEN_DEPTH = 0.2;
/** The screen sits proud of the body's front face; its centre is this far in front of the phone's centre. */
const SCREEN_OFFSET_Z = PHONE_DEPTH / 2 + SCREEN_DEPTH / 2;
const STAND_PLATE = { width: 10, depth: 6, height: 0.8 } as const;
/** The wedge behind a phone leans it back: it touches the body's back face. */
const STAND_WEDGE = { width: 8, depth: 1.8, height: 3 } as const;
const CARD = { offsetX: 7.5, offsetZ: 4.5, width: 3.5, depth: 0.4, height: 2.2 } as const;
const CABLE_LENGTH = 4;
const BOOK = { panelOffset: 3.9, panelWidth: 7.4, height: 14, hingeWidth: 0.4, plateWidth: 16 } as const;
const FLIP = { lowerHeight: 12, foldDepth: 5.4, foldThick: 0.8, foldOffsetZ: 3 } as const;
const GIANT = { x: 104, z: 244, width: 26, depth: 3, height: 66, plinthWidth: 36, plinthDepth: 20, bodyBase: 1.6 } as const;
const TOTEM = { x: -96, z: 246, width: 14, depth: 6, height: 110, plateWidth: 18, plateDepth: 10 } as const;

/** The stand a phone or foldable rests on: a plate, and a wedge behind the body that leans it back. */
function phoneStand(r: Room, x: number, z: number, y: number, plateWidth: number = STAND_PLATE.width): void {
  r.box(x, z, plateWidth, STAND_PLATE.depth, STAND_PLATE.height, y, 'metal', ALUMINIUM);
  r.box(x, z - (PHONE_DEPTH / 2 + STAND_WEDGE.depth / 2), STAND_WEDGE.width, STAND_WEDGE.depth, STAND_WEDGE.height, y + STAND_PLATE.height, 'metal', ALUMINIUM);
}

/** The yellow price card beside a phone, and a security cable running from its stand to the table's front edge. */
function priceAndCable(r: Room, x: number, z: number, y: number): void {
  r.box(x, z + STAND_PLATE.depth / 2 + CABLE_LENGTH / 2, 0.5, CABLE_LENGTH, 0.5, y, 'charcoal', DRIVE_TINT);
  r.box(x + CARD.offsetX, z + CARD.offsetZ, CARD.width, CARD.depth, CARD.height, y, 'white', PRICE_TAG_TINT);
}

/** A slab phone on its stand, its screen toward the aisle (+z), in a small or a big size. */
function slabPhone(r: Room, x: number, z: number, y: number, size: SlabSize, finish: Hex): void {
  const { width, height } = SLAB_SIZES[size];
  phoneStand(r, x, z, y);
  const base = y + STAND_PLATE.height;
  r.box(x, z, width, PHONE_DEPTH, height, base, 'white', finish);
  r.box(x, z + SCREEN_OFFSET_Z, width - 1.2, SCREEN_DEPTH, height - 1.6, base + 0.8, 'phoneScreen', PHONE_SCREEN_TINT);
  priceAndCable(r, x, z, y);
}

/** A foldable half open like a flip: the lower half stands on its stand, the upper half folds forward over the hinge with its screen up. */
function flipPhone(r: Room, x: number, z: number, y: number, finish: Hex): void {
  phoneStand(r, x, z, y);
  const base = y + STAND_PLATE.height;
  const fold = base + FLIP.lowerHeight;
  r.box(x, z, SLAB_SIZES.small.width, PHONE_DEPTH, FLIP.lowerHeight, base, 'white', finish);
  r.box(x, z + FLIP.foldOffsetZ, SLAB_SIZES.small.width, FLIP.foldDepth, FLIP.foldThick, fold, 'white', finish);
  r.box(x, z + FLIP.foldOffsetZ, SLAB_SIZES.small.width - 1.3, FLIP.foldDepth - 0.8, SCREEN_DEPTH, fold + FLIP.foldThick, 'phoneScreen', PHONE_SCREEN_TINT);
  priceAndCable(r, x, z, y);
}

/** A foldable open like a book: two panels stand side by side on one stand, with a dark hinge between them. */
function bookPhone(r: Room, x: number, z: number, y: number, finish: Hex): void {
  phoneStand(r, x, z, y, BOOK.plateWidth);
  const base = y + STAND_PLATE.height;
  for (const side of [-1, 1]) {
    const px = x + side * BOOK.panelOffset;
    r.box(px, z, BOOK.panelWidth, PHONE_DEPTH, BOOK.height, base, 'white', finish);
    r.box(px, z + SCREEN_OFFSET_Z, BOOK.panelWidth - 1.2, SCREEN_DEPTH, BOOK.height - 1.6, base + 0.8, 'phoneScreen', PHONE_SCREEN_TINT);
  }
  r.box(x, z, BOOK.hingeWidth, PHONE_DEPTH + 0.2, BOOK.height, base, 'charcoal', FOLDABLE_HINGE_TINT);
  priceAndCable(r, x, z, y);
}

/** A case or a charger on the case wall: a case in a finish, or a charger with its cable. */
const caseOrCharger: SideItem = (r, x, z, y, index) => {
  if (index % 3 === 2) {
    r.box(x, z, 4, 4, 2, y, 'white', 0xffffff);
    r.box(x, z + 3.25, 0.6, 2.5, 0.6, y, 'charcoal', DRIVE_TINT);
    return;
  }
  r.box(x, z, 6, 6, 2.4, y, 'white', CASE_TINTS[index % CASE_TINTS.length]);
};

/** Small earbuds in a tray, the two buds standing on it. */
function sideEarbuds(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 8, 9, 1, y, 'white', 0xf5f5f7);
  for (const dz of [-2.5, 2.5]) r.box(x, z + dz, 2, 2, 2, y + 1, 'white', 0xffffff);
}

/** A tablet on a low stand, screen up. */
function tabletStand(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 6, 6, 2, y, 'metal', ALUMINIUM);
  tablet(r, x, z, y + 2);
}

/** Watches, earbuds and tablets on the right wall, in turn. */
const watchEarbudOrTablet: SideItem = (r, x, z, y, index) => {
  const kind = index % 3;
  if (kind === 0) watchStand(r, x, z, y);
  else if (kind === 1) sideEarbuds(r, x, z, y);
  else tabletStand(r, x, z, y);
};

/** The giant phone near the door: a slab taller than a player on a plinth, its screen facing the entrance. Look only. */
function giantPhone(r: Room): void {
  r.box(GIANT.x, GIANT.z, GIANT.plinthWidth, GIANT.plinthDepth, 2, 0, 'metal', ALUMINIUM);
  r.box(GIANT.x, GIANT.z, GIANT.width, GIANT.depth, GIANT.height, GIANT.bodyBase, 'white', GIANT_PHONE_TINT);
  r.box(GIANT.x, GIANT.z + GIANT.depth / 2 + SCREEN_DEPTH / 2, GIANT.width - 4, SCREEN_DEPTH, GIANT.height - 6, GIANT.bodyBase + GIANT.height / 2, 'phoneScreen', PHONE_SCREEN_TINT);
}

/** The launch totem by the door: a slim standing post with a screen for the latest launches. Look only. */
function launchTotem(r: Room): void {
  r.box(TOTEM.x, TOTEM.z, TOTEM.plateWidth, TOTEM.plateDepth, 1.5, 0, 'metal', ALUMINIUM);
  r.box(TOTEM.x, TOTEM.z, TOTEM.width, TOTEM.depth, TOTEM.height, 1.2, 'white', TOTEM_TINT);
  r.box(TOTEM.x, TOTEM.z + TOTEM.depth / 2 + SCREEN_DEPTH / 2, TOTEM.width - 2, SCREEN_DEPTH, 40, 55, 'phoneScreen', PHONE_SCREEN_TINT);
}

/**
 * Semsunga, a phone shop in blue and white: phones in five finishes on the two front tables, a flip and a book foldable,
 * the case and charger wall and the watch, earbud and tablet wall on the sides, a service counter with one laptop at the back,
 * three TVs above the till, and a giant phone and a launch totem by the door. The solids (tables, desk, till) are unchanged.
 */
function samsong(r: Room, half: number): void {
  const aisleDisplay = half * 0.58;
  const left = -aisleDisplay;
  const right = aisleDisplay;
  const top = SEMSUNGA_TABLE_TOP;
  for (const [x, tint] of [[-44, 0xa4c8ff], [0, 0xffffff], [44, 0xa4c8ff]] as const) displayScreen(r, x, 6, 84, 36, 24, tint);
  till(r, 0, 110, SEMSUNGA_BLUE);
  // Left back counter: boxed phones on the shelf.
  r.box(left, 16, 92, 20, 3, 45, 'desk', 0xe8ecf3);
  for (const dx of [-30, 0, 30]) {
    r.box(left + dx, 16, 23, 14, 16, 48, 'white', 0xe8ecf3);
    r.box(left + dx, 23.3, 12, 0.6, 7, 52, 'white', SEMSUNGA_BLUE);
  }
  // Left front table: four slabs in a row, a flip and a book at the back.
  r.solid(left, 140, 94, 56, 34, 0, 'white', 0xf2f4f8);
  slabPhone(r, left - 36, 154, top, 'big', PHONE_FINISHES.navy);
  slabPhone(r, left - 16, 154, top, 'small', PHONE_FINISHES.sky);
  slabPhone(r, left + 4, 154, top, 'big', PHONE_FINISHES.white);
  slabPhone(r, left + 24, 154, top, 'small', PHONE_FINISHES.mint);
  flipPhone(r, left - 26, 126, top, PHONE_FINISHES.lilac);
  bookPhone(r, left + 18, 126, top, PHONE_FINISHES.navy);
  // Right front table: four slabs in a row and three smaller ones at the back.
  r.solid(right, SEMSUNGA_TABLE_Z, 94, 56, SEMSUNGA_TABLE_TOP, 0, 'white', 0xf2f4f8);
  slabPhone(r, right - 34, 154, top, 'big', PHONE_FINISHES.sky);
  slabPhone(r, right - 14, 154, top, 'small', PHONE_FINISHES.white);
  slabPhone(r, right + 6, 154, top, 'big', PHONE_FINISHES.navy);
  slabPhone(r, right + 26, 154, top, 'small', PHONE_FINISHES.lilac);
  slabPhone(r, right - 24, 126, top, 'small', PHONE_FINISHES.mint);
  slabPhone(r, right + 4, 126, top, 'small', PHONE_FINISHES.sky);
  slabPhone(r, right + 24, 126, top, 'big', PHONE_FINISHES.lilac);
  // Service counter at the back: the laptop, a phone on the repair tray and a backup drive, under a blue board.
  r.box(right, 16, 92, 18, 3, 45, 'desk', 0xe8ecf3);
  laptopBody(r, right, 18, 48, LAPTOP_SCREEN_TINT);
  r.box(right - 30, 17, 14, 10, 1.2, 48, 'metal', ALUMINIUM);
  r.box(right - 30, 17, SLAB_SIZES.small.width, 1.2, 12, 49.2, 'white', PHONE_FINISHES.white);
  r.box(right + 30, 16, 10, 7, 2.5, 48, 'charcoal', DRIVE_TINT);
  r.box(right, 4.4, 40, 0.8, 10, 58, 'desk', SEMSUNGA_BLUE);
  r.box(right, 5, 30, 0.4, 2, 62, 'white', 0xffffff);
  // Front desk by the door: three screens on its top.
  r.solid(left, 210, 92, 28, 38, 0, 'desk', SEMSUNGA_BLUE);
  r.box(left, 216, 83, 8, 2, 38, 'charcoal');
  for (const dx of [-28, 0, 28]) {
    r.box(left + dx, 217, 9, 14, 2, 40, 'charcoal');
    r.box(left + dx, 217, 7, 11, 0.6, 42, 'screen');
    r.box(left + dx, 209, 1, 5, 0.5, 38, 'white');
  }
  // Side walls: cases and chargers on the left, watches, earbuds and tablets on the right.
  sideWallUnit(r, -1, half, 28, 96, [46, 72, 98], PHONE_FINISHES.white, caseOrCharger, 12);
  sideWallUnit(r, 1, half, 28, 96, [46, 80], 0xe8ecf3, watchEarbudOrTablet, 16);
  giantPhone(r);
  launchTotem(r);
}

const FRAMES = [0x161616, 0xd71f26, 0x6b4a32, 0xf5f5f5];

/**
 * Glass does not write depth and draws on both faces, so a lens whose bottom is level with the shelf or table it lies on
 * fights that surface for the pixel and flickers as the camera moves. Lenses sit this far above what holds them.
 */
const LENS_LIFT_UNITS = 0.2;
/** How far a lens's bottom stands above the bridge's bottom (units): both are drawn from the same level otherwise. */
const LENS_BRIDGE_CLEAR_UNITS = 0.05;

function glasses(r: Room, x: number, z: number, y: number, tint: Hex): void {
  const base = y + LENS_LIFT_UNITS;
  // The bridge starts level with the lenses' bottom; the lenses start a hair higher, so the two bottoms never share a plane.
  const lensBase = base + LENS_BRIDGE_CLEAR_UNITS;
  r.box(x - 4.5, z, 7, 1.4, 5 - LENS_BRIDGE_CLEAR_UNITS, lensBase, 'glass', tint);
  r.box(x + 4.5, z, 7, 1.4, 5 - LENS_BRIDGE_CLEAR_UNITS, lensBase, 'glass', tint);
  r.box(x, z, 3, 1.2, 1.2, base + 3, 'charcoal', 0x161616);
}

/** A pair of sunglasses lying on a table, lenses up. */
function glassesFlat(r: Room, x: number, z: number, y: number, tint: Hex): void {
  const base = y + LENS_LIFT_UNITS;
  const lensBase = base + LENS_BRIDGE_CLEAR_UNITS;
  r.box(x - 4.5, z, 7, 5, 1.4 - LENS_BRIDGE_CLEAR_UNITS, lensBase, 'glass', tint);
  r.box(x + 4.5, z, 7, 5, 1.4 - LENS_BRIDGE_CLEAR_UNITS, lensBase, 'glass', tint);
  r.box(x, z, 3, 1.2, 1.2, base, 'charcoal', 0x161616);
}

const RAY_WOOD = 0x563530;
/** Three shelves of frames along the back wall, with the pairs spread evenly across them. */
const RAY_SHELF_HEIGHTS = [40, 64, 88] as const;
/** Pairs on each back shelf, spread evenly across the wall (the 304 unit slot). */
const RAY_PAIRS = 12;
const RAY_SHELF_FRONT_Z = 15;
/** The try-on mirrors stand on the side partitions, clear of the central table. */
const RAY_MIRROR_Z = 196;

/** Eyeglass stands against the Ray-Bão side walls, two per side: a metal pole on a base with three tiers of frames. */
export const RAY_STAND_POLE_TINT = 0x8f96a3;
const RAY_STAND_EDGE_INSET = 22;
const RAY_STAND_Z = [60, 130] as const;
const RAY_STAND_BASE_Y = 0.5;
const RAY_STAND_BASE = { width: 20, depth: 14, height: 1.5 } as const;
const RAY_STAND_POLE = { size: 2.5, top: 84, zOffset: -3.5 } as const;
const RAY_STAND_TIER_Y = [28, 52, 76] as const;
const RAY_STAND_SHELF = { width: 18, depth: 10, height: 1.5 } as const;

/** One stand centred at (x, z) on the floor: base, a pole behind the frames, and a pair of frames on each tier. */
function rayStand(r: Room, x: number, z: number, frameOffset: number): void {
  r.box(x, z, RAY_STAND_BASE.width, RAY_STAND_BASE.depth, RAY_STAND_BASE.height, RAY_STAND_BASE_Y, 'metal');
  const poleBase = RAY_STAND_BASE_Y + RAY_STAND_BASE.height;
  r.box(x, z + RAY_STAND_POLE.zOffset, RAY_STAND_POLE.size, RAY_STAND_POLE.size, RAY_STAND_POLE.top - poleBase, poleBase, 'metal', RAY_STAND_POLE_TINT);
  RAY_STAND_TIER_Y.forEach((y, tier) => {
    r.box(x, z, RAY_STAND_SHELF.width, RAY_STAND_SHELF.depth, RAY_STAND_SHELF.height, y, 'wood', RAY_WOOD);
    glasses(r, x, z, y + RAY_STAND_SHELF.height, FRAMES[(frameOffset + tier) % FRAMES.length]);
  });
}

/** The four stands: two on each side wall, inset from the wall and clear of the mirrors and the central aisle. */
function rayStands(r: Room, half: number): void {
  for (const side of [-1, 1]) {
    RAY_STAND_Z.forEach((z, i) => rayStand(r, side * (half - RAY_STAND_EDGE_INSET), z, i + (side > 0 ? 1 : 0)));
  }
}

/**
 * Eyewear: frames on the back wall, a central table of glasses lying open, the till at the back and a try-on mirror
 * on each side wall. The table stands forward of the browse spot, so bots browsing at the back stay in the aisle.
 */
function rayBao(r: Room, half: number): void {
  till(r, 0, 110, 0xd71f26);
  const span = 2 * half - 16;
  const spacing = span / RAY_PAIRS;
  RAY_SHELF_HEIGHTS.forEach((y, level) => {
    r.box(0, 9, span, 10, 2, y, 'wood', RAY_WOOD);
    for (let i = 0; i < RAY_PAIRS; i++) {
      glasses(r, -span / 2 + spacing / 2 + i * spacing, RAY_SHELF_FRONT_Z, y + 2, FRAMES[(i + level) % FRAMES.length]);
    }
  });
  r.solid(0, 190, 120, 46, 30, 0, 'wood', RAY_WOOD);
  // The glass top starts a hair over the wood, so its underside is not level with the table top it covers.
  r.box(0, 190, 124, 50, 2 - LENS_LIFT_UNITS, 30 + LENS_LIFT_UNITS, 'glass', 0xdfeaf2);
  for (const z of [180, 200]) {
    [-42, -14, 14, 42].forEach((x, i) => glassesFlat(r, x, z, 32, FRAMES[(i + (z === 180 ? 0 : 2)) % FRAMES.length]));
  }
  r.mirror(-half + 1, RAY_MIRROR_Z, 6, 46, 130, 'left');
  r.mirror(half - 1, RAY_MIRROR_Z, 6, 46, 130, 'right');
  rayStands(r, half);
}

/** Depth of the sports shop try-on mirrors, between the back displays and the bike. */
const SENTAURO_MIRROR_Z = 60;

const KIT = [0xe4002b, 0x161616, 0xf5f5f5, 0x2e2e2e];
/** Every dumbbell plate, so a test can count the weights on the rack. */
export const DUMBBELL_PLATE_TINT = 0x3d3a37;
const YOGA = [0x8a6fc0, 0x4fb0c6, 0xf2c200];
const BACKPACKS = [0xe4002b, 0x161616, 0x1f6fd1];
const RACKET_HEAD = 0xc8e13a;
const FOOTBALL = 0xf5f5f5;
const BASKETBALL = 0xff7a1a;

/** A shoe table by the left side wall: six pairs laid out in a row on top, the shoes of the shoe wall's brands. */
function shoeTable(r: Room, x: number, z: number): void {
  r.solid(x, z, 64, 36, 34, 0, 'desk', 0x555555);
  SHOES.forEach((tint, i) => shoe(r, x + (i - (SHOES.length - 1) / 2) * 10, z, 34, tint));
}

/** Three shelves of dumbbells on a rack across the free floor, heavier pairs on the lower shelves. */
function dumbbellRack(r: Room, x: number, z: number): void {
  const span = 88;
  for (const side of [-1, 1]) r.box(x + side * span / 2, z, 2, 10, 84, 0, 'metal');
  [30, 52, 74].forEach((shelfY) => {
    r.box(x, z, span, 10, 1.6, shelfY, 'metal');
    for (let i = 0; i < 7; i++) {
      const load = 6 + ((i + shelfY) % 3) * 1.5;
      const dx = x + (i - 3) * 12;
      r.box(dx, z, 9, 1.6, 1.6, shelfY + load / 2 + 1.6, 'metal');
      for (const plate of [-4.6, 4.6]) r.box(dx + plate, z, 2.6, 6, load, shelfY + 1.6, 'charcoal', DUMBBELL_PLATE_TINT);
    }
  });
}

/** Rackets hung by their handles on a pegboard on the back wall, clear of the shoe wall and the kit. */
function racketPegboard(r: Room, x: number): void {
  r.box(x, 5, 56, 2, 56, 70, 'wood', 0xd8b878);
  for (const dx of [-6, 6, 18]) {
    r.box(x + dx, 8, 1.6, 1.6, 12, 84, 'charcoal', 0x161616);
    r.box(x + dx, 8, 11, 2, 15, 96, 'white', RACKET_HEAD);
  }
}

/** A low display block of backpacks, then one of balls: footballs and basketballs in a row. */
function backpacksAndBalls(r: Room, x: number, z: number, ballZ: number): void {
  r.box(x, z, 34, 14, 36, 0, 'wood', 0xb98a58);
  BACKPACKS.forEach((tint, i) => r.box(x + (i - 1) * 10, z, 12, 7, 17, 36, 'sofa', tint));
  r.box(x, ballZ, 34, 14, 36, 0, 'wood', 0xb98a58);
  [-10, 0, 10].forEach((dx, i) => r.box(x + dx, ballZ, 9, 9, 9, 36, 'white', i === 1 ? FOOTBALL : BASKETBALL));
}

/** Rolled yoga mats standing in a bin by the left wall. */
function yogaMatBin(r: Room, x: number, z: number): void {
  r.box(x, z, 40, 12, 6, 0, 'wood', 0xc5a078);
  YOGA.forEach((tint, i) => r.box(x + (i - 1) * 12, z, 8, 8, 11, 6, 'sofa', tint));
}

/** Water bottles lined up on the far end of the counter, away from the till. */
function waterBottles(r: Room, x: number): void {
  for (let i = 0; i < 4; i++) r.box(x + i * 7, COUNTER_Z, 4.4, 4.4, 14, 42, 'glass', 0x4fb0c6);
}

/** The dumbbell rack stands by the front of the right wall, clear of the bike, the sell table and the till. */
const DUMBBELL_RACK_Z = 232;

function sportsGoods(r: Room, half: number): void {
  shoeTable(r, 44 - half, 70);
  yogaMatBin(r, 44 - half, 36);
  dumbbellRack(r, half - 48, DUMBBELL_RACK_Z);
  racketPegboard(r, half - 52);
  backpacksAndBalls(r, 84, 80, 100);
  waterBottles(r, 26);
}

/**
 * Minotauro on the 288 unit inside of a 304 slot: shoes on the left wall, the kit over the till, rackets on the right
 * wall and the bike and the sell table on the right floor. The shoe wall and the rackets stand above the cashier's head.
 */
function sentauro(r: Room, half: number): void {
  shoeWall(r, -(half - 40), 76, [74, 102]);
  KIT.forEach((tint, i) => {
    const x = (i - 1.5) * 30;
    r.box(x, 9, 20, 3, 29, 83, 'white', tint);
    for (const side of [-1, 1]) r.box(x + side * 13, 9, 7, 3, 12, 99, 'white', tint);
    r.box(x, 11, 6, 1, 8, 94, 'white', i === 2 ? KIT[1] : KIT[2]);
  });
  till(r, 0, 110, 0x161616);
  const rackX = -(half - 49);
  for (const z of [133, 197]) {
    r.solid(rackX, z, 57, 42, 19, 0, 'charcoal');
    r.box(rackX, z + 20, 57, 3, 9, 19, 'white', 0xe4002b);
    r.box(rackX, z - 20, 57, 3, 9, 19, 'white', 0xe4002b);
    for (const dx of [-16, 0, 16]) {
      r.box(rackX + dx, z, 13, 13, 12, 19, 'white', z === 133 ? 0xff8a29 : 0xf5f5f5);
      r.box(rackX + dx, z + 7, 2, 1, 10, 20, 'charcoal');
    }
  }
  const displayX = half - 60;
  r.solid(displayX, 166, 46, 76, 9, 0, 'desk', 0x555555);
  r.box(displayX, 170, 34, 61, 1, 9, 'charcoal');
  for (const side of [-1, 1]) {
    r.box(displayX + side * 19, 136, 5, 5, 39, 9, 'wood', 0x888888);
    r.box(displayX + side * 19, 144, 5, 19, 4, 48, 'charcoal');
  }
  displayScreen(r, displayX, 135, 48, 26, 10, 0xb5edff);
  const bikeX = half - 20;
  r.solid(bikeX, 165, 28, 63, 6, 0, 'desk', 0x555555);
  r.box(bikeX, 146, 10, 20, 23, 6, 'charcoal');
  r.box(bikeX, 150, 4, 5, 17, 29, 'wood', 0xa8b1c2);
  r.box(bikeX, 154, 24, 5, 4, 46, 'charcoal');
  r.box(bikeX, 174, 5, 5, 29, 6, 'wood', 0xa8b1c2);
  r.box(bikeX, 175, 14, 15, 4, 35, 'charcoal');
  sportsGoods(r, half);
  r.mirror(-half + 1, SENTAURO_MIRROR_Z, 6, 46, 130, 'left');
  r.mirror(half - 1, SENTAURO_MIRROR_Z, 6, 46, 130, 'right');
}

/** A child mannequin is the adult model at this scale: about 48 units tall against 76 (tuning value). */
const CHILD_FIGURE_SCALE = 0.62;
/** Child figures stand at these |x| and at this depth from the back wall (units), on the floor behind the display tables. */
const CHILD_FIGURE_X = [66, 112] as const;
const CHILD_FIGURE_Z = 70;
const TOYS = [0xe4002b, 0x1f6fd1, 0x2f9e44, 0xf2c200, 0xff7ab0, 0xff7a1a];

/**
 * A little tunnel over the far rail of the toy train: two stone walls and a roof the engine (9 wide, 15 high over the rail)
 * passes through with room to spare, under a green hill with a tree. Look only; `client/test/toy-train.test.ts` drives the
 * whole loop through it.
 */
function addToyTunnel(r: Room, x: number, railZ: number): void {
  const length = 28;
  const stone = 0x9aa0a8;
  for (const side of [-1, 1]) r.box(x, railZ + side * 8, length, 3, 18, 32, 'white', stone);
  r.box(x, railZ, length, 16, 3, 50, 'white', 0x7d838c);
  for (const end of [-1, 1]) r.box(x + end * (length / 2 + 1), railZ, 2, 20, 6, 50, 'white', 0x6b7078);
  r.box(x, railZ, length - 2, 20, 6, 53, 'plant', 0x3f9b4a);
  r.box(x - 2, railZ, 16, 13, 5, 59, 'plant', 0x57b35f);
  r.box(x - 2, railZ, 2, 2, 4, 64, 'wood', 0x6b4a32);
  r.box(x - 2, railZ, 7, 7, 7, 68, 'plant', 0x2f8a3c);
}

function toDeBrinques(r: Room, half: number): void {
  const displayX = half * 0.57;
  till(r, 0, 110, 0xe4002b);
  // The lowest shelf would stand behind the cashier's head, so the cubby keeps the two above it.
  for (const y of [98, 122]) {
    r.box(0, 14, 2 * half - 16, 20, 3, y, 'wood', 0xfff3c4);
    for (const column of [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]) {
      const x = column * (half - 22) / 5;
      const tint = TOYS[(column + 5 + (y - 74) / 24) % TOYS.length];
      r.box(x, 14, 23, 14, 9, y + 3, 'white', tint);
      for (const dx of [-6, 6]) r.box(x + dx, 14, 5, 5, 2, y + 12, 'white', tint);
    }
  }
  r.solid(-displayX, 156, 98, 64, 18, 0, 'wood', 0xe5b96e);
  r.box(-displayX, 147, 69, 40, 12, 18, 'sofa', 0xffc885);
  for (const [dx, z, y, tint] of [[-31, 170, 18, 0x8a5a33], [0, 149, 30, 0xb57948], [31, 170, 18, 0xcc866d]]) {
    const x = -displayX + dx;
    r.box(x, z, 23, 20, 16, y, 'sofa', tint);
    r.box(x, z + 1, 17, 15, 13, y + 16, 'sofa', tint);
    for (const ear of [-7, 7]) r.box(x + ear, z, 6, 7, 6, y + 27, 'sofa', tint);
    r.box(x, z + 9, 7, 4, 5, y + 19, 'wood', 0xffdcab);
  }
  r.solid(displayX, 156, 106, 72, 28, 0, 'wood', 0xb98a58);
  r.box(displayX, 156, 102, 68, 2, 28, 'carpet', 0x2f9e44);
  for (const z of [135, 177]) {
    r.box(displayX, z, 81, 11, 1, 30, 'wood', 0x6b4a32);
    for (const rail of [-4, 4]) r.box(displayX, z + rail, 82, 1, 1, 31, 'metal');
  }
  for (const side of [-1, 1]) {
    r.box(displayX + side * 40, 156, 11, 31, 1, 30, 'wood', 0x6b4a32);
    for (const rail of [-4, 4]) r.box(displayX + side * 40 + rail, 156, 1, 43, 1, 31.1, 'metal');
  }
  addToyTunnel(r, displayX, 135);
  r.b.prop({ kind: 'toyTrain', x: r.ox + displayX, y: r.oy + 28, z: r.oz + 156, yaw: 0, halfX: 40, halfZ: 21 });
  // Children's mannequins on the open floor behind the tables, clear of the cashier's half of the till and of the browse spot.
  r.mannequin(-CHILD_FIGURE_X[1], CHILD_FIGURE_Z, 'front', outfit(0xf2c200, 0x1f6fd1, 0xe4002b), 0, CHILD_FIGURE_SCALE);
  r.mannequin(-CHILD_FIGURE_X[0], CHILD_FIGURE_Z, 'front', outfit(0xff7ab0, 0xff7ab0, 0xffffff, true), 0, CHILD_FIGURE_SCALE);
  r.mannequin(CHILD_FIGURE_X[0], CHILD_FIGURE_Z, 'front', outfit(0x2f9e44, 0x1f6fd1, 0xf2c200), 0, CHILD_FIGURE_SCALE);
  r.mannequin(CHILD_FIGURE_X[1], CHILD_FIGURE_Z, 'front', outfit(0xe4002b, 0xf2c200, 0xffffff, true), 0, CHILD_FIGURE_SCALE);
}

/** A pinned note is 0.6 thick and sinks 0.3 into its cork, so it touches the board with no gap and no coplanar faces. */
const NOTE_UNITS = 0.6;
const NOTE_SINK_UNITS = 0.3;

/** A cork pinboard on a side wall with notes pinned to it in a loose grid, about seven slots in ten. */
function pinboard(r: Room, side: -1 | 1, half: number, z1: number, z2: number, y1: number, y2: number, notes: readonly Hex[], seed: number): void {
  const rnd = seeded(seed);
  const cork = 0xd9b382;
  r.box(side * (half - SIDE_PANEL_UNITS / 2), (z1 + z2) / 2, SIDE_PANEL_UNITS, z2 - z1, y2 - y1, y1, 'white', cork);
  const noteX = side * (half - SIDE_PANEL_UNITS - (NOTE_UNITS - NOTE_SINK_UNITS) / 2);
  let index = 0;
  for (let z = z1 + 8; z + 6 <= z2; z += 13) {
    for (let y = y1 + 8; y + 6 <= y2; y += 15) {
      if (rnd() < 0.7) r.box(noteX, z, NOTE_UNITS + NOTE_SINK_UNITS, 9, 9, y, 'white', notes[index++ % notes.length]);
    }
  }
}

/** Stationery: back shelves, a till, a low table of paper goods by the right wall, and a pinboard or a notebook unit on each wall. */
function stationery(r: Room, half: number, trim: Hex, colors: readonly Hex[], pinboardOnLeft: boolean): void {
  wallShelves(r, 0, 10, 2 * half - 12, 14, 2, colors, 102, 0xf4efe4);
  till(r, 0, SMALL_TILL, trim);
  const shelfX = half - 20;
  r.solid(shelfX, 186, 28, 88, 34, 0, 'wood', trim);
  colors.forEach((color, index) => {
    r.box(shelfX, 154 + index * 12, 20, 10, 5 + index, 34, 'white', color);
  });
  if (pinboardOnLeft) pinboard(r, -1, half, 60, 130, 40, 110, colors, 105);
  else sideWallUnit(r, -1, half, 60, 130, [40, 70, 100], 0xf4efe4, goodsItem(colors, 103, [14, 17]));
  sideWallUnit(r, 1, half, 60, 130, [40, 70, 100], 0xf4efe4, goodsItem(colors, 104, [14, 17]));
}

/** The gift colours on each design shop's shelves, table and stands (boxed gadgets, mugs, cushions and plush toys), and the tint of its display table. */
export const GIFT_SHOPS: Readonly<Record<GiftBoutique, { readonly gifts: readonly Hex[]; readonly table: Hex }>> = {
  lendarium: { gifts: [0xff5a5f, 0xffc93c, 0x2ec4b6, 0x7b5cff, 0xff8fb1, 0x3a86ff], table: 0x0f6e78 },
  'tique-toque': { gifts: [0xd9773a, 0x7a8f5c, 0xe8d5b0, 0x3b5b7a, 0xb84a3c, 0x9c7a5b], table: 0x3a3a3a },
};

/** A small design and gift shop: boxed gifts on the back shelves, a table of mugs and desk lamps in the middle, plush toys on the side stands and the till. */
function gifts(r: Room, half: number, shop: GiftBoutique, accent: Hex): void {
  const { gifts: GIFTS, table } = GIFT_SHOPS[shop];
  wallShelves(r, 0, 10, 2 * half - 12, 14, 4, GIFTS, 91, 0xf7f3ea);
  till(r, 0, SMALL_TILL, accent);
  r.solid(0, 182, 96, 40, 30, 0, 'wood', table);
  [-36, -18, 0, 18, 36].forEach((x, i) => {
    r.box(x, 174, 8, 8, 10, 30, 'white', GIFTS[i % GIFTS.length]);
    r.box(x, 190, 3, 3, 14, 30, 'metal');
    r.box(x, 190, 12, 12, 8, 44, 'lamp');
  });
  for (const side of [-1, 1]) {
    r.solid(side * 66, 150, 24, 56, 30, 0, 'desk', 0xf7f3ea);
    for (const z of [140, 160]) {
      const tint = GIFTS[(side > 0 ? 2 : 0) + (z === 140 ? 0 : 3)];
      r.box(side * 66, z, 12, 10, 12, 30, 'sofa', tint);
      for (const ear of [-4, 4]) r.box(side * 66 + ear, z, 4, 4, 4, 42, 'sofa', tint);
    }
  }
}

/** iPera's phone boxes on the back shelves: white, silver, graphite and a pale blue. */
const PHONE_BOXES: readonly Hex[] = [0xf5f5f7, 0xd9dde3, 0x2b2f36, 0x9fd3ff];
const ALUMINIUM = 0xc9ced6;
const LIGHT_WOOD = 0xd9b382;
const SCREEN_BLUE = 0x9fd3ff;

/** A phone standing on its edge on the table, its screen turned to the aisle (+z). */
function phone(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 7, 1.4, 12, y, 'charcoal', 0x1b1b1b);
  r.box(x, z + 0.8, 6, 0.4, 10, y + 1, 'phoneScreen', SCREEN_BLUE);
}

/** The pear of the iPera sign in graphite, the colour of its logo. */
const PEAR_GRAPHITE = 0x2b2f36;
const PEAR_THICKNESS = 0.2;

/** The store's pear, as the sign draws it: a round base, a smaller top and a stem. Drawn on the face at z, towards -z, centred on x over y. */
function pear(r: Room, x: number, z: number, y: number): void {
  const parts = [
    { w: 3.6, h: 2.6, y: 0 },
    { w: 2.2, h: 1.8, y: 2.6 },
    { w: 0.5, h: 1, y: 4.4 },
  ];
  for (const part of parts) r.box(x, z - PEAR_THICKNESS / 2, part.w, PEAR_THICKNESS, part.h, y + part.y, 'white', PEAR_GRAPHITE);
}

/** A laptop open on the table, its lid standing at the back edge with the screen toward the aisle. */
export function laptopBody(r: Room, x: number, z: number, y: number, screen: Hex): void {
  r.box(x, z, 20, 13, 1, y, 'metal', ALUMINIUM);
  r.box(x, z - 6, 20, 1, 13, y + 1, 'metal', ALUMINIUM);
  r.box(x, z - 5.4, 18, 0.4, 11, y + 2, 'screen', screen);
}

/** iPera's laptop: a laptop body with the store's pear on the back of the lid. */
export function laptop(r: Room, x: number, z: number, y: number): void {
  laptopBody(r, x, z, y, SCREEN_BLUE);
  pear(r, x, z - 6.5, y + 5.2);
}

/** A tablet propped flat on the table, screen up. */
function tablet(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 12, 8, 0.8, y, 'charcoal', 0x2b2f36);
  r.box(x, z, 10.4, 6.4, 0.2, y + 0.8, 'phoneScreen', SCREEN_BLUE);
}

/** A watch on a slim steel stand, its face up. */
function watchStand(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 3, 3, 12, y, 'metal', ALUMINIUM);
  r.box(x, z, 5, 5, 1.6, y + 12, 'glass', 0x1b1b1b);
}

/** Earbuds in a tray on the table. */
function earbuds(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 16, 10, 1, y, 'white', 0xf5f5f7);
  for (const dx of [-4, 4]) r.box(x + dx, z, 2, 2, 2, y + 1, 'white', 0xffffff);
}

/**
 * iPera, a white minimalist store: phones in boxes on the back shelves, light wood tables of phones and earbuds at the
 * sides, laptops and tablets on the table in front, and watches on stands. The middle stays open for the browse spot.
 */
function ipera(r: Room, half: number): void {
  wallShelves(r, 0, 10, 2 * half - 16, 14, 2, PHONE_BOXES, 71, 0xf2f3f5);
  till(r, 0, SMALL_TILL, ALUMINIUM);
  const table = half / 2;
  for (const x of [-table, table]) {
    r.solid(x, 150, 44, 56, 30, 0, 'wood', LIGHT_WOOD);
    for (const dx of [-12, 0, 12]) phone(r, x + dx, 140, 30);
  }
  earbuds(r, table, 166, 30);
  laptop(r, -table, 166, 30);
  tablet(r, table, 128, 30);
  for (const x of [-half + 22, half - 22]) watchStand(r, x, 110, 0);
  // Phone boxes on the side walls, and a row of lit screens above the back wall's own screen and the grille.
  for (const side of [-1, 1] as const) sideWallUnit(r, side, half, 40, 100, [40, 70, 100], 0xf2f3f5, goodsItem(PHONE_BOXES, 79 + side, [9, 12]));
  // Centred on the back wall's front face, so each screen sinks 0.6 into the wall and shows no gap.
  for (const x of [-112, -84, -56, 56, 84, 112]) r.box(x, BACK_WALL_DEPTH, 16, 1.2, 12, 118, 'screen', SCREEN_BLUE);
}

const MULTISHOP_RED = 0xd71f26;
const MULTISHOP_WHITE = 0xffffff;
/** The boxes on Multishop's shelves: red and white appliances, black and steel ones. */
const MULTISHOP_GOODS = [MULTISHOP_RED, MULTISHOP_WHITE, 0x1b1b1b, 0xc0c4cc] as const;

/** A small kitchen appliance: a white air fryer with a red lid and a window in the basket. */
function airFryer(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 14, 12, 10, y, 'white', MULTISHOP_WHITE);
  r.box(x, z, 14, 12, 2, y + 10, 'white', MULTISHOP_RED);
  r.box(x, z + 6.2, 8, 0.4, 5, y + 3, 'glass', 0x1b1b1b);
}

/** A blender: a black base under a glass jar with a red lid. */
function blender(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 9, 9, 4, y, 'charcoal', 0x1b1b1b);
  r.box(x, z, 8, 8, 12, y + 4, 'glass', 0xcfe7ff);
  r.box(x, z, 8.5, 8.5, 1.2, y + 16, 'white', MULTISHOP_RED);
}

/** A microwave on a table: a white body, a dark window on the left and a control panel on the right. */
function microwave(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 20, 14, 11, y, 'white', MULTISHOP_WHITE);
  r.box(x - 3, z + 7.2, 11, 0.4, 7, y + 2, 'glass', 0x1b1b1b);
  r.box(x + 6.5, z + 7.2, 5, 0.4, 8, y + 1.5, 'charcoal', 0x2b2f36);
}

/** A steel toaster with two slots on top and a lever at its side. */
function toaster(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 14, 8, 8, y, 'metal', 0xc0c4cc);
  for (const dx of [-3.2, 3.2]) r.box(x + dx, z, 5.5, 0.6, 0.4, y + 8, 'charcoal', 0x1b1b1b);
  r.box(x + 7.4, z, 0.8, 1.6, 3, y + 3, 'charcoal', 0x1b1b1b);
}

/** A steel kettle on a black base, with a black lid and handle. */
function kettle(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 9, 9, 2, y, 'charcoal', 0x1b1b1b);
  r.box(x, z, 8, 8, 10, y + 2, 'metal', 0xc0c4cc);
  r.box(x, z, 4, 4, 1.5, y + 12, 'charcoal', 0x1b1b1b);
  r.box(x + 5.2, z, 1.4, 3, 8, y + 3, 'charcoal', 0x1b1b1b);
}

/** A drip coffee maker: a black column at the back, a brewing head over a glass pot. */
function coffeeMaker(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 12, 12, 1.6, y, 'charcoal', 0x1b1b1b);
  r.box(x, z - 4, 12, 4, 16, y + 1.6, 'charcoal', 0x1b1b1b);
  r.box(x, z - 1, 12, 8, 3, y + 14.6, 'charcoal', 0x1b1b1b);
  r.box(x, z + 2, 6, 6, 8, y + 1.8, 'glass', 0xcfe7ff);
  r.box(x, z + 2, 6.4, 6.4, 1.2, y + 9.8, 'charcoal', 0x1b1b1b);
}

/** A red stand mixer: a base, a neck at the back, a head over a steel bowl. */
function standMixer(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 10, 13, 2.5, y, 'white', MULTISHOP_RED);
  r.box(x, z - 4, 5, 4, 12, y + 2.5, 'white', MULTISHOP_RED);
  r.box(x, z - 1, 8, 11, 5, y + 11, 'white', MULTISHOP_RED);
  r.box(x, z + 2.5, 8, 8, 6, y + 2.5, 'metal', 0xc0c4cc);
}

/** A rice cooker: a cream body and lid with a black knob and a red panel on the front. */
function riceCooker(r: Room, x: number, z: number, y: number): void {
  r.box(x, z, 12, 12, 9, y, 'white', MULTISHOP_WHITE);
  r.box(x, z, 12.4, 12.4, 2, y + 9, 'white', 0xf2eadb);
  r.box(x, z, 2, 2, 1.4, y + 11, 'charcoal', 0x1b1b1b);
  r.box(x, z + 6.2, 6, 0.4, 2, y + 3, 'white', MULTISHOP_RED);
}

/** A tall fridge with a seam between its two doors and a handle on each. */
function fridge(r: Room, x: number, z: number): void {
  r.box(x, z, 24, 22, 62, 0, 'white', 0xe9ecef);
  r.box(x, z + 11.1, 24, 0.4, 0.6, 40, 'charcoal', 0x2b2f36);
  r.box(x + 8, z + 11.6, 1.2, 1, 10, 42, 'metal', 0xc0c4cc);
  r.box(x + 8, z + 11.6, 1.2, 1, 14, 20, 'metal', 0xc0c4cc);
}

/** A front loading washing machine: a white body, a round window and a dark control strip. */
function washer(r: Room, x: number, z: number): void {
  r.box(x, z, 20, 20, 26, 0, 'white', MULTISHOP_WHITE);
  r.box(x, z + 10.1, 20, 0.4, 5, 21, 'charcoal', 0x2b2f36);
  r.box(x, z + 10.2, 11, 0.4, 11, 5, 'glass', 0x1b1b1b);
}

/** A tower fan: a slim white column on a round base, with a dark grille down its front. */
function towerFan(r: Room, x: number, z: number): void {
  r.box(x, z, 12, 12, 2, 0, 'white', 0xf2f2f2);
  r.box(x, z, 7, 7, 40, 2, 'white', 0xf2f2f2);
  r.box(x, z + 3.6, 4, 0.4, 32, 6, 'charcoal', 0x2b2f36);
}

/** A split air conditioner high on a side wall: a white case with a dark louvre along its lower edge. */
function splitAir(r: Room, side: -1 | 1, z: number, half: number): void {
  r.box(side * (half - 5), z, 8, 34, 14, 140, 'white', MULTISHOP_WHITE);
  r.box(side * (half - 8.9), z, 0.6, 30, 2.5, 141, 'charcoal', 0x2b2f36);
}

/** What the upper back shelf holds, in order: the small kitchen appliances, each within 14 by 12 units. */
const SHELF_APPLIANCES = [airFryer, toaster, coffeeMaker, riceCooker, kettle, standMixer, blender] as const;
const SHELF_PITCH_UNITS = 13;

/** A treadmill on the floor: a dark deck and belt, and a console with a screen at its rear end. */
function treadmill(r: Room, x: number, z: number): void {
  r.box(x, z, 26, 66, 4, 0, 'charcoal', 0x2b2f36);
  r.box(x, z, 22, 60, 1, 4, 'charcoal', 0x161616);
  r.box(x, z - 32, 26, 3, 40, 0, 'metal', ALUMINIUM);
  r.box(x, z - 30.3, 14, 0.4, 8, 30, 'screen', SCREEN_BLUE);
}

/** An upright vacuum cleaner standing on the floor. */
function vacuum(r: Room, x: number, z: number): void {
  r.box(x, z, 12, 12, 40, 0, 'white', MULTISHOP_WHITE);
  r.box(x, z, 12.6, 12.6, 6, 22, 'white', MULTISHOP_RED);
}

/** A demonstration TV hung on a side wall, its screen turned into the room. */
function demoTv(r: Room, side: -1 | 1, z: number, y: number, half: number): void {
  r.box(side * (half - 1), z, 2, 36, 20, y, 'charcoal', 0x161616);
  r.box(side * (half - 2.8), z, 0.6, 32, 16, y + 2, 'screen', SCREEN_BLUE);
}

/**
 * Multishop, a red and white gadget store: air fryers and blenders on two tables, a treadmill and a vacuum on the floor,
 * demonstration TVs on the side walls and red and white shelves at the back.
 */
function multishop(r: Room, half: number): void {
  wallShelves(r, 0, 10, 2 * half - 16, 14, 2, [MULTISHOP_RED, MULTISHOP_WHITE, 0x1b1b1b, 0xc0c4cc], 72, 0xfbfbfb);
  till(r, 0, SMALL_TILL, MULTISHOP_RED);
  const table = half / 2;
  r.solid(-table, 170, 44, 50, 30, 0, 'white', 0xf2f2f2);
  airFryer(r, -table - 10, 157, 30);
  airFryer(r, -table + 10, 157, 30);
  microwave(r, -table, 182, 30);
  r.solid(table, 170, 44, 50, 30, 0, 'white', 0xf2f2f2);
  blender(r, table - 14, 157, 30);
  kettle(r, table, 157, 30);
  coffeeMaker(r, table + 14, 157, 30);
  standMixer(r, table - 8, 182, 30);
  riceCooker(r, table + 10, 182, 30);
  treadmill(r, -table, 100);
  vacuum(r, table, 100);
  // Floor standing appliances against the side walls, below the demonstration TVs, and a split air conditioner above each.
  fridge(r, -half + 14, 140);
  towerFan(r, -half + 12, 104);
  washer(r, half - 14, 170);
  for (const side of [-1, 1] as const) splitAir(r, side, 150, half);
  demoTv(r, -1, 180, 110, half);
  demoTv(r, 1, 120, 110, half);
  // Appliances on both side walls, in front of the demonstration TVs, and a row of boxes on the upper back wall.
  for (const side of [-1, 1] as const) sideWallUnit(r, side, half, 28, 92, [40, 70, 100], 0xfbfbfb, goodsItem(MULTISHOP_GOODS, 73 + side));
  for (const [x1, x2] of [[-120, -26], [26, 120]] as const) {
    r.box((x1 + x2) / 2, 11, x2 - x1, 14, 2, 128, 'desk', 0xfbfbfb);
    let slot = 0;
    for (let x = x1 + SHELF_PITCH_UNITS / 2 + 1; x + SHELF_PITCH_UNITS / 2 <= x2; x += SHELF_PITCH_UNITS) {
      SHELF_APPLIANCES[(slot++ + (x1 < 0 ? 0 : 3)) % SHELF_APPLIANCES.length](r, x, 11, 130);
    }
  }
}

const BOUTIQUES: Record<BoutiqueBrand, Boutique> = {
  pandorgas: { paint: 0xfaf3f6, trim: 0xe77aa6, floor: 0xf4eef1, browseX: 20, dress: pandorgas },
  lucciano: { paint: 0xf6e9bd, trim: 0x1c3a6b, floor: 0xe7d6a2, browseX: 0, dress: lucciano },
  'pe-leve': { paint: 0xeef4ef, trim: PE_LEVE_TRIM, floor: 0xdbe5dd, browseX: 0, dress: peLeve, vent: { y: 158, height: 24 } },
  essencia: { paint: 0xf8eff4, trim: 0x7a2f5a, floor: 0xeedbe5, browseX: 0, dress: essencia },
  samsong: { paint: 0xeef1f8, trim: 0x1428a0, floor: 0xdfe3ec, browseX: 0, dress: samsong },
  'ray-bao': { paint: 0xf7f4f1, trim: 0xd71f26, floor: 0xe7e1da, browseX: 0, dress: rayBao },
  'linha-fina': {
    paint: 0xf2eee4, trim: 0x30544e, floor: 0xe4e0d4, browseX: 0,
    dress: (r, half) => stationery(r, half, 0x30544e, [0x30544e, 0xd1a465, 0xb45d53, 0xe4e0d4], true),
  },
  'papel-e-cor': {
    paint: 0xf6efe4, trim: 0x7b3d54, floor: 0xf0dfcf, browseX: 0,
    dress: (r, half) => stationery(r, half, 0x7b3d54, [0x7b3d54, 0xedb454, 0x448da3, 0xe58f79], false),
  },
  sentauro: { paint: 0xefefef, trim: 0xe4002b, floor: 0xcfcfcf, browseX: 0, dress: sentauro },
  'to-de-brinques': { paint: 0xfff8d9, trim: 0x1f6fd1, floor: 0xf2c200, browseX: 0, dress: toDeBrinques },
  lendarium: { paint: 0xfdfaf2, trim: 0x0f6e78, floor: 0xe9e2d3, browseX: 0, dress: (r, half) => gifts(r, half, 'lendarium', 0xffc93c) },
  'tique-toque': { paint: 0xf4efe6, trim: 0x3a3a3a, floor: 0xcfb894, browseX: 0, dress: (r, half) => gifts(r, half, 'tique-toque', 0xd9773a) },
  multishop: { paint: 0xfbf7f7, trim: MULTISHOP_RED, floor: 0xe9e4e4, browseX: 0, dress: multishop },
  ipera: { paint: 0xf7f8fa, trim: ALUMINIUM, floor: 0xe8e4dc, browseX: 0, dress: ipera },
};

/** The grille over the back wall unless a shop's shelves need its room, as `Boutique.vent` says. */
const DEFAULT_VENT = { y: 152, height: 30 } as const;

/** Shell of the room: paint, floor, baseboard, a lamp and a ceiling slab that hides the roof gap. */
function shell(r: Room, half: number, spec: Boutique): void {
  r.box(0, SHOP_DEPTH / 2, 2 * half, SHOP_DEPTH - 8, 0.5, 0, 'tile', spec.floor);
  r.box(0, BACK_WALL_DEPTH / 2, 2 * half, BACK_WALL_DEPTH, CEILING - 6, 0, 'white', spec.paint);
  r.box(0, 2, 2 * half, 3.4, 8, 0, 'white', spec.trim);
  r.box(0, SHOP_DEPTH / 2, 2 * half, SHOP_DEPTH - 8, 3, CEILING - 3, 'white', spec.paint);
  for (const x of [-half / 2, half / 2]) {
    r.box(x, 150, 60, 6, 1.4, CEILING - 4.4, 'lamp');
    r.lamp(x, 150, CEILING - 4.4);
  }
}

/** The lintel closes the gap between the doorway and the roof; the sign hangs on it, clear of the doorway. */
function facade(b: MapBuilder, x1: number, x2: number, brand: BoutiqueBrand, spec: Boutique): void {
  const z = FACADE_Z + 8;
  const cx = (x1 + x2) / 2;
  const top = ROOF - DECK3;
  b.deco(x1, DECK3 + DOORWAY_HEIGHT, z, x2, DECK3 + top, z + 2, 'white', spec.paint);
  b.deco(x1, DECK3 + DOORWAY_HEIGHT, z + 2, x2, DECK3 + DOORWAY_HEIGHT + LINTEL_TRIM, z + 3, 'white', spec.trim);
  b.deco(cx - SIGN_WIDTH / 2, DECK3 + DOORWAY_HEIGHT + LINTEL_TRIM + 4, z + 2, cx + SIGN_WIDTH / 2, DECK3 + DOORWAY_HEIGHT + LINTEL_TRIM + 4 + SIGN_WIDTH / 2, z + 4, brandMat(brand));
}

/** Which of its two partitions a shop builds; the neighbour that shares one builds it. */
export interface Walls {
  readonly left: boolean;
  readonly right: boolean;
}

/** A boutique between the partitions centred on `x1` and `x2`, whose short returns frame the open doorway. */
export function boutiqueShop(b: MapBuilder, brand: BoutiqueBrand, x1: number, x2: number, walls: Walls): void {
  const spec = BOUTIQUES[brand];
  const cx = (x1 + x2) / 2;
  const half = (x2 - x1) / 2 - WALL_THICK / 2;
  if (walls.left) b.wallZ(-Z, FACADE_Z, x1, WALL_THICK, SHOP_WALL_HEIGHT, 'white', [], DECK3);
  if (walls.right) b.wallZ(-Z, FACADE_Z, x2, WALL_THICK, SHOP_WALL_HEIGHT, 'white', [], DECK3);
  const returnWidth = Math.min(RETURN_WIDTH, (x2 - x1) / 6);
  b.block(x1 + returnWidth / 2, FACADE_Z, returnWidth, WALL_THICK, SHOP_WALL_HEIGHT, 'white', DECK3);
  b.block(x2 - returnWidth / 2, FACADE_Z, returnWidth, WALL_THICK, SHOP_WALL_HEIGHT, 'white', DECK3);
  const r = new Room(b, cx, DECK3, -Z);
  shell(r, half, spec);
  spec.dress(r, half);
  r.staff(0, CASHIER_Z, 'front', 'cashier', brand);
  const vent = spec.vent ?? DEFAULT_VENT;
  r.vent(0, vent.y, BACK_WALL_DEPTH, 'front', 44, vent.height);
  placeStoreScreen(r, brand);
  facade(b, x1, x2, brand, spec);
  saleEasel(b, brand, x2 - 24, DECK3);
  saleRibbon(b, brand, cx, DECK3 + DOORWAY_HEIGHT + 5, FACADE_Z + 12, 72);
  b.interior(cx + spec.browseX, DECK3, -Z + 142);
  b.delivery(cx + spec.browseX, DECK3, -Z + 142, STORE_BRANDS[brand].name);
  b.landmark(`${STORE_BRANDS[brand].name} (Mirante)`, cx, -Z + 152);
}
