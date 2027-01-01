import { RECYCLE_BIN_DEPTH_UNITS, saleEasel, saleRibbon, trayStation, TRAY_COUNTER_HEIGHT_UNITS } from './shopping-scenery.ts';
import { brandMat, STORE_BRANDS, type FoodBrand, type ShopBrand } from './brands.ts';
import { MapBuilder } from './builder.ts';
import { coverShopping } from './shopping-cover.ts';
import { MEETING_ROOM_CENTRE, MEETING_ROOM_SITE_RADIUS_UNITS, shoppingOffices } from './shopping-offices.ts';
import { Room } from './room.ts';
import { buildKitchen, counterTint, KITCHEN_DEPTH, KITCHEN_FLOOR, KITCHEN_HEIGHT, KITCHEN_WIDTH } from './shopping-kitchens.ts';
import { CAMERA_ARM_UNITS } from './security-camera.ts';
import { CAMERA_HEIGHT_UNITS, CAMERA_PILLARS, CAMERA_SWEEP_RADIANS, CANOPY_BOTTOM, DECK, DECK3, DROP_HEIGHT, FACADE_Z, FOOD_CEILING, GALLERY_Z, RAIL, ROOF, ROOF_CLIP_MARGIN, SLAB, WALL, X, Z } from './shopping-levels.ts';
import { BASEBOARD_DEPTH_UNITS, dressDeckWalls } from './shopping-deck-walls.ts';
import { dressStore, SIDE_WALL_BACK_X, storeAccent, TILL_HEIGHT } from './shopping-stores.ts';
import { LIFT_GAP_HALF, topFloor, type MiranteShops } from './shopping-top.ts';
import type { EscalatorTravel, MapDef } from './types.ts';
import { mirroredBombSites, type BombPoint, type BombSite } from '../defuse.ts';

/** The food court's lamp bar over each kitchen's tray counter: its halo hangs on the bar, under the slab (units). */
const FOOD_LAMP_COLOR = '#ffd9a0';
const FOOD_LAMP_Z = 152;
const FOOD_LAMP_HALF_LENGTH_UNITS = 70;
const FOOD_LAMP_THICKNESS_UNITS = 1.4;
/** The skydive start stays this far from the end walls, with room to steer before reaching the perimeter. */
const DROP_END_MARGIN = 208;
const STORE_XS = [-3, -1, 1, 3].map((bay) => bay * X / 4);
const STORE_PARTITIONS = [-X / 2, 0, X / 2];
const ESCALATORS = [
  { x1: 480, x2: 576, travel: 'up', name: 'Escada rolante que sobe' },
  { x1: -576, x2: -480, travel: 'down', name: 'Escada rolante que desce' },
] satisfies readonly { x1: number; x2: number; travel: EscalatorTravel; name: string }[];
const ESCALATOR_FOOT_Z = -352;
/** The food court chairs stand this far either side of their table's centre, and every seat (chair or bench) is this high (units). */
const TABLE_CHAIR_OFFSET_UNITS = 52;
const SEAT_HEIGHT_UNITS = 18;
// The two Mirante spots, mirrored: the debug laptop homes and the CTF backpacks sit here.
// The two debug defusion discs of the team that defends the north-west half, one in each "Sala de reuniões" (a bug is
// planted in an office): A in the south-west room, the nearer one to that team's ground base, B in the north-east room.
// The other team's pair is the 180 degree mirror, so both teams contest the same two rooms with the labels swapped. Both
// variants share them: the Christmas dress adds no solid, and the frozen fountain is not in either disc.
const SHOPPING_SITES: readonly BombSite[] = [
  { x: -MEETING_ROOM_CENTRE.x, y: MEETING_ROOM_CENTRE.y, z: -MEETING_ROOM_CENTRE.z, radius: MEETING_ROOM_SITE_RADIUS_UNITS, label: 'A' },
  { ...MEETING_ROOM_CENTRE, radius: MEETING_ROOM_SITE_RADIUS_UNITS, label: 'B' },
];
const MIRANTE_BASES: readonly [BombPoint, BombPoint] = [{ x: -1090, y: DECK3, z: -1020 }, { x: 1090, y: DECK3, z: 1020 }];
const PILLAR_XS = [-760, -200, 200, 760];
const PILLAR_Z = -696;
/** A pillar speaker's centre stands 20 (half the pillar) plus 8 units from its axis, and this high over its floor. */
const PILLAR_SPEAKER_STANDOFF_UNITS = 28;
const PILLAR_SPEAKER_HEIGHT_UNITS = 72;
/** On the food court deck the pillars wear a wood rail and a menu board stands by one, so the speaker hangs above them. */
const DECK_PILLAR_SPEAKER_HEIGHT_UNITS = 96;
/** Half the pillars' width: the distance from a pillar's axis to its face (units). */
const PILLAR_FACE_UNITS = 20;
/** Escalator sides rise higher still: a step two cells up must not reach the top of a lower panel with a jump. */
const ESCALATOR_SIDE = 80;

