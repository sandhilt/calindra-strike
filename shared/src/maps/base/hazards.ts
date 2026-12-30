import type { BarrierBox } from '../../base/barriers.ts';
import type { DuctSpot } from '../../base/hazards/duct-events.ts';
import type { WaterZone } from '../../base/hazards/flood.ts';
import type { Vec3 } from '../../math.ts';

/**
 * Where each base hazard happens, in world units. Built from the oracle layout and the
 * owner's rules for the places the layout does not hold. Read by the hazard modules and by the map test; nothing here runs.
 */

/** The weak radiation level at rest (tuning: the preview's weak zones are 0.12). */
const REST_LEVEL = 0.12;

// Every place is on its layout coordinates. Pool boxes are the largest part of their footprint that lies on a dug floor
// (see server/test/base-hazards-map.test.ts). The crouched-reach test lists the places that reach no crouched body.


/** The height a cooling unit hangs at, on its wall (the preview's 108 units). */
const WALL_HANG_Y = 108;

/** A transformer on its pole, or a cooling unit hung on an outside wall. */
export type WreckSpot = PoleWreck | WallWreck;

export interface PoleWreck {
  readonly kind: 'pole';
  /** The ground under the pole; the transformer falls out from it. */
  readonly at: Vec3;
}

export interface WallWreck {
  readonly kind: 'wall';
  /** Where it lands, on the ground in front of its wall. The rule, the damage and the spacing use this point. */
  readonly at: Vec3;
  /** The point on the wall face it hangs from, at `WALL_HANG_Y`. */
  readonly wall: Vec3;
  /** The way its wall faces out, flat: the unit's fan side turns this way. */
  readonly out: { readonly x: number; readonly z: number };
}

export interface HazardRoom extends BarrierBox {
  readonly name: string;
}

export interface Breaker {
  readonly at: Vec3;
  /** The room whose cables it feeds, or null for a breaker outside any room. */
  readonly room: number | null;
}

export interface CableSpot {
  readonly at: Vec3;
  readonly room: number | null;
  /** Index into `breakers`. */
  readonly breaker: number;
}

export interface NitrogenTank {
  readonly at: Vec3;
  /** Index into `nitrogenRooms`. */
  readonly room: number;
}

export interface RadiationSource {
  readonly at: Vec3;
  readonly radius: number;
  /** Level while something leaks (the strong zone). */
  readonly leaking: number;
  /** Level at rest (the weak zone). */
  readonly rest: number;
}

export interface Seep {
  readonly at: Vec3;
  readonly radius: number;
}

export interface BaseHazards {
  readonly rooms: readonly HazardRoom[];
  readonly breakers: readonly Breaker[];
  readonly cables: readonly CableSpot[];
  readonly nitrogenRooms: readonly HazardRoom[];
  readonly nitrogenTanks: readonly NitrogenTank[];
  readonly water: readonly WaterZone[];
  readonly valve: { readonly at: Vec3; readonly reach: number };
  readonly rubble: readonly BarrierBox[];
  readonly lava: { readonly floorY: number; readonly drains: readonly Vec3[]; readonly platforms: readonly BarrierBox[] };
  readonly radiation: readonly RadiationSource[];
  readonly seeps: readonly Seep[];
  readonly casks: readonly Vec3[];
  readonly wrecks: readonly WreckSpot[];
  readonly ducts: readonly DuctSpot[];
  readonly mines: readonly Vec3[];
  readonly rods: readonly Vec3[];
  /** Where drips can land, per floor (`drips.ts`). */
  readonly drips: readonly DripArea[];
  /** The mine's tunnels at -860, as boxes: its lamps fail when a person in them is on foot (`mine-lights.ts`). */
  readonly mineTunnels: readonly BarrierBox[];
}

/** A floor a drip can land on: the boxes that are level on it, less the holes (the lake pits of the S4 cave). */
export interface DripArea {
  readonly floor: number;
  readonly boxes: readonly BarrierBox[];
  readonly holes: readonly BarrierBox[];
}

// Six surface rooms (the fire seal and the breakers).
// Six surface rooms (the fire seal and the breakers).
// Six surface rooms (the fire seal and the breakers).
// Six surface rooms (the fire seal and the breakers).
// Six surface rooms (the fire seal and the breakers).
// Six surface rooms (the fire seal and the breakers).
const ROOMS: readonly HazardRoom[] = [
  { name: 'reator', minX: 1142.4, minY: 0, minZ: -470.4, maxX: 1680, maxY: 176, maxZ: 470.4 },
  { name: 'enfermaria', minX: -420, minY: 0, minZ: -1848, maxX: 420, maxY: 144, maxZ: -1545.6 },
  { name: 'armazem', minX: 1993.6, minY: 0, minZ: -504, maxX: 2374.4, maxY: 160, maxZ: 504 },
  { name: 'laboratorio', minX: -1680, minY: 0, minZ: -470.4, maxX: -1142.4, maxY: 176, maxZ: 470.4 },
  { name: 'necroterio', minX: -420, minY: 0, minZ: 1545.6, maxX: 420, maxY: 144, maxZ: 1848 },
  { name: 'arsenal', minX: -2374.4, minY: 0, minZ: -504, maxX: -1993.6, maxY: 160, maxZ: 504 },
];

