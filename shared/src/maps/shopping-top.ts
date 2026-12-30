import { saleRibbon } from './shopping-scenery.ts';
import { brandMat, STORE_BRANDS, type FloorBrand, type ShopBrand, type StoreBrand } from './brands.ts';
import { boutiqueShop, DOORWAY_HEIGHT, SHOP_WALL_HEIGHT, type CornerBoutique, type GiftBoutique, type LargeBoutique, type LoungeBoutique, type SmallBoutique } from './shopping-boutiques.ts';
import { GLASS_INSET_UNITS, type MapBuilder } from './builder.ts';
import { LIFT_DOOR_HEIGHT_UNITS } from '../lift.ts';
import { CAMERA_ARM_UNITS } from './security-camera.ts';
import { BAY_ESCALATORS, BAY_FOOT_Z, BAY_TOP_Z, CAMERA_HEIGHT_UNITS, CAMERA_PILLARS, CAMERA_SWEEP_RADIANS, DECK, DECK3, FACADE_Z, GALLERY_Z, LIFT_MAX_X, LIFT_MAX_Z, LIFT_MIN_X, LIFT_MIN_Z, LIFT_WALL, RAIL, ROOF, SLAB, TOP_X, X, Z } from './shopping-levels.ts';
import { Room } from './room.ts';
import { dressStore, storeAccent, STORE_HALF_WIDTH, TILL_HEIGHT } from './shopping-stores.ts';
import type { EscalatorTravel } from './types.ts';

/**
 * The top floor of Shopping Valhalla, "Mirante": a gallery over the food court that looks out over the atrium, with a
 * supply stand in the middle. Authored for the north half inside `b.mirrored`. Two stair bays at the ends of the strip
 * (escalators between the food court deck and the top floor) and the glass lift near the middle connect it.
 */

/** Doorway in the front rail for the lift: the shaft walls stand just outside it. */
export const LIFT_GAP_HALF = 62;
/** The lime strip along each slab edge stops this far (units) in front of the gallery: the lift posts end 3 units out, and a longer strip would share their front plane. */
const LIFT_STRIP_DEPTH_UNITS = 2.5;
const HOPPABLE_HEDGE = 10;
const LOW_HEDGE = 22;
const BOARD = 104;
const PAINT = 0xe9edf2;

/** Where the supply stand is, on the middle of the north half of the top floor. */
export const SUPPLY_STAND = { x: 0, z: -880 } as const;

const ESCALATOR_SIDE = 80;

/** Escalator climbing toward -z from the deck to the top floor, with glass sides and a steel handrail. */
export function bayEscalator(b: MapBuilder, x1: number, x2: number, travel: EscalatorTravel): void {
  b.escalator(x1, x2, BAY_TOP_Z, BAY_FOOT_Z, '-z', DECK3 - DECK, travel, 'metal', DECK);
  const steps = Math.ceil((DECK3 - DECK) / 16);
  const depth = (BAY_FOOT_Z - BAY_TOP_Z) / steps;
  for (let i = 0; i < steps; i++) {
    const top = DECK + ((DECK3 - DECK) * (i + 1)) / steps;
    const near = BAY_FOOT_Z - depth * i;
    const far = near - depth;
    for (const [a, c] of [[x1 - 6, x1], [x2, x2 + 6]] as const) {
      // The client draws the sides as straight panes over these stepped blockers.
      b.add(a, top, far, c, top + ESCALATOR_SIDE, near, 'glass', { shoot: true, visible: false });
    }
  }
}

function glassRail(b: MapBuilder, x1: number, z1: number, x2: number, z2: number): void {
  b.glassWall(x1, DECK3, z1, x2, DECK3 + RAIL, z2, true);
  b.deco(x1 - 1, DECK3 + RAIL, z1 - 1, x2 + 1, DECK3 + RAIL + 4, z2 + 1, 'metal');
}

function planter(b: MapBuilder, x: number, z: number, w: number, d: number, hedge = HOPPABLE_HEDGE): void {
  b.block(x, z, w, d, 26, 'tile', DECK3, { tint: 0xd8d2c4 });
  b.block(x, z, w - 8, d - 8, hedge, 'plant', DECK3 + 26);
}

function board(b: MapBuilder, x: number, z: number, length: number, brand: StoreBrand): void {
  b.block(x, z, 20, length, BOARD, 'white', DECK3, { tint: PAINT });
  b.deco(x - 10.6, DECK3 + BOARD * 0.4, z - length * 0.45, x + 10.6, DECK3 + BOARD * 0.4 + length * 0.45, z + length * 0.45, brandMat(brand));
}