/** North half first, then the south half, which is the north one turned 180 degrees. */
const FOOD_COURT: readonly (readonly FoodBrand[])[] = [
  ['kfg', 'burguer-rei', 'mania-picanha', 'panturrilha'],
  ['mequi', 'outbaque', 'madeira', 'bobis'],
];
/** The shops on each half's top floor, beside the ones on the ground floor, so every brand stands once. */
const MIRANTE_SHOPS: readonly MiranteShops[] = [
  { pharmacy: 'pague-pouco', small: 'pandorgas', lounge: 'pe-leve', corner: 'linha-fina', gift: 'lendarium', large: ['ray-bao', 'samsong', 'multishop'] },
  { pharmacy: 'droga-raio', small: 'lucciano', lounge: 'essencia', corner: 'papel-e-cor', gift: 'tique-toque', large: ['sentauro', 'to-de-brinques', 'ipera'] },
];
const STORES: readonly (readonly ShopBrand[])[] = [
  ['zarra', 'siya', 'brenner', 'sm'],
  ['cacau-chou', 'americas', 'riachuela', 'travessura'],
];

/** Escalator rising toward -z from the atrium floor to the food court, with glass sides and a steel handrail. The client moves the steps. */
function escalator(b: MapBuilder, x1: number, x2: number, travel: EscalatorTravel): void {
  b.escalator(x1, x2, GALLERY_Z, ESCALATOR_FOOT_Z, '-z', DECK, travel);
  const steps = Math.ceil(DECK / 16);
  const depth = (ESCALATOR_FOOT_Z - GALLERY_Z) / steps;
  for (let i = 0; i < steps; i++) {
    const top = (DECK * (i + 1)) / steps;
    const near = ESCALATOR_FOOT_Z - depth * i;
    const far = near - depth;
    for (const [a, c] of [[x1 - 6, x1], [x2, x2 + 6]] as const) {
      // The client draws the sides as straight panes over these stepped blockers.
      b.add(a, top, far, c, top + ESCALATOR_SIDE, near, 'glass', { shoot: true, visible: false });
    }
  }
}

/** Fountain layout (units). The Christmas dress frosts it, so it reads these too. */
export const FOUNTAIN = {
  /** Half the outer side of the square basin ring, and the width of its walls. */
  ringHalf: 160,
  ringWidth: 24,
  get basinHalf() { return this.ringHalf - this.ringWidth; },
  /** Top of the basin walls, and the water surface inside them. */
  ringTop: 36,
  poolTop: 28,
  /** The raised platform in the middle, its top, and half its side; the upper pool is a square of `upperPoolHalf`. */
  platformTop: 106,
  platformHalf: 84,
  upperPoolHalf: 76,
} as const;

/**
 * The fountain. Frozen, both pools are solid ice floors in the `ice` mat: the lower one rises from the atrium floor, so
 * nobody can get under it, and the upper one sits on the platform. Shots still pass through them as through water. The
 * jet is the prop's frozen state. Unfrozen, the pools are the non-solid water of the base map.
 */