const BREAKERS: readonly Breaker[] = [
  { at: { x: 1636.6, y: 0, z: -252 }, room: 0 },
  { at: { x: 84, y: 0, z: -1589 }, room: 1 },
  { at: { x: 2037, y: 0, z: -280 }, room: 2 },
  { at: { x: 145.37, y: 0, z: -320 }, room: null },
  { at: { x: 440.91, y: -200, z: 289.2 }, room: null },
  { at: { x: 388.4, y: -200, z: -308.87 }, room: null },
  { at: { x: 334, y: -200, z: -98.43 }, room: null },
  { at: { x: 561.35, y: -420, z: -468.4 }, room: null },
  { at: { x: 962.06, y: -420, z: 311.6 }, room: null },
  { at: { x: 388.4, y: -640, z: -26.54 }, room: null },
  { at: { x: 1064.8, y: -640, z: -185.16 }, room: null },
  { at: { x: 388.4, y: -860, z: -337.39 }, room: null },
  { at: { x: -1636.6, y: 0, z: 252 }, room: 3 },
  { at: { x: -84, y: 0, z: 1589 }, room: 4 },
  { at: { x: -2037, y: 0, z: 280 }, room: 5 },
  { at: { x: -165.93, y: 0, z: 320 }, room: null },
  { at: { x: -388.4, y: -200, z: -154 }, room: null },
  { at: { x: -388.4, y: -200, z: 221.88 }, room: null },
  { at: { x: -334, y: -200, z: 90.68 }, room: null },
  { at: { x: -539.09, y: -420, z: 468.4 }, room: null },
  { at: { x: -388.4, y: -420, z: -147.54 }, room: null },
  { at: { x: -388.4, y: -640, z: -368.09 }, room: null },
  { at: { x: -1064.8, y: -640, z: 147.67 }, room: null },
  { at: { x: -388.4, y: -860, z: 354.16 }, room: null },
];

const CABLES: readonly CableSpot[] = [
  { at: { x: 1260, y: 0, z: 182 }, room: 0, breaker: 0 },
  { at: { x: 1459.04, y: 0, z: -333.91 }, room: 0, breaker: 0 },
  { at: { x: 227.87, y: 0, z: -1679.13 }, room: 1, breaker: 1 },
  { at: { x: -238, y: 0, z: -1680 }, room: 1, breaker: 1 },
  { at: { x: 2072, y: 0, z: 266 }, room: 2, breaker: 2 },
  { at: { x: 310.85, y: 0, z: -184.19 }, room: null, breaker: 3 },
  { at: { x: 560, y: -200, z: 154 }, room: null, breaker: 4 },
  { at: { x: 750.52, y: -200, z: -285.93 }, room: null, breaker: 5 },
  { at: { x: 254.1, y: -200, z: 60.05 }, room: null, breaker: 6 },
  { at: { x: 420, y: -420, z: -350 }, room: null, breaker: 7 },
  { at: { x: 728, y: -420, z: 182 }, room: null, breaker: 8 },
  { at: { x: 465.23, y: -640, z: 163.61 }, room: null, breaker: 9 },
  { at: { x: 826, y: -640, z: -168 }, room: null, breaker: 10 },
  { at: { x: 646.85, y: -860, z: -366.19 }, room: null, breaker: 11 },
  { at: { x: -1260, y: 0, z: -182 }, room: 3, breaker: 12 },
  { at: { x: -1462.8, y: 0, z: 318.45 }, room: 3, breaker: 12 },
  { at: { x: -238.03, y: 0, z: 1668.85 }, room: 4, breaker: 13 },
  { at: { x: 238, y: 0, z: 1680 }, room: 4, breaker: 13 },
  { at: { x: -2072, y: 0, z: -266 }, room: 5, breaker: 14 },
  { at: { x: -327.48, y: 0, z: 232.07 }, room: null, breaker: 15 },
  { at: { x: -560, y: -200, z: -154 }, room: null, breaker: 16 },
  { at: { x: -751.92, y: -200, z: 259.6 }, room: null, breaker: 17 },
  { at: { x: -264.54, y: -200, z: -72.52 }, room: null, breaker: 18 },
  { at: { x: -420, y: -420, z: 350 }, room: null, breaker: 19 },
  { at: { x: -728, y: -420, z: -182 }, room: null, breaker: 20 },
  { at: { x: -485.73, y: -640, z: -156.31 }, room: null, breaker: 21 },
  { at: { x: -826, y: -640, z: 168 }, room: null, breaker: 22 },
  { at: { x: -607.2, y: -860, z: 371.32 }, room: null, breaker: 23 },
];

// The two S2 nitrogen rooms (preview: x 266..772 both sides, z +-346, y -420; height assumed 144).
const NITROGEN_ROOMS: readonly HazardRoom[] = [
  { name: 'Ring 2 leste', minX: 372.4, minY: -420, minZ: -484.4, maxX: 1080.8, maxY: -276, maxZ: 484.4 },
  { name: 'Ring 2 oeste', minX: -1080.8, minY: -420, minZ: -484.4, maxX: -372.4, maxY: -276, maxZ: 484.4 },
];