/** A lounge sofa with its back to `back` (-1 toward -z, 1 toward +z). */
function sofa(b: MapBuilder, x: number, z: number, back: -1 | 1): void {
  b.block(x, z, 150, 54, 24, 'sofa', DECK3);
  b.block(x, z + back * 22, 150, 10, 46, 'sofa', DECK3 + 24);
  for (const side of [-1, 1]) b.block(x + side * 70, z, 10, 54, 40, 'sofa', DECK3 + 24);
}

/** The stand, a low dais with waist-high planters beside it that a crouching player hides behind: strong to take, but in the open. */
function supplyStand(b: MapBuilder): void {
  const { x, z } = SUPPLY_STAND;
  b.block(x, z, 104, 104, 10, 'tile', DECK3, { tint: 0x2b2f36 });
  for (const [dx, dz] of [[-96, -40], [96, -40], [-96, 40], [96, 40]] as const) planter(b, x + dx, z + dz, 40, 80, LOW_HEDGE);
  b.supply(x, DECK3, z);
  b.light(x, DECK3 + 120, z, '#b6ff4a');
  b.landmark('Suprimentos do Mirante', x, z, DECK3);
}

/** Full-length corner mirrors on the back wall: the glass stops this far (units, tuning value) short of each stretch's ends. */
const MIRROR_END_MARGIN_UNITS = 16;
/** The glass's bottom above the gallery floor and its height (units, tuning values): a whole-length panel, clear of the floor. */
const MIRROR_BOTTOM_UNITS = 16;
const MIRROR_HEIGHT_UNITS = 160;

function lounge(b: MapBuilder): void {
  for (const [x, z, brand] of [[-1120, -1010, 'zarra'], [-340, -1090, 'siya']] as const) {
    board(b, x, z, 168, brand);
  }
  sofa(b, 504, -1060, 1);
  sofa(b, 954, -1032, -1);
  b.block(734, -1064, 100, 60, 26, 'wood', DECK3);
  b.interior(734, DECK3, -1118);
  // The shops dress their own back walls, so the mirrors take only the stretches where no shop stands.
  const back = new Room(b, 0, 0, 0);
  for (const [x1, x2] of [[-TOP_X, SMALL_SLOT[0]], [LARGE_PARTITIONS[3], TOP_X]] as const) {
    back.mirror((x1 + x2) / 2, -Z + 1, DECK3 + MIRROR_BOTTOM_UNITS, x2 - x1 - 2 * MIRROR_END_MARGIN_UNITS, MIRROR_HEIGHT_UNITS, 'back');
  }
  for (const x of [-1000, -500, 0, 500, 1000]) b.deco(x - 120, ROOF - 3, -Z + 40, x + 120, ROOF, -700, 'white', 0xfff6df);
  b.deco(-X + 2, DECK3 + 90, -1000, -X + 4, DECK3 + 250, -820, 'logo');
  b.deco(X - 4, DECK3 + 90, -1000, X - 2, DECK3 + 250, -820, 'eitri');
}

/** Short ad panels interrupt standing sightlines, with low planters between them. */
function cover(b: MapBuilder): void {
  const boards: readonly (readonly [number, number, StoreBrand])[] = [
    [-1080, -822, 'burguer-rei'], [-576, -780, 'sm'],
    [-304, -974, 'siya'], [430, -800, 'brenner'], [304, -990, 'americas'],
    [680, -980, 'mequi'], [1080, -832, 'panturrilha'],
  ];
  for (const [x, z, brand] of boards) board(b, x, z, 108, brand);
  // Each sits beside its ad board (the 200 by 20 slabs in `topFloor`), never inside it: a hedge buried in a board shows as a green patch in its face.
  for (const [x, z] of [[-940, -704], [-320, -704], [467, -704], [1075, -704]] as const) {
    planter(b, x, z, 118, 36, 58);
  }
  for (const [x, z] of [[-880, -796], [560, -880], [880, -796]] as const) {
    planter(b, x, z, 28, 120, 66);
  }
  for (const x of [-250, 250]) {
    planter(b, x, -780, 28, 88);
  }
}