function fountain(b: MapBuilder, frozen: boolean): void {
  const { ringHalf: R, ringWidth: T, ringTop, poolTop, platformTop, platformHalf, upperPoolHalf } = FOUNTAIN;
  b.add(-R, 0, -R, R, ringTop, -R + T, 'tile');
  b.add(-R, 0, R - T, R, ringTop, R, 'tile');
  b.add(-R, 0, -R + T, -R + T, ringTop, R - T, 'tile');
  b.add(R - T, 0, -R + T, R, ringTop, R - T, 'tile');
  if (frozen) b.add(-R + T, 0, -R + T, R - T, poolTop, R - T, 'ice', { shoot: true });
  else b.deco(-R + T, 24, -R + T, R - T, poolTop, R - T, 'water');
  b.block(0, 0, 72, 72, 96, 'tile');
  b.block(0, 0, platformHalf * 2, platformHalf * 2, platformTop - 96, 'tile', 96);
  if (frozen) b.add(-upperPoolHalf, platformTop, -upperPoolHalf, upperPoolHalf, platformTop + 2, upperPoolHalf, 'ice', { shoot: true });
  else b.deco(-upperPoolHalf, platformTop, -upperPoolHalf, upperPoolHalf, platformTop + 2, upperPoolHalf, 'water');
  b.prop({ kind: 'fountain', x: 0, y: platformTop + 2, z: 0, radius: upperPoolHalf, ...(frozen ? { frozen: true as const } : {}) });
  b.deco(-R, 36, -R, R, 38, -R + 3, 'lime');
  b.deco(-R, 36, R - 3, R, 38, R, 'lime');
  b.light(0, 220, 0, '#8fe3ff');
  b.landmark('Chafariz', 0, 0, frozen ? poolTop : 0);
}

function storefronts(b: MapBuilder, brands: readonly ShopBrand[]): void {
  const openings = STORE_XS.flatMap((cx) => [
    { from: cx - 272, to: cx - 112, bottom: 24, top: 108 },
    { from: cx - 80, to: cx + 80, bottom: 0, top: 112 },
    { from: cx + 112, to: cx + 272, bottom: 24, top: 108 },
  ]);
  b.wallX(-X, X, FACADE_Z, 16, DECK - SLAB, 'white', openings);
  for (const x of STORE_PARTITIONS) b.wallZ(-Z, FACADE_Z, x, 16, DECK - SLAB, 'white');
  // A player fits between two stores' side walls: fill the gap, so it is not a closed pocket with nav nodes in it.
  const gap = X / STORE_XS.length - SIDE_WALL_BACK_X;
  for (const x of [-X, ...STORE_PARTITIONS, X]) {
    b.add(Math.max(-X, x - gap), 0, -Z, Math.min(X, x + gap), DECK - SLAB, FACADE_Z - 8, 'white', { visible: false });
  }
  STORE_XS.forEach((cx, i) => {
    const brand = brands[i];
    for (const side of [-1, 1]) {
      b.add(cx + side * 112, 24, FACADE_Z - 3, cx + side * 272, 108, FACADE_Z + 3, 'glass', { shoot: true });
      b.block(cx + side * 150, -Z + 142, 120, 24, 56, 'white', 0, { tint: storeAccent(brand) });
    }
    b.deco(cx - 60, 114, FACADE_Z + 8, cx + 60, 174, FACADE_Z + 10, brandMat(brand));
    b.block(cx, -Z + 52, 140, 36, TILL_HEIGHT, 'desk');
    b.landmark(STORE_BRANDS[brand].name, cx, -Z + 152);
    saleEasel(b, brand, cx + 152, 0);
    saleRibbon(b, brand, cx + 192, 78, FACADE_Z + 4, 144);
    dressStore(new Room(b, cx, 0, -Z), brand);
    b.interior(cx, 0, -Z + 142);
    b.delivery(cx, 0, -Z + 142, STORE_BRANDS[brand].name);
  });
}

const TABLECLOTHS = [0xc8102e, 0xf1ece0, 0x1f5fbf, 0xf1ece0] as const;
const CHAIR_TINTS = [0xd9a05b, 0xb86a3a, 0xe0b878, 0x9a5a30] as const;