const NITROGEN_TANKS: readonly NitrogenTank[] = [
  { at: { x: 448, y: -420, z: 420 }, room: 0 },
  { at: { x: 574, y: -420, z: 420 }, room: 0 },
  { at: { x: 700, y: -420, z: 420 }, room: 0 },
  { at: { x: 826, y: -420, z: 420 }, room: 0 },
  { at: { x: 1008, y: -420, z: -420 }, room: 0 },
  { at: { x: 896, y: -420, z: -420 }, room: 0 },
  { at: { x: 784, y: -420, z: -420 }, room: 0 },
  { at: { x: 672, y: -420, z: -420 }, room: 0 },
  { at: { x: 1033.2, y: -420, z: -168 }, room: 0 },
  { at: { x: 1033.2, y: -420, z: 0 }, room: 0 },
  { at: { x: 1033.2, y: -420, z: 168 }, room: 0 },
  { at: { x: -448, y: -420, z: -420 }, room: 1 },
  { at: { x: -574, y: -420, z: -420 }, room: 1 },
  { at: { x: -700, y: -420, z: -420 }, room: 1 },
  { at: { x: -826, y: -420, z: -420 }, room: 1 },
  { at: { x: -1008, y: -420, z: 420 }, room: 1 },
  { at: { x: -896, y: -420, z: 420 }, room: 1 },
  { at: { x: -784, y: -420, z: 420 }, room: 1 },
  { at: { x: -672, y: -420, z: 420 }, room: 1 },
  { at: { x: -1033.2, y: -420, z: 168 }, room: 1 },
  { at: { x: -1033.2, y: -420, z: 0 }, room: 1 },
  { at: { x: -1033.2, y: -420, z: -168 }, room: 1 },
];

// Preview pools times K. The two lakes of the S4 cave hold water even when dry: their pits go down to -924 and the
// surface rests at -873. The S1 water covers its halls and the ducts that cross its slab.
const WATER: readonly WaterZone[] = [
  { box: { minX: 98, minY: -944, minZ: 238, maxX: 329, maxY: -861, maxZ: 399 }, floor: -873, rise: 8, speed: 0.5 },
  { box: { minX: -329, minY: -944, minZ: -399, maxX: -98, maxY: -861, maxZ: -238 }, floor: -873, rise: 8, speed: 0.5 },
  { box: { minX: -350, minY: -220, minZ: -484.4, maxX: 350, maxY: -60, maxZ: 484.4 }, floor: -200, rise: 140, speed: 0.55 },
  { box: { minX: 350, minY: -220, minZ: 327.6, maxX: 1058.4, maxY: -60, maxZ: 484.4 }, floor: -200, rise: 140, speed: 0.55 },
  { box: { minX: -1058.4, minY: -220, minZ: -484.4, maxX: -350, maxY: -60, maxZ: -327.6 }, floor: -200, rise: 140, speed: 0.55 },
  { box: { minX: 436.8, minY: -20, minZ: -67.2, maxX: 1142.4, maxY: 46, maxZ: 67.2 }, floor: 0, rise: 46, speed: 0.55 },
  { box: { minX: -1142.4, minY: -20, minZ: -67.2, maxX: -436.8, maxY: 46, maxZ: 67.2 }, floor: 0, rise: 46, speed: 0.55 },
  { box: { minX: 705.6, minY: -20, minZ: -604.8, maxX: 840, maxY: 46, maxZ: -67.2 }, floor: 0, rise: 46, speed: 0.55 },
  { box: { minX: -840, minY: -20, minZ: 67.2, maxX: -705.6, maxY: 46, maxZ: 604.8 }, floor: 0, rise: 46, speed: 0.55 },
  { box: { minX: -940.8, minY: -20, minZ: -1478.4, maxX: 940.8, maxY: 46, maxZ: -1344 }, floor: 0, rise: 46, speed: 0.55 },
  { box: { minX: -940.8, minY: -20, minZ: 1344, maxX: 940.8, maxY: 46, maxZ: 1478.4 }, floor: 0, rise: 46, speed: 0.55 },
  { box: { minX: 436.8, minY: -20, minZ: 210, maxX: 1142.4, maxY: 33, maxZ: 271.6 }, floor: 0, rise: 33, speed: 0.55 },
  { box: { minX: -1142.4, minY: -20, minZ: -271.6, maxX: -436.8, maxY: 33, maxZ: -210 }, floor: 0, rise: 33, speed: 0.55 },
  { box: { minX: 1680, minY: -20, minZ: 154, maxX: 1993.6, maxY: 33, maxZ: 215.6 }, floor: 0, rise: 33, speed: 0.55 },
  { box: { minX: -1993.6, minY: -20, minZ: -215.6, maxX: -1680, maxY: 33, maxZ: -154 }, floor: 0, rise: 33, speed: 0.55 },
  { box: { minX: -1260, minY: -20, minZ: -1806, maxX: -1198.4, maxY: 33, maxZ: -1411.2 }, floor: 0, rise: 33, speed: 0.55 },
  { box: { minX: 1198.4, minY: -20, minZ: 1411.2, maxX: 1260, maxY: 33, maxZ: 1806 }, floor: 0, rise: 33, speed: 0.55 },
  { box: { minX: -1198.4, minY: -20, minZ: -1806, maxX: -420, maxY: 33, maxZ: -1744.4 }, floor: 0, rise: 33, speed: 0.55 },
  { box: { minX: 420, minY: -20, minZ: 1744.4, maxX: 1198.4, maxY: 33, maxZ: 1806 }, floor: 0, rise: 33, speed: 0.55 },
];

const VALVE = { at: { x: 0, y: -200, z: 0 }, reach: 80 };

// Rubble sites: preview box x 262..372, z 234..346, y -200..-58, both sides, times K.
const RUBBLE: readonly BarrierBox[] = [
  { minX: 366.8, minY: -200, minZ: 327.6, maxX: 520.8, maxY: -58, maxZ: 484.4 },
  { minX: -520.8, minY: -200, minZ: -484.4, maxX: -366.8, maxY: -58, maxZ: -327.6 },
];