/** Pillars that carry the roof; the food court ones below carry this slab. */
function pillars(b: MapBuilder): void {
  for (const [i, px] of [-760, -200, 200, 760].entries()) {
    b.block(px, -696, 40, 40, ROOF - DECK3, 'white', DECK3);
    b.prop({ kind: 'speaker', x: px, y: DECK3 + 72, z: -696 + 28, yaw: 0, station: 'shopping' });
    if ((CAMERA_PILLARS.mirante as readonly number[]).includes(i)) {
      b.prop({ kind: 'securityCamera', x: px, y: DECK3 + CAMERA_HEIGHT_UNITS, z: -696 + 20 + CAMERA_ARM_UNITS, yaw: Math.PI, sweep: CAMERA_SWEEP_RADIANS });
    }
  }
}

/** The landmark stands on the deck in front of the foot: on the ramp itself no floor is near its x,z. */
const BAY_LANDMARK_AHEAD_UNITS = 48;

function bay(b: MapBuilder, x1: number, x2: number, travel: EscalatorTravel, sign: 1 | -1): void {
  bayEscalator(b, x1, x2, travel);
  const inner = sign * TOP_X;
  const wall = sign * X;
  b.add(Math.min(inner, wall), DECK, -Z, Math.max(inner, wall), DECK3, BAY_TOP_Z, 'tile', { tint: 0xd8d2c4 });
  b.landmark(sign > 0 ? 'Escada rolante para o Mirante' : 'Escada rolante do Mirante', (x1 + x2) / 2, BAY_FOOT_Z + BAY_LANDMARK_AHEAD_UNITS, DECK);
  const [lo, hi] = sign > 0 ? [inner - 4, inner] : [inner, inner + 4];
  glassRail(b, lo, GALLERY_Z, hi, BAY_TOP_Z);
  for (const [a, c] of sign > 0 ? [[TOP_X, x1 - 6], [x2 + 6, X]] as const : [[-X, x1 - 6], [x2 + 6, -TOP_X]] as const) {
    glassRail(b, a, BAY_TOP_Z - 4, c, BAY_TOP_Z);
  }
}

const LEVEL_SIGN_WIDTH = 110;
/** Gap between a doorway's top and the level sign above it (units): clears the drawn lintel and its lamp, which reach 11 over the doorway. */
const LEVEL_SIGN_GAP = 14;

/** A sign over each doorway of the lift naming the floor it opens on, facing the walkway that leads to it. */
function levelSigns(b: MapBuilder, x0: number, x1: number, zFront: number, zBack: number): void {
  const cx = (x0 + x1) / 2;
  const half = LEVEL_SIGN_WIDTH / 2;
  const sign = (floor: number, z: number, brand: FloorBrand): void => {
    const y = floor + LIFT_DOOR_HEIGHT_UNITS + LEVEL_SIGN_GAP;
    b.deco(cx - half, y, z - 1, cx + half, y + half, z + 1, brandMat(brand));
  };
  sign(0, zBack + 1, 'piso-terreo');
  sign(DECK, zFront - 1, 'piso-1');
  sign(DECK3, zFront - 1, 'piso-mirante');
}

/**
 * The glass lift: a shaft of glass walls against the atrium edge, the field that carries riders, and the prop that
 * draws the cab. Ground floor riders get in from the atrium; the doorways of the food court and the Mirante open
 * onto their floors across the edge, where the rails leave a gap.
 */