/** A booth in the alcove between two kitchens: two benches facing each other across a table. */
function booth(b: MapBuilder, x: number, tint: number): void {
  const back = -Z;
  b.block(x, back + 14, 110, 24, SEAT_HEIGHT_UNITS, 'white', DECK, { tint });
  b.deco(x - 55, DECK + 18, back, x + 55, DECK + 58, back + 6, 'white', tint);
  b.block(x, back + 99, 110, 24, SEAT_HEIGHT_UNITS, 'white', DECK, { tint });
  for (const dx of [-30, 30]) {
    b.seat(x + dx, DECK, back + 14, x, back + 56, SEAT_HEIGHT_UNITS);
    b.seat(x + dx, DECK, back + 99, x, back + 56, SEAT_HEIGHT_UNITS);
  }
  b.deco(x - 55, DECK + 18, back + 105, x + 55, DECK + 50, back + 111, 'white', tint);
  b.block(x, back + 56, 70, 40, 30, 'wood', DECK);
  b.deco(x - 38, DECK + 28, back + 34, x + 38, DECK + 30.4, back + 78, 'white', 0xf1ece0);
  b.deco(x - 4, DECK + 30.4, back + 52, x + 4, DECK + 40, back + 60, 'plant');
}

function foodCourt(b: MapBuilder, brands: readonly FoodBrand[]): void {
  b.landmark('Praça de alimentação', 0, -1072, DECK);
  STORE_XS.forEach((cx, i) => {
    const brand = brands[i];
    b.add(cx - KITCHEN_WIDTH / 2, DECK, -Z, cx + KITCHEN_WIDTH / 2, DECK + KITCHEN_HEIGHT, -Z + KITCHEN_DEPTH, 'clip', { visible: false, shoot: true });
    buildKitchen(new Room(b, cx, DECK + KITCHEN_FLOOR, -Z), brand);
    b.add(cx - 150, DECK, -Z + KITCHEN_DEPTH, cx + 150, DECK + TRAY_COUNTER_HEIGHT_UNITS, -Z + 132, 'white', { tint: counterTint(brand) });
    b.deco(cx - 154, DECK + 40, -Z + 92, cx + 154, DECK + 42, -Z + 136, 'white', 0xdfe3e8);
    b.deco(cx - 80, DECK + 110, -Z + KITCHEN_DEPTH, cx + 80, DECK + 190, -Z + 98, brandMat(brand));
    for (const side of [-1, 1]) b.deco(cx + side * 80, DECK + 146, -Z + KITCHEN_DEPTH, cx + side * 160, DECK + 150, -Z + 99);
    b.deco(cx - FOOD_LAMP_HALF_LENGTH_UNITS, FOOD_CEILING - FOOD_LAMP_THICKNESS_UNITS, -Z + FOOD_LAMP_Z - 3, cx + FOOD_LAMP_HALF_LENGTH_UNITS, FOOD_CEILING, -Z + FOOD_LAMP_Z + 3, 'lamp');
    b.light(cx, FOOD_CEILING - FOOD_LAMP_THICKNESS_UNITS, -Z + FOOD_LAMP_Z, FOOD_LAMP_COLOR);
    b.landmark(STORE_BRANDS[brand].name, cx, -Z + 152, DECK);
    b.restaurant(cx, DECK, -Z + 162, brand);
    b.delivery(cx, DECK, -Z + 162, STORE_BRANDS[brand].name);
  });
  // Recycling stations stand against the back wall in the alcoves beside the kitchens. Each pilaster skirt reaches 2 units
  // past its pilaster, so the outer stations sit 2 units inside those skirts (x ±942 and 174 rather than ±944 and 176).
  const trayStationZ = -Z + BASEBOARD_DEPTH_UNITS + RECYCLE_BIN_DEPTH_UNITS / 2;
  trayStation(b, -942, DECK, trayStationZ, 1);
  trayStation(b, 174, DECK, trayStationZ, -1);
  trayStation(b, 942, DECK, trayStationZ, -1);
  const tables = [
    ...[-1150, -880, -560, -200, 200, 560, 880, 1150].map((x) => [x, -Z + 272] as const),
    ...[-1136, -720, -280, 96, 496, 912].map((x) => [x, -1136] as const),
    ...[-1060, -880, -200, 200, 880, 1060].map((x) => [x, -800] as const),
  ];
  tables.forEach(([tx, tz], i) => {
    b.block(tx, tz, 64, 64, 30, 'wood', DECK);
    b.deco(tx - 36, DECK + 28, tz - 36, tx + 36, DECK + 30.4, tz + 36, 'white', TABLECLOTHS[i % TABLECLOTHS.length]);
    b.deco(tx - 4, DECK + 30.4, tz - 4, tx + 4, DECK + 40, tz + 4, 'plant');
    for (const side of [-1, 1]) {
      const chairX = tx + side * TABLE_CHAIR_OFFSET_UNITS;
      b.block(chairX, tz, 22, 22, SEAT_HEIGHT_UNITS, 'desk', DECK, { tint: CHAIR_TINTS[i % CHAIR_TINTS.length] });
      b.seat(chairX, DECK, tz, tx, tz, SEAT_HEIGHT_UNITS);
    }
  });
  for (const x of [-1150, -880, -520, -200, 200, 520, 880, 1150]) b.prop({ kind: 'ceilingFan', x, y: FOOD_CEILING - 44, z: -870, radius: 44 });
  for (const x of STORE_PARTITIONS) booth(b, x, 0xb8452f);
  const duct = new Room(b, 0, DECK, -Z);
  duct.duct(0, 16, 2 * (X - 28), 32, 32, 142);
  for (const x of [-X + 96, ...STORE_PARTITIONS, X - 96]) duct.vent(x, 158, 32, 'front');
  dressDeckWalls(b, { kitchenXs: STORE_XS, boothXs: STORE_PARTITIONS, pillars: PILLAR_XS.map((x) => [x, PILLAR_Z] as const), brands });
}