// Lava drains (layout drains, the owner's list), floor -200. Lift shelters stand in for platforms (height assumed 150).
const LAVA_DRAINS: readonly Vec3[] = [
  { x: 658, y: -200, z: 406 },
  { x: -658, y: -200, z: -406 },
  { x: 238, y: -200, z: -84 },
  { x: -238, y: -200, z: 84 },
  { x: 0, y: -200, z: 301 },
  { x: 0, y: -200, z: -301 },
];
const LIFT_SHELTERS: readonly BarrierBox[] = [
  { minX: 947.8, minY: -200, minZ: 373.8, maxX: 1012.2, maxY: -50, maxZ: 438.2 },
  { minX: -1012.2, minY: -200, minZ: -438.2, maxX: -947.8, maxY: -50, maxZ: -373.8 },
];

// Radiation hotspots: layout hotspots with a fixed place. `leaking` is the strong level while something leaks; `rest` is the weak level otherwise (tuning).
const RADIATION: readonly RadiationSource[] = [
  { at: { x: 1411.2, y: 0, z: 0 }, radius: 406, leaking: 0.55, rest: REST_LEVEL },
  { at: { x: 700, y: -640, z: 28 }, radius: 330, leaking: 0.9, rest: REST_LEVEL },
  { at: { x: 602, y: -640, z: 399 }, radius: 260, leaking: 0.12, rest: REST_LEVEL },
  { at: { x: 896, y: -640, z: -406 }, radius: 240, leaking: 0.12, rest: REST_LEVEL },
  { at: { x: -700, y: -640, z: -28 }, radius: 330, leaking: 0.9, rest: REST_LEVEL },
  { at: { x: -602, y: -640, z: -399 }, radius: 260, leaking: 0.12, rest: REST_LEVEL },
  { at: { x: -896, y: -640, z: 406 }, radius: 240, leaking: 0.12, rest: REST_LEVEL },
  { at: { x: 1960, y: -860, z: 280 }, radius: 200, leaking: 0.7, rest: REST_LEVEL },
  { at: { x: -1960, y: -860, z: -280 }, radius: 200, leaking: 0.7, rest: REST_LEVEL },
];

// Seeps: the 16 radius-170 hotspots (their level comes from the seep timing).
const SEEPS: readonly Seep[] = [
  { at: { x: 784, y: -200, z: -463.56 }, radius: 170 },
  { at: { x: -210, y: -420, z: 463.56 }, radius: 170 },
  { at: { x: 280, y: -640, z: -463.56 }, radius: 170 },
  { at: { x: 1059.68, y: -640, z: -210 }, radius: 170 },
  { at: { x: 393.8, y: -640, z: 84 }, radius: 170 },
  { at: { x: 588, y: -640, z: 463.56 }, radius: 170 },
  { at: { x: -504, y: -860, z: -463.56 }, radius: 170 },
  { at: { x: 840, y: -860, z: 463.56 }, radius: 170 },
  { at: { x: -784, y: -200, z: 463.56 }, radius: 170 },
  { at: { x: 210, y: -420, z: -463.56 }, radius: 170 },
  { at: { x: -280, y: -640, z: 463.56 }, radius: 170 },
  { at: { x: -1059.68, y: -640, z: 210 }, radius: 170 },
  { at: { x: -393.8, y: -640, z: -84 }, radius: 170 },
  { at: { x: -588, y: -640, z: -463.56 }, radius: 170 },
  { at: { x: 504, y: -860, z: 463.56 }, radius: 170 },
  { at: { x: -840, y: -860, z: -463.56 }, radius: 170 },
];

// Transformer candidates (preview list, both sides, times K). The preview also filters them at runtime (roomy, not under, not hot), so some may be dropped there.
/**
 * Where a wreck falls, indexed by the `accident` wire index: the first sixteen are transformers on their poles (the
 * preview's list, filtered at runtime), then the cooling units on outside walls. Only append here, never reorder.
 */