function liftShaft(b: MapBuilder): void {
  const doorTop = LIFT_DOOR_HEIGHT_UNITS;
  const wall = (x1: number, z1: number, x2: number, z2: number, y1: number, y2: number): void => b.glassWall(x1, y1, z1, x2, y2, z2, false);
  const x0 = LIFT_MIN_X - LIFT_WALL;
  const x1 = LIFT_MAX_X + LIFT_WALL;
  const zFront = LIFT_MIN_Z - LIFT_WALL;
  const zBack = LIFT_MAX_Z + LIFT_WALL;
  wall(x0, zFront, LIFT_MIN_X, zBack, 0, ROOF);
  wall(LIFT_MAX_X, zFront, x1, zBack, 0, ROOF);
  wall(x0, LIFT_MAX_Z, x1, zBack, doorTop, ROOF);
  wall(x0, zFront, x1, LIFT_MIN_Z, 0, DECK);
  wall(x0, zFront, x1, LIFT_MIN_Z, DECK + doorTop, DECK3);
  wall(x0, zFront, x1, LIFT_MIN_Z, DECK3 + doorTop, ROOF);
  levelSigns(b, x0, x1, zFront, zBack);
  // Starts above the roof's underside (ROOF): where the band sits over the roof's edge, its bottom would share the roof's plane.
  b.deco(x0 - 2, ROOF + GLASS_INSET_UNITS, zFront - 2, x1 + 2, ROOF + 4, zBack + 2, 'charcoal');
  // The shaft has no floor at the upper stops: each doorway is shut across (see LiftDoor) unless the cab waits there.
  const door = (y: number, minZ: number, maxZ: number) => ({ y, minX: x0, maxX: x1, minZ, maxZ });
  b.lift(LIFT_MIN_X, LIFT_MIN_Z, LIFT_MAX_X, LIFT_MAX_Z, [0, DECK, DECK3], [
    door(0, LIFT_MAX_Z, zBack),
    door(DECK, zFront, LIFT_MIN_Z),
    door(DECK3, zFront, LIFT_MIN_Z),
  ]);
  b.prop({
    kind: 'lift', x: (LIFT_MIN_X + LIFT_MAX_X) / 2, z: (LIFT_MIN_Z + LIFT_MAX_Z) / 2, yaw: 0,
    width: LIFT_MAX_X - LIFT_MIN_X, depth: LIFT_MAX_Z - LIFT_MIN_Z, height: ROOF,
    stops: [{ y: 0, side: 'back' }, { y: DECK, side: 'front' }, { y: DECK3, side: 'front' }],
  });
  b.landmark('Elevador panorâmico', 0, (LIFT_MIN_Z + LIFT_MAX_Z) / 2);
}

/** What each half's top floor sells along its back wall: the pharmacy, a small boutique past it, one more beside the lounge and three larger ones across it, the widest first. A design and gift shop fills the gap between the corner boutique and the first large one. */
export interface MiranteShops {
  readonly pharmacy: ShopBrand;
  readonly small: SmallBoutique;
  readonly lounge: LoungeBoutique;
  readonly corner: CornerBoutique;
  readonly gift: GiftBoutique;
  readonly large: readonly [LargeBoutique, LargeBoutique, LargeBoutique];
}

/** The pharmacy's middle: it fills the gallery's north-west corner between the lounge and the escalator bay. */
const PHARMACY_X = -730;

const PHARMACY_WHITE = 0xeef2f6;
const PHARMACY_BLUE = 0x1f4fa8;
const PHARMACY_GREEN = 0x2f9e44;
const SIGN_WIDTH = 180;
const LINTEL_TRIM = 14;
const COUNTER_DEPTH = 142;
const COUNTER_HEIGHT = 56;
const WALL_FACE = STORE_HALF_WIDTH - 6;
const PHARMACY_EDGE = STORE_HALF_WIDTH + 8;
/** Clear walkway between the stair bay's exit and the gallery, so a shop never closes the way off the escalator. */
const BAY_EXIT_WIDTH = 100;
/** The small boutique stands between that walkway and the pharmacy's wall; the three larger ones stand between the partitions in LARGE_PARTITIONS. */
const SMALL_SLOT = [-TOP_X + BAY_EXIT_WIDTH, PHARMACY_X - PHARMACY_EDGE] as const;
/** The partitions across the back wall: the three large slots of each half run between them, all the same width. */
export const LARGE_PARTITIONS = [276, 580, 884, 1188] as const;
/** Between the pharmacy's right wall and the adjacent stationery shop. */
const LOUNGE_SLOT = [PHARMACY_X + PHARMACY_EDGE, -90] as const;
const CORNER_SLOT_END = 90;
/** The gap between the corner boutique and the first large one. Both partitions belong to those neighbours. */
const GIFT_SLOT = [CORNER_SLOT_END, LARGE_PARTITIONS[0]] as const;
const POSTER_DEPTHS = [44, 178, 236] as const;

/** A green cross of three adjoining rectangles (so no two faces share a plane), on a plane facing +z at `z` (centred on x, y). */
function crossFacingFront(b: MapBuilder, x: number, y: number, z: number, arm: number): void {
  const bar = arm / 3;
  b.deco(x - bar / 2, y + bar / 2, z, x + bar / 2, y + arm / 2, z + 1, 'white', PHARMACY_GREEN);
  b.deco(x - arm / 2, y - bar / 2, z, x + arm / 2, y + bar / 2, z + 1, 'white', PHARMACY_GREEN);
  b.deco(x - bar / 2, y - arm / 2, z, x + bar / 2, y - bar / 2, z + 1, 'white', PHARMACY_GREEN);
}