/**
 * SHOPPING VALHALLA: a three floor mall around a fountain under a glass roof. Stores on the ground floor,
 * the food court upstairs, the Mirante gallery above it, escalators and a glass lift between them.
 * North half authored once and mirrored 180 degrees.
 */
export function buildShopping({ displayCar = true, frozenFountain = false } = {}): MapDef {
  const b = new MapBuilder();

  b.add(-X - 64, -32, -Z - 64, X + 64, 0, Z + 64, 'tile');
  b.add(-X - 32, 0, -Z - 32, X, WALL, -Z, 'white');
  b.add(X, 0, -Z - 32, X + 32, WALL, Z, 'white');
  b.add(-X, 0, Z, X + 32, WALL, Z + 32, 'white');
  b.add(-X - 32, 0, -Z, -X, WALL, Z + 32, 'white');
  b.add(-X - 32, WALL, -Z - 32, X + 32, 3200, -Z, 'clip', { visible: false, shoot: true });
  b.add(-X - 32, WALL, Z, X + 32, 3200, Z + 32, 'clip', { visible: false, shoot: true });
  b.add(X, WALL, -Z, X + 32, 3200, Z, 'clip', { visible: false, shoot: true });
  b.add(-X - 32, WALL, -Z, -X, 3200, Z, 'clip', { visible: false, shoot: true });
  b.sealOutside(X, Z);

  fountain(b, frozenFountain);

  let half = 0;
  b.mirrored(() => {
    // ducts along the end walls, high above the atrium, fed by a riser from the roof units over the wall top
    b.duct(-X, 340, -520, -X + 30, 380, -120);
    b.duct(-X, 380, -340, -X + 24, WALL, -300);
    b.prop({ kind: 'vent', x: -X + 30, y: 360, z: -420, yaw: -Math.PI / 2, width: 44, height: 30 });
    b.prop({ kind: 'vent', x: -X + 30, y: 360, z: -220, yaw: -Math.PI / 2, width: 44, height: 30 });

    // food court floor slab, its railing and the roof over the top floor
    b.add(-X, DECK - SLAB, -Z, X, DECK, GALLERY_Z, 'tile');
    b.deco(-X, DECK - SLAB, GALLERY_Z, X, DECK - SLAB + 4, GALLERY_Z + 2.5); // short of the lift posts' front (z -669), see shopping-top.ts
    for (const [a, c] of [[-X, -576], [-480, -LIFT_GAP_HALF], [LIFT_GAP_HALF, 480], [576, X]] as const) {
      b.glassWall(a, DECK, GALLERY_Z - 4, c, DECK + RAIL, GALLERY_Z, true);
      b.deco(a, DECK + RAIL, GALLERY_Z - 5, c, DECK + RAIL + 4, GALLERY_Z + 1, 'metal');
    }
    b.add(-X, ROOF, -Z, X, ROOF + SLAB, GALLERY_Z, 'white');
    // the roof top is outside the mall and nobody can walk there from the floor, so a glider hits the side of this column instead of landing
    b.add(-X, ROOF + SLAB, -Z, X, DROP_HEIGHT + ROOF_CLIP_MARGIN, GALLERY_Z, 'clip', { visible: false, shoot: true });
    for (const px of PILLAR_XS) {
      b.block(px, PILLAR_Z, 40, 40, DECK - SLAB, 'white');
      b.block(px, PILLAR_Z, 40, 40, FOOD_CEILING - DECK, 'white', DECK);
    }
    // a speaker on the atrium side of every pillar, on the ground floor and the food court deck
    for (const px of PILLAR_XS) {
      for (const y of [PILLAR_SPEAKER_HEIGHT_UNITS, DECK + DECK_PILLAR_SPEAKER_HEIGHT_UNITS]) b.prop({ kind: 'speaker', x: px, y, z: PILLAR_Z + PILLAR_SPEAKER_STANDOFF_UNITS, yaw: 0, station: 'shopping' });
    }
    for (const [floorY, pillars] of [[0, CAMERA_PILLARS.ground], [DECK, CAMERA_PILLARS.deck]] as const) {
      for (const i of pillars) b.prop({ kind: 'securityCamera', x: PILLAR_XS[i], y: floorY + CAMERA_HEIGHT_UNITS, z: PILLAR_Z + PILLAR_FACE_UNITS + CAMERA_ARM_UNITS, yaw: Math.PI, sweep: CAMERA_SWEEP_RADIANS });
    }
    topFloor(b, MIRANTE_SHOPS[half]);

    // glass roof over the atrium: light comes in, airdrops and skydivers fall through
    b.deco(-X, CANOPY_BOTTOM, GALLERY_Z, X, CANOPY_BOTTOM + 4, 0, 'glass');

    for (const { x1, x2, travel, name } of ESCALATORS) {
      escalator(b, x1, x2, travel);
      b.landmark(name, (x1 + x2) / 2, -520);
    }

    storefronts(b, STORES[half]);
    shoppingOffices(b);
    foodCourt(b, FOOD_COURT[half]);

    // atrium: an ATM and a planter
    b.block(1000, -360, 40, 32, 72, 'metal');
    b.add(990, 40, -376, 1010, 60, -375, 'screen', { solid: false });
    b.block(-300, -440, 48, 48, 36, 'charcoal');
    b.block(-300, -440, 72, 72, 72, 'plant', 36, { solid: false, shoot: true });

    b.deco(-X, 120, -560, -X + 2, 280, -400, 'logo');
    b.deco(-X, 100, -300, -X + 2, 260, -140, 'eitri');

    coverShopping(b, displayCar);

    b.point(0, -480);
    b.point(-1150, -200);
    b.point(300, -250);
    b.point(1400, -320);
    half++;
  });

  return {
    id: 'shopping',
    name: 'Shopping Valhalla',
    subtitle: 'escada rolante, chafariz e praça de alimentação',
    bounds: { minX: -X, maxX: X, minZ: -Z, maxZ: Z },
    dropArea: { minX: -X + DROP_END_MARGIN, maxX: X - DROP_END_MARGIN, minZ: -600, maxZ: 600 },
    defuseSites: mirroredBombSites(SHOPPING_SITES),
    defuseBases: MIRANTE_BASES,
    ctfBases: MIRANTE_BASES,
    flagBases: [{ x: -1000, z: -480 }, { x: 1000, z: 480 }],
    dropHeight: DROP_HEIGHT,
    airdropPoints: b.points,
    restaurants: b.restaurants,
    seats: b.seats,
    deliveries: b.deliveries,
    floors: [{ y: 0, name: 'térreo' }, { y: DECK, name: 'praça de alimentação' }, { y: DECK3, name: 'Mirante' }],
    lifts: b.lifts,
    supplies: b.supplies,
    interiors: b.interiors,
    boxes: b.boxes,
    features: b.features,
    lights: b.lights,
    props: b.props,
    theme: {
      skyTop: '#2f78d8',
      skyHorizon: '#cfe8ff',
      skyBottom: '#f2f7ff',
      fog: '#e4efff',
      fogNear: 1800,
      fogFar: 6500,
      sun: '#fff3dd',
      sunIntensity: 3,
      sunDir: { x: 0.2, y: 0.92, z: 0.25 },
      hemiSky: '#f1f6ff',
      hemiGround: '#8a8173',
      hemiIntensity: 1.5,
    },
  };
}