const WRECKS: readonly WreckSpot[] = [
  { kind: 'pole', at: { x: 1768.2, y: 0, z: 1344 } },
  { kind: 'pole', at: { x: -1703.8, y: 0, z: -1344 } },
  { kind: 'pole', at: { x: -947.8, y: 0, z: 1414 } },
  { kind: 'pole', at: { x: 1012.2, y: 0, z: -1414 } },
  // Beside its own frame, as on the west side: the preview's spot is out of reach.
  { kind: 'pole', at: { x: 1367.8, y: 0, z: 1652 } },
  { kind: 'pole', at: { x: -1367.8, y: 0, z: -1652 } },
  { kind: 'pole', at: { x: -2067.8, y: 0, z: 420 } },
  { kind: 'pole', at: { x: 2132.2, y: 0, z: -420 } },
  { kind: 'pole', at: { x: 452.2, y: 0, z: -1400 } },
  { kind: 'pole', at: { x: -387.8, y: 0, z: 1400 } },
  { kind: 'pole', at: { x: -1437.8, y: 0, z: -350 } },
  { kind: 'pole', at: { x: 1502.2, y: 0, z: 350 } },
  { kind: 'pole', at: { x: 2216.2, y: 0, z: -1260 } },
  { kind: 'pole', at: { x: -2151.8, y: 0, z: 1260 } },
  { kind: 'pole', at: { x: -51.8, y: 0, z: 1372 } },
  { kind: 'pole', at: { x: 116.2, y: 0, z: -1372 } },
  // Cooling units on outside walls: the preview's rule (a solid wall behind, free floor at the landing, no roof
  // over it, 420 units from another wreck) run on this layout's solids. server/test/base-wall-units.test.ts checks them.
  { kind: 'wall', at: { x: -396.1, y: 0, z: -415.6 }, wall: { x: -396.1, y: WALL_HANG_Y, z: -369.6 }, out: { x: 0, z: -1 } },
  { kind: 'wall', at: { x: 396.1, y: 0, z: 415.6 }, wall: { x: 396.1, y: WALL_HANG_Y, z: 369.6 }, out: { x: 0, z: 1 } },
  { kind: 'wall', at: { x: 482.8, y: 0, z: -207 }, wall: { x: 436.8, y: WALL_HANG_Y, z: -207 }, out: { x: 1, z: 0 } },
  { kind: 'wall', at: { x: -1096.4, y: 0, z: 263.4 }, wall: { x: -1142.4, y: WALL_HANG_Y, z: 263.4 }, out: { x: 1, z: 0 } },
  { kind: 'wall', at: { x: -1096.4, y: 0, z: -907.9 }, wall: { x: -1142.4, y: WALL_HANG_Y, z: -907.9 }, out: { x: 1, z: 0 } },
  { kind: 'wall', at: { x: 1096.4, y: 0, z: 907.9 }, wall: { x: 1142.4, y: WALL_HANG_Y, z: 907.9 }, out: { x: -1, z: 0 } },
  { kind: 'wall', at: { x: -1637.7, y: 0, z: 516.4 }, wall: { x: -1637.7, y: WALL_HANG_Y, z: 470.4 }, out: { x: 0, z: 1 } },
  { kind: 'wall', at: { x: 1947.6, y: 0, z: 282.2 }, wall: { x: 1993.6, y: WALL_HANG_Y, z: 282.2 }, out: { x: -1, z: 0 } },
  { kind: 'wall', at: { x: -1947.6, y: 0, z: -282.2 }, wall: { x: -1993.6, y: WALL_HANG_Y, z: -282.2 }, out: { x: 1, z: 0 } },
  { kind: 'wall', at: { x: 2290.6, y: 0, z: 550 }, wall: { x: 2290.6, y: WALL_HANG_Y, z: 504 }, out: { x: 0, z: 1 } },
  { kind: 'wall', at: { x: -2290.6, y: 0, z: -550 }, wall: { x: -2290.6, y: WALL_HANG_Y, z: -504 }, out: { x: 0, z: -1 } },
];

// The spots at x = ±891.8 sit on their drums: furniture.ts moves those drums 4.2 units inwards from the container face.
const CASKS: readonly Vec3[] = [
  { x: -891.8, y: 0, z: -658 },
  { x: 1806, y: 0, z: -784 },
  { x: 756, y: -200, z: 406 },
  { x: -588, y: 0, z: -1652 },
  { x: 891.8, y: 0, z: 658 },
  { x: -1806, y: 0, z: 784 },
  { x: -756, y: -200, z: -406 },
  { x: 588, y: 0, z: 1652 },
  { x: 476, y: -640, z: 397.6 },
  { x: 462, y: -640, z: 445.2 },
  { x: 534.8, y: -640, z: 350 },
  { x: 548.8, y: -640, z: 397.6 },
  { x: 534.8, y: -640, z: 445.2 },
  { x: 607.6, y: -640, z: 350 },
  { x: 621.6, y: -640, z: 397.6 },
  { x: 680.4, y: -640, z: 350 },
  { x: 680.4, y: -640, z: 445.2 },
  { x: 767.2, y: -640, z: 397.6 },
  { x: 753.2, y: -640, z: 445.2 },
  { x: 851.2, y: -640, z: -434 },
  { x: 851.2, y: -640, z: -378 },
  { x: 918.4, y: -640, z: -434 },
  { x: 918.4, y: -640, z: -378 },
  { x: -476, y: -640, z: -397.6 },
  { x: -462, y: -640, z: -445.2 },
  { x: -534.8, y: -640, z: -350 },
  { x: -548.8, y: -640, z: -397.6 },
  { x: -534.8, y: -640, z: -445.2 },
  { x: -607.6, y: -640, z: -350 },
  { x: -621.6, y: -640, z: -397.6 },
  { x: -680.4, y: -640, z: -350 },
  { x: -680.4, y: -640, z: -445.2 },
  { x: -767.2, y: -640, z: -397.6 },
  { x: -753.2, y: -640, z: -445.2 },
  { x: -851.2, y: -640, z: 434 },
  { x: -851.2, y: -640, z: 378 },
  { x: -918.4, y: -640, z: 434 },
  { x: -918.4, y: -640, z: 378 },
];