/** The same cross on a side wall, facing the shop's middle. */
function crossFacingMiddle(b: MapBuilder, x1: number, x2: number, y: number, z: number, arm: number): void {
  const bar = arm / 3;
  b.deco(x1, y + bar / 2, z - bar / 2, x2, y + arm / 2, z + bar / 2, 'white', PHARMACY_GREEN);
  b.deco(x1, y - bar / 2, z - arm / 2, x2, y + bar / 2, z + arm / 2, 'white', PHARMACY_GREEN);
  b.deco(x1, y - arm / 2, z - bar / 2, x2, y - bar / 2, z + bar / 2, 'white', PHARMACY_GREEN);
}

/** Brand sign on a lintel across the open entrance, clear of the doorway below it. */
function pharmacyFacade(b: MapBuilder, cx: number, brand: ShopBrand): void {
  const z = FACADE_Z + 8;
  const half = STORE_HALF_WIDTH + 8;
  const signBottom = DECK3 + DOORWAY_HEIGHT + 10;
  b.deco(cx - half, DECK3 + DOORWAY_HEIGHT, z, cx + half, signBottom + SIGN_WIDTH / 2 + LINTEL_TRIM, z + 2, 'white', PHARMACY_WHITE);
  b.deco(cx - half, DECK3 + DOORWAY_HEIGHT, z + 2, cx + half, DECK3 + DOORWAY_HEIGHT + 6, z + 3, 'white', PHARMACY_BLUE);
  b.deco(cx - SIGN_WIDTH / 2, signBottom, z + 2, cx + SIGN_WIDTH / 2, signBottom + SIGN_WIDTH / 2, z + 4, brandMat(brand));
  for (const side of [-1, 1]) crossFacingFront(b, cx + side * 140, signBottom + SIGN_WIDTH / 4, z + 2, 44);
}

/** A dispensing counter with a worktop, a front panel in the brand colour and a cross, instead of one flat slab. */
function pharmacyCounter(b: MapBuilder, x: number, brand: ShopBrand): void {
  const z = -Z + COUNTER_DEPTH;
  const width = 120;
  b.block(x, z, width, 24, COUNTER_HEIGHT, 'white', DECK3, { tint: PHARMACY_WHITE });
  const frontZ = z + 12;
  const top = DECK3 + COUNTER_HEIGHT;
  b.deco(x - width / 2 - 2, top, z - 14, x + width / 2 + 2, top + 3, frontZ + 3, 'white', 0xcfd6de);
  b.deco(x - width / 2 + 6, DECK3 + 8, frontZ, x + width / 2 - 6, top - 8, frontZ + 1, 'white', storeAccent(brand));
  crossFacingFront(b, x, DECK3 + COUNTER_HEIGHT / 2, frontZ + 1, 26);
}

/** Posters, a tinted band and a baseboard along both side walls. */
function pharmacySideWalls(b: MapBuilder, cx: number): void {
  const poster = { width: 44, bottom: 96, height: 62 };
  for (const side of [-1, 1]) {
    const inner = cx + side * WALL_FACE;
    const outer = inner + side * 3;
    const lo = Math.min(inner, outer);
    const hi = Math.max(inner, outer);
    b.deco(lo, DECK3, -Z + 8, hi, DECK3 + 10, FACADE_Z - 8, 'white', PHARMACY_BLUE);
    b.deco(lo, DECK3 + 78, -Z + 8, hi, DECK3 + 90, FACADE_Z - 8, 'white', PHARMACY_BLUE);
    for (const depth of POSTER_DEPTHS) {
      const z = -Z + depth;
      b.deco(lo, DECK3 + poster.bottom, z - poster.width / 2, hi, DECK3 + poster.bottom + poster.height, z + poster.width / 2, 'white', PHARMACY_WHITE);
      crossFacingMiddle(b, inner - side * 1, inner, DECK3 + poster.bottom + poster.height / 2, z, 30);
    }
  }
}