const DUCTS: readonly DuctSpot[] = [
  { x: 560, y: 0, z: 240.8, along: 'x', rise: 0 },
  { x: 728, y: 0, z: 240.8, along: 'x', rise: 0 },
  { x: 966, y: 0, z: 240.8, along: 'x', rise: 0 },
  { x: 1834, y: 0, z: 184.8, along: 'x', rise: 0 },
  { x: -1229.2, y: 0, z: -1582, along: 'z', rise: 0 },
  { x: -1022, y: 0, z: -1775.2, along: 'x', rise: 0 },
  { x: -784, y: 0, z: -1775.2, along: 'x', rise: 0 },
  { x: -560, y: 0, z: -1775.2, along: 'x', rise: 0 },
  { x: 730.8, y: -60, z: 840, along: 'z', rise: 0.42 },
  { x: 730.8, y: -140, z: 649.6, along: 'z', rise: 0.42 },
  { x: 280, y: -265, z: -240.8, along: 'x', rise: -0.42 },
  { x: 476, y: -350, z: -240.8, along: 'x', rise: -0.42 },
  { x: -280, y: -485, z: -240.8, along: 'x', rise: 0.42 },
  { x: -476, y: -570, z: -240.8, along: 'x', rise: 0.42 },
  { x: 280, y: -705, z: -240.8, along: 'x', rise: -0.42 },
  { x: 476, y: -790, z: -240.8, along: 'x', rise: -0.42 },
  { x: -560, y: 0, z: -240.8, along: 'x', rise: 0 },
  { x: -728, y: 0, z: -240.8, along: 'x', rise: 0 },
  { x: -966, y: 0, z: -240.8, along: 'x', rise: 0 },
  { x: -1834, y: 0, z: -184.8, along: 'x', rise: 0 },
  { x: 1229.2, y: 0, z: 1582, along: 'z', rise: 0 },
  { x: 1022, y: 0, z: 1775.2, along: 'x', rise: 0 },
  { x: 784, y: 0, z: 1775.2, along: 'x', rise: 0 },
  { x: 560, y: 0, z: 1775.2, along: 'x', rise: 0 },
  { x: -730.8, y: -60, z: -840, along: 'z', rise: -0.42 },
  { x: -730.8, y: -140, z: -649.6, along: 'z', rise: -0.42 },
  { x: -280, y: -265, z: 240.8, along: 'x', rise: 0.42 },
  { x: -476, y: -350, z: 240.8, along: 'x', rise: 0.42 },
  { x: 280, y: -485, z: 240.8, along: 'x', rise: -0.42 },
  { x: 476, y: -570, z: 240.8, along: 'x', rise: -0.42 },
  { x: -280, y: -705, z: 240.8, along: 'x', rise: 0.42 },
  { x: -476, y: -790, z: 240.8, along: 'x', rise: 0.42 },
];

const MINES: readonly Vec3[] = [
  { x: -1913.5, y: 0, z: 2523.39 },
  { x: -824.99, y: 0, z: 2289.01 },
  { x: 3110.52, y: 0, z: 242.23 },
  { x: -1624.79, y: 0, z: 2412 },
  { x: 2546.85, y: 0, z: -2535.11 },
  { x: -954.63, y: 0, z: 2268.09 },
  { x: 1451.47, y: 0, z: -2490.09 },
  { x: 477.49, y: 0, z: -2156.96 },
  { x: -3026.62, y: 0, z: -1669.66 },
  { x: -3111.56, y: 0, z: 1599.48 },
  { x: 2297.54, y: 0, z: -2380.95 },
  { x: -3063.49, y: 0, z: -2241.29 },
  { x: -2723.68, y: 0, z: -2171.87 },
  { x: -989.82, y: 0, z: -2174.52 },
  { x: 480.94, y: 0, z: -2382.07 },
  { x: 1583.76, y: 0, z: -2505.39 },
  { x: 515.49, y: 0, z: 2207.46 },
  { x: -2797, y: 0, z: -1527.97 },
  { x: -2586.88, y: 0, z: -2551.38 },
  { x: 2696.59, y: 0, z: -1902.3 },
  { x: -1922.56, y: 0, z: 2037.63 },
  { x: -2318.46, y: 0, z: 2582.52 },
  { x: 1230.01, y: 0, z: -2529.62 },
  { x: 1315.73, y: 0, z: -2436.94 },
  { x: -2701.21, y: 0, z: -706.26 },
  { x: -2571.94, y: 0, z: 342.11 },
  { x: 2825.13, y: 0, z: 2374.6 },
  { x: -1628.5, y: 0, z: 2083.81 },
  { x: 3008.61, y: 0, z: 1527.38 },
  { x: 2635.12, y: 0, z: -211.39 },
  { x: 169.46, y: 0, z: 2239.82 },
  { x: -2483.4, y: 0, z: 2293.73 },
  { x: 2279.67, y: 0, z: 2311.75 },
  { x: 2677.65, y: 0, z: -438.48 },
  { x: -831.55, y: 0, z: -2117 },
  { x: 1139.09, y: 0, z: -2615.15 },
  { x: -657.11, y: 0, z: -2343.21 },
  { x: -2844.42, y: 0, z: -2318.95 },
  { x: -2585.61, y: 0, z: -2382.82 },
  { x: -3099.46, y: 0, z: 1785.3 },
  { x: -2781.56, y: 0, z: 1857.79 },
  { x: 2919.39, y: 0, z: -515.21 },
  { x: -667.52, y: 0, z: 2301.83 },
  { x: 1552.25, y: 0, z: -2236.43 },
  { x: -2366.32, y: 0, z: 2399.25 },
  { x: 294.7, y: 0, z: -2347.04 },
  { x: 2999.93, y: 0, z: -2099.43 },
  { x: 2792.87, y: 0, z: 232.27 },
  { x: 3124.38, y: 0, z: -1622.77 },
  { x: -2156.01, y: 0, z: -2108.1 },
  { x: 2971.39, y: 0, z: 2484.84 },
  { x: -2254.67, y: 0, z: -2280.27 },
  { x: 86.66, y: 0, z: -2613.16 },
  { x: -2675.24, y: 0, z: 64.42 },
  { x: -3029.8, y: 0, z: -387.22 },
  { x: -1450.15, y: 0, z: 2167.92 },
  { x: 3028.47, y: 0, z: -100.38 },
  { x: -356.76, y: 0, z: 2310.12 },
  { x: 2364.03, y: 0, z: 2213.21 },
  { x: 1018.56, y: 0, z: 2477.46 },
  { x: 2036.04, y: 0, z: -2345.66 },
  { x: 1233.54, y: 0, z: -2149.44 },
  { x: -2951.69, y: 0, z: -40.34 },
  { x: -2769.01, y: 0, z: -352.35 },
  { x: 1798.72, y: 0, z: -2489.12 },
  { x: -2992.52, y: 0, z: 271.96 },
  { x: 2831.43, y: 0, z: 1892.42 },
  { x: -2853.96, y: 0, z: 539.82 },
  { x: -941.22, y: 0, z: 2514.55 },
  { x: -2842.53, y: 0, z: 1622.17 },
  { x: -409.28, y: 0, z: -2522.61 },
  { x: -1709.52, y: 0, z: 2492.48 },
  { x: -2609.67, y: 0, z: 2579.52 },
  { x: 2773.25, y: 0, z: -2265.77 },
  { x: 1307.08, y: 0, z: 2540.28 },
  { x: 2884.19, y: 0, z: -2250.97 },
  { x: 1978.52, y: 0, z: 2572.06 },
  { x: 1746.62, y: 0, z: 2184.06 },
  { x: 3055.72, y: 0, z: 2166.12 },
  { x: -1829.94, y: 0, z: 2379.34 },
  { x: -2712.41, y: 0, z: 2426.22 },
  { x: -2987.91, y: 0, z: 1880.7 },
  { x: -588.54, y: 0, z: 2530.64 },
  { x: 411.03, y: 0, z: 2390.25 },
  { x: 1595.79, y: 0, z: 2328.8 },
  { x: -593.73, y: 0, z: -2066.29 },
  { x: -2646.95, y: 0, z: 2019.1 },
  { x: -2864.28, y: 0, z: 2107.55 },
  { x: -2804.55, y: 0, z: -73.15 },
  { x: 957.24, y: 0, z: -2155.76 },
  { x: 812.56, y: 0, z: 2129.71 },
  { x: 2776.24, y: 0, z: 2081.39 },
  { x: 2878.15, y: 0, z: 2553.63 },
  { x: -2074.51, y: 0, z: 2209.76 },
  { x: 2720.37, y: 0, z: 1577.42 },
  { x: -2649.57, y: 0, z: -1550.4 },
  { x: -2573.36, y: 0, z: -2054.79 },
  { x: -1950.82, y: 0, z: 2414.18 },
  { x: 2284.94, y: 0, z: 2127.73 },
  { x: 391.55, y: 0, z: 2596.46 },
  { x: 163.15, y: 0, z: 2505.64 },
  { x: -3006.29, y: 0, z: -2047.85 },
  { x: 2992.42, y: 0, z: -2316.55 },
  { x: -280.21, y: 0, z: -2354.33 },
  { x: 850.87, y: 0, z: -2501.86 },
  { x: -1244.76, y: 0, z: 2287.66 },
  { x: -3052.54, y: 0, z: -591.45 },
  { x: 2721.48, y: 0, z: -103.71 },
  { x: 49.89, y: 0, z: -2335.27 },
  { x: -755.24, y: 0, z: 2134.96 },
  { x: 2980.36, y: 0, z: 117.14 },
  { x: 2599.37, y: 0, z: 224.77 },
  { x: -3078.91, y: 0, z: 2272.65 },
  { x: -2734.17, y: 0, z: 1610.01 },
  { x: -2049.7, y: 0, z: -2514.34 },
  { x: -2792.52, y: 0, z: 51.7 },
  { x: 922.65, y: 0, z: -2033.41 },
  { x: 1362.1, y: 0, z: 2411.87 },
  { x: 2584.08, y: 0, z: 2060.68 },
  { x: -819.36, y: 0, z: -2323.13 },
  { x: -307.64, y: 0, z: -2126.02 },
  { x: -105.58, y: 0, z: -2044.07 },
  { x: 2705.67, y: 0, z: -2528.38 },
  { x: 2671.48, y: 0, z: -2214.31 },
  { x: 2969.39, y: 0, z: -238.85 },
  { x: -2674.48, y: 0, z: 180.82 },
  { x: 2386.22, y: 0, z: -2097.78 },
  { x: 2993.68, y: 0, z: 2332.79 },
  { x: -2358.27, y: 0, z: 2217.89 },
  { x: 2572.52, y: 0, z: -458.96 },
  { x: 1121.71, y: 0, z: 2027.88 },
  { x: -2973.48, y: 0, z: -2491.84 },
  { x: 189.56, y: 0, z: -2553.45 },
  { x: 2465.71, y: 0, z: -2433.65 },
  { x: 1983.05, y: 0, z: -2185.48 },
  { x: -1129.11, y: 0, z: -2192.53 },
  { x: -935.29, y: 0, z: -2040.54 },
  { x: -2680.74, y: 0, z: 1485.77 },
  { x: -897.71, y: 0, z: -2530.93 },
  { x: 2969.11, y: 0, z: 222.95 },
  { x: -2944.71, y: 0, z: -593.55 },
  { x: -2785.51, y: 0, z: 1739.49 },
  { x: 288.43, y: 0, z: -2101.82 },
  { x: 389.46, y: 0, z: -2518.79 },
  { x: -2886.69, y: 0, z: 111.92 },
  { x: -319.99, y: 0, z: 2042.45 },
  { x: -1458.39, y: 0, z: -2214.27 },
  { x: 2880.16, y: 0, z: 745.17 },
  { x: 1310.16, y: 0, z: 2058.22 },
  { x: -247.8, y: 0, z: 2451.83 },
];