/** A rug and a stripe leading from the entrance to the counters. */
function pharmacyFloor(b: MapBuilder, cx: number): void {
  b.deco(cx - 120, DECK3 + 1, -Z + 168, cx + 120, DECK3 + 2, -Z + 258, 'white', 0x9fb4cf);
  b.deco(cx - 110, DECK3 + 2, -Z + 176, cx + 110, DECK3 + 3, -Z + 250, 'white', PHARMACY_BLUE);
  b.deco(cx - 100, DECK3 + 3, -Z + 184, cx + 100, DECK3 + 4, -Z + 242, 'white', 0xdfe8f2);
  b.deco(cx - 14, DECK3 + 1, -Z + 70, cx + 14, DECK3 + 2, -Z + 168, 'white', 0x9fb4cf);
}

/** An open storefront with short returns framing the pharmacy displays. */
function pharmacyShop(b: MapBuilder, brand: ShopBrand): void {
  const cx = PHARMACY_X;
  const edge = PHARMACY_EDGE;
  const returnWidth = 64;
  b.prop({ kind: 'speaker', x: cx - edge + returnWidth / 2, y: DECK3 + 72, z: FACADE_Z + 16, yaw: 0, station: 'shopping' });
  for (const side of [-1, 1]) {
    const wallX = cx + side * edge;
    b.wallZ(-Z, FACADE_Z, wallX, 16, SHOP_WALL_HEIGHT, 'white', [], DECK3);
    b.block(wallX - side * returnWidth / 2, FACADE_Z, returnWidth, 16, SHOP_WALL_HEIGHT, 'white', DECK3);
    pharmacyCounter(b, cx + side * 150, brand);
  }
  b.block(cx, -Z + 52, 140, 36, TILL_HEIGHT, 'desk', DECK3);
  const room = new Room(b, cx, DECK3, -Z);
  dressStore(room, brand);
  pharmacyFacade(b, cx, brand);
  saleRibbon(b, brand, cx, DECK3 + DOORWAY_HEIGHT + 5, FACADE_Z + 12, 72);
  pharmacySideWalls(b, cx);
  pharmacyFloor(b, cx);
  b.interior(cx, DECK3, -Z + 142);
  b.delivery(cx, DECK3, -Z + 142, STORE_BRANDS[brand].name);
  b.landmark(`${STORE_BRANDS[brand].name} (Mirante)`, cx, -Z + 152, DECK3);
}

function boutiques(b: MapBuilder, shops: MiranteShops): void {
  boutiqueShop(b, shops.small, SMALL_SLOT[0], SMALL_SLOT[1], { left: true, right: false });
  boutiqueShop(b, shops.lounge, LOUNGE_SLOT[0], LOUNGE_SLOT[1], { left: false, right: true });
  boutiqueShop(b, shops.corner, LOUNGE_SLOT[1], CORNER_SLOT_END, { left: false, right: true });
  boutiqueShop(b, shops.gift, GIFT_SLOT[0], GIFT_SLOT[1], { left: false, right: false });
  // The gift shop builds no walls, so the first large slot builds its left partition; each slot builds its right one.
  shops.large.forEach((brand, slot) => boutiqueShop(b, brand, LARGE_PARTITIONS[slot], LARGE_PARTITIONS[slot + 1], { left: slot === 0, right: true }));
  planter(b, 1210, -1040, 110, 90, 58);
}

export function topFloor(b: MapBuilder, shops: MiranteShops): void {
  liftShaft(b);
  b.add(-TOP_X, DECK3 - SLAB, -Z, TOP_X, DECK3, GALLERY_Z, 'tile');
  b.deco(-TOP_X, DECK3 - SLAB, GALLERY_Z, TOP_X, DECK3 - SLAB + 4, GALLERY_Z + LIFT_STRIP_DEPTH_UNITS);
  glassRail(b, -TOP_X, GALLERY_Z - 4, -LIFT_GAP_HALF, GALLERY_Z);
  glassRail(b, LIFT_GAP_HALF, GALLERY_Z - 4, TOP_X, GALLERY_Z);
  for (const { x1, x2, travel } of BAY_ESCALATORS) bay(b, x1, x2, travel, x1 > 0 ? 1 : -1);
  for (const [x, z] of [[-1104, -706], [-480, -722], [304, -706], [912, -722], [-570, -1000], [110, -1100]] as const) {
    b.block(x, z, 200, 20, BOARD, 'white', DECK3, { tint: PAINT });
  }
  supplyStand(b);
  lounge(b);
  pharmacyShop(b, shops.pharmacy);
  boutiques(b, shops);
  cover(b);
  pillars(b);
  for (const x of [-1100, 550, 1100]) b.prop({ kind: 'ceilingFan', x, y: ROOF - 48, z: -880, radius: 44 });
}