const RODS: readonly Vec3[] = [
  { x: 2366, y: 544, z: -1828.4 },
  { x: 2366, y: 544, z: 1828.4 },
  { x: 1414, y: 544, z: -336 },
  { x: -2366, y: 544, z: 1828.4 },
  { x: -2366, y: 544, z: -1828.4 },
  { x: -1414, y: 544, z: 336 },
];

// Preview units times K (1.4). The mine tunnels are the preview's MINE rectangles, mirrored; the level box is its `inLevel`
// test; the two lake pits (`SUMP_PIT` times K, with the preview's 6 units of margin) are holes in the level box.
const K = 1.4;
type PreviewRect = readonly [x1: number, z1: number, x2: number, z2: number];
const MINE_TUNNELS_PREVIEW: readonly PreviewRect[] = [
  [772, -230, 1200, -130], [1100, -230, 1200, 560], [0, 460, 1200, 560], [-50, 346, 50, 560], [1200, 150, 1520, 250], [772, 20, 1100, 110],
];
/** Each preview rectangle with its mirror image, as boxes from `minY` to `maxY`, shrunk by `margin` on every side. */
function previewBoxes(rects: readonly PreviewRect[], minY: number, maxY: number, margin = 0): BarrierBox[] {
  return rects.flatMap(([x1, z1, x2, z2]): BarrierBox[] => [1, -1].map((k): BarrierBox => ({
    minX: Math.min(x1 * k, x2 * k) * K + margin,
    minY,
    minZ: Math.min(z1 * k, z2 * k) * K + margin,
    maxX: Math.max(x1 * k, x2 * k) * K - margin,
    maxY,
    maxZ: Math.max(z1 * k, z2 * k) * K - margin,
  })));
}
const LEVEL_BOX: BarrierBox = { minX: -764 * K, minY: -1000, minZ: -338 * K, maxX: 764 * K, maxY: 1000, maxZ: 338 * K };
const MINE_TUNNELS: readonly BarrierBox[] = previewBoxes(MINE_TUNNELS_PREVIEW, -1000, -700);
const LAKE_PITS: readonly BarrierBox[] = [
  { minX: 70 * K - 6, minY: -1000, minZ: 170 * K - 6, maxX: 235 * K + 6, maxY: 1000, maxZ: 285 * K + 6 },
  { minX: -235 * K - 6, minY: -1000, minZ: -285 * K - 6, maxX: -70 * K + 6, maxY: 1000, maxZ: -170 * K + 6 },
];
const DRIPS: readonly DripArea[] = [
  { floor: -200, boxes: [LEVEL_BOX], holes: [] },
  { floor: -420, boxes: [LEVEL_BOX], holes: [] },
  { floor: -640, boxes: [LEVEL_BOX], holes: [] },
  { floor: -860, boxes: [LEVEL_BOX, ...previewBoxes(MINE_TUNNELS_PREVIEW, -1000, -700, 12)], holes: LAKE_PITS },
];

// The mine's flooded parts (preview `SUMP`, `v18-sump.js`, and `SHEET2`): four dives, two long and two short, down in
// their pits, and the shallow sheet of the outer tunnels that rises with a floodout. A dive is under the hanging rock.
const SUMP_LONG_PREVIEW: readonly PreviewRect[] = [[220, 460, 760, 560]];
const SUMP_SHORT_PREVIEW: readonly PreviewRect[] = [[1220, 150, 1430, 250]];
const SHEET_PREVIEW: readonly PreviewRect[] = [[0, 460, 1200, 560]];
const MINE_WATER: readonly WaterZone[] = [
  ...previewBoxes(SUMP_LONG_PREVIEW, -972, -838).map((box): WaterZone => ({ box, floor: -850, rise: 0, speed: 0.55 })),
  ...previewBoxes(SUMP_SHORT_PREVIEW, -972, -851).map((box): WaterZone => ({ box, floor: -863, rise: 0, speed: 0.55 })),
  ...previewBoxes(SHEET_PREVIEW, -900, -820).map((box): WaterZone => ({ box, floor: -849, rise: 24, speed: 0.72 })),
];

export const BASE_HAZARDS: BaseHazards = {
  rooms: ROOMS,
  breakers: BREAKERS,
  cables: CABLES,
  nitrogenRooms: NITROGEN_ROOMS,
  nitrogenTanks: NITROGEN_TANKS,
  water: [...WATER, ...MINE_WATER],
  valve: VALVE,
  rubble: RUBBLE,
  lava: { floorY: -200, drains: LAVA_DRAINS, platforms: LIFT_SHELTERS },
  radiation: RADIATION,
  seeps: SEEPS,
  casks: CASKS,
  wrecks: WRECKS,
  ducts: DUCTS,
  mines: MINES,
  rods: RODS,
  drips: DRIPS,
  mineTunnels: MINE_TUNNELS,
};
