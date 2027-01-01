import type { BarrierDef } from '../base/barriers.ts';
import type { BaseEscape } from './base/escape.ts';
import type { BaseHazards } from './base/hazards.ts';
import type { BaseScenery } from './base/scenery.ts';
import type { BaseAccess } from '../base/access.ts';
import type { SaleBrand } from './sale.ts';
import type { BombPoint, BombSite } from '../defuse.ts';
import type { Lift } from '../lift.ts';
import type { SupplyPoint } from '../supply.ts';
import type { Vec3 } from '../math.ts';
import type { BrandMat, FoodBrand, StoreScreenBrand } from './brands.ts';
import type { FryHand } from './fry-cook.ts';
import type { StaffRole, StaffUniform } from './staff.ts';
import type { StationId } from './stations.ts';
import type { WeatherPoolId } from '../weather.ts';

export type BaseMat =
  | 'ground'
  | 'concrete'
  | 'charcoal'
  | 'metal'
  | 'crate'
  /** Stacked burlap bags, for low field walls. */
  | 'sandbag'
  /** Open desert: the ground without the slab joints. */
  | 'sand'
  | 'container'
  | 'lime'
  | 'lamp'
  | 'glow' // coloured light: each box glows in its own tint, so a red bauble stays red
  | 'glass'
  | 'wood'
  | 'clip'
  | 'carpet'
  | 'desk'
  | 'white'
  | 'brick'
  | 'tile'
  | 'plant'
  | 'screen'
  /** A phone or tablet screen: the client draws it with a phone picture (clock, app grid, camera, music), not the advert. */
  | 'phoneScreen'
  | 'sofa'
  | 'eitri' // official Eitri icon banner
  | 'logo' // Calindra Strike logo banner
  | 'water'
  /** Frozen fountain water: pale and still, its bullets ring like glass. */
  | 'ice'
  /** Molten rock: drawn glowing, never solid and shot through, and it burns feet that stand in it (`lavaAt`). */
  | 'lava'
  /** The volcano's cone rock: drawn as basalt with glowing seams (look only; the client draws it, the boxes still collide as stone). */
  | 'basalt'
  | 'mirror';

/** A brand mat is a store sign, drawn whole on each face like the banners. */
export type Mat = BaseMat | BrandMat;

export type MapFeature =
  | { kind: 'landmark'; name: string; x: number; y: number; z: number }
  | { kind: 'door' | 'window'; x: number; z: number; width: number }
  | { kind: 'stairs'; x: number; z: number; width: number; height: number };

export interface Box {
  stair?: true;
  /** Multiplies the material's colours (0xRRGGBB), so one material paints many colours at no extra draw call. */
  tint?: number;
  /** An air conditioning duct: bullets stop on it and a hit leaks a puff of air for a moment. */
  duct?: true;
  min: Vec3;
  max: Vec3;
  mat: Mat;
  solid: boolean; // blocks movement
  shootThrough: boolean; // bullets pass (glass, foliage)
  visible: boolean;
}

/** Colours of a mannequin's clothes (0xRRGGBB). */
export interface Outfit {
  top: number;
  legs: number;
  /** Belt, collar and cuffs. */
  trim: number;
  /** A dress hangs a skirt of the `legs` colour from the waist instead of showing trousers. */
  dress: boolean;
}

/** What a cooking sound is made of; the client has one synthesis per voice. */
export type CookVoice = 'fryer' | 'griddle' | 'charcoal' | 'wood' | 'boil';

export type EscalatorTravel = 'up' | 'down';

/** Which sign a plaque shows. The client keeps each id's text and draws it, so a new id needs a row there. */
export type PlaqueId = 'frozen-fountain' | 'ice-rink' | 'backup' | 'uptime';

/** A floor a lift serves and which side of the shaft its doorway is on: the front faces local -z at yaw 0. */
export interface LiftStopDoor {
  y: number;
  side: 'front' | 'back';
}

/**
 * Scenery the client draws from a model and may animate. Never solid: whatever must block movement or
 * bullets is a Box. Angles follow three.js `rotation.y`, and a prop faces local -z at yaw 0.
 * The client keeps one builder per kind (`PROP_BUILDERS`), so a new kind fails the typecheck until it is drawn.
 */
export type MapProp =
  | { kind: 'alarmBeacon'; x: number; y: number; z: number; yaw?: number }
  | { kind: 'alarmSiren'; x: number; y: number; z: number }
  | { kind: 'ductGrille'; x: number; y: number; z: number; yaw: number; height?: number }
  | { kind: 'saleEasel'; brand: SaleBrand; x: number; y: number; z: number; yaw: number; percent: number }
  | { kind: 'saleRibbon'; x: number; y: number; z: number; yaw: number; width: number; height: number; brand: SaleBrand }
  | { kind: 'recycleBin'; x: number; y: number; z: number; yaw: number }
  | { kind: 'speaker'; x: number; y: number; z: number; yaw: number; station: StationId }
  /** A security camera on a bracket: (x, y, z) is its pan pivot, `yaw` its resting heading and `sweep` the half angle it pans either side. Look only; its bracket reaches `CAMERA_ARM_UNITS` behind it (local +z) to the wall. */
  | { kind: 'securityCamera'; x: number; y: number; z: number; yaw: number; sweep: number }
  | { kind: 'ceilingFan'; x: number; y: number; z: number; radius: number }
  | { kind: 'santa'; x: number; y: number; z: number; yaw: number; pose: 'standing' | 'seated' }
  | { kind: 'twinkleLights'; x: number; y: number; z: number; x2: number; y2: number; z2: number; sag: number; bulbs: number }
  /** A snowman standing on (x, y, z), facing local -z, about 80 units tall at `scale` 1. Look only, never solid. */
  | { kind: 'snowman'; x: number; y: number; z: number; yaw: number; scale: number }
  | { kind: 'toyTrain'; x: number; y: number; z: number; yaw: number; halfX: number; halfZ: number }
  | { kind: 'mannequin'; x: number; y: number; z: number; yaw: number; outfit: Outfit; scale?: number /* child figures; 1 when omitted */ }
  /** A store employee behind a till or inside a kitchen: a mannequin in a uniform. Scenery only, never a player, bot or target. */
  | { kind: 'staff'; x: number; y: number; z: number; yaw: number; role: StaffRole; uniform: StaffUniform; /** A fry cook's hands that work a basket; the other hand rests. */ fryHands?: readonly FryHand[] }
  | { kind: 'clothesRack'; x: number; y: number; z: number; yaw: number; length: number; palette: readonly number[] }
  /** A moving staircase over the foot-to-top `stairs` boxes: foot centre (at height `y`) and the unit direction that goes uphill. */
  | { kind: 'escalator'; travel: EscalatorTravel; y: number; x: number; z: number; dirX: number; dirZ: number; width: number; length: number; height: number }
  /** Water jet and falling drops standing on a basin whose surface is at `y`. `frozen` stops them: an iced jet and still drops, with no sound. */
  | { kind: 'fountain'; x: number; y: number; z: number; radius: number; frozen?: true }
  /** A sign on a post, its board centred on (x, y, z) and facing local -z. Its text is a key the client draws (`PlaqueId`). Look only. */
  | { kind: 'plaque'; x: number; y: number; z: number; yaw: number; width: number; height: number; text: PlaqueId }
  /** A wall grille with a fan behind it, a hum nearby and a faint wisp of vapour. It faces local -z. */
  | { kind: 'vent'; x: number; y: number; z: number; yaw: number; width: number; height: number }
  /**
   * A flickering flame of `size` units tall standing on its base point: coals, a wood oven mouth, a flame grill. `under` is
   * the gap (units) up to the bottom of the pan or pot standing over it, which cuts the flame flat (the client's
   * `kitchen-flame.ts`). Look only.
   */
  | { kind: 'flame'; x: number; y: number; z: number; size: number; burner?: true; under?: number }
  | { kind: 'steam'; x: number; y: number; z: number }
  /** A deep fryer's vat whose top stands at (x, y, z), its handle turned by `yaw` (0: the handle reaches +z). The oil lies one unit above the vat and its basket rests on the grate over it, lifted and lowered by the fry cook's `hand` when one works it. Look only; the vat itself is a Box. */
  | { kind: 'fryer'; x: number; y: number; z: number; yaw: number; hand?: FryHand }
  /** Ash and smoke rising from a volcano crater centred on (x, y, z), `radius` wide at the vent. Look only; the client builds it where `QualityProfile.ventSmoke` is on. */
  | { kind: 'volcanoSmoke'; x: number; y: number; z: number; radius: number }
  /** A grate flat in the floor where the volcano's lava runs off and sinks out of sight. Look only: no collision, and the lava itself stays where it is. */
  | { kind: 'lavaDrain'; x: number; y: number; z: number; width: number; depth: number }
  /** Soot rising from a chimney or smokestack whose mouth is centred on (x, y, z), `radius` wide: the same puffs as a crater, smaller, lower and lighter. `stack` marks a free-standing smokestack (not a furnace's chimney), which also gets the eruption's dense soot. Look only; the client builds it where `QualityProfile.ventSmoke` is on. */
  | { kind: 'chimneySmoke'; x: number; y: number; z: number; radius: number; stack?: boolean }
  /** Where a kitchen cooks: a point the sound of `voice` comes from, heard within a few hundred units. Sound only. */
  | { kind: 'cook'; x: number; y: number; z: number; voice: CookVoice }
  /** A digital ad screen centred on (x, y, z), `width` by `height` units, facing local -z, that slides through a loop of store ads. Look only: the body behind it is a Box. */
  | { kind: 'adScreen'; x: number; y: number; z: number; yaw: number; width: number; height: number }
  /**
   * Neon light spilling up a wall and across the floor from `width` units of baseboard centred on (x, y, z), facing local -z
   * (into the room), `color` as 0xRRGGBB. Look only: the baseboard itself is a Box.
   */
  | { kind: 'neonWash'; x: number; y: number; z: number; yaw: number; width: number; color: number }
  /** A store's own digital screen (menu or promotion), centred on (x, y, z) and facing local -z. Look only: its bezel is a Box. */
  | { kind: 'storeScreen'; x: number; y: number; z: number; yaw: number; width: number; height: number; brand: StoreScreenBrand }
  /**
   * The glass cab and frame of a lift shaft, centred on its footprint. The cabs follow whoever rides (the field is `MapDef.lifts`).
   * `festive` dresses the inside of the cab for Christmas: garlands, wreaths and gifts that ride with it. Look only.
   */
  | { kind: 'lift'; x: number; z: number; yaw: number; width: number; depth: number; height: number; stops: readonly LiftStopDoor[]; festive?: true; cage?: true };

export type PropKind = MapProp['kind'];

/** A seat for Hora de almoçar: its floor point, how high the seat is over the floor, and the heading (`yaw`, as `rotation.y`) that faces its table. */
export interface LunchSeat { x: number; y: number; z: number; height: number; yaw: number }

/** A volume exposed to falling snow, in world units. */
export interface SnowTheme {
  min: Vec3;
  max: Vec3;
  /** Particle budget for the area around the camera. */
  flakes: number;
  /** The flakes' colour: snow white unless the map says otherwise (the Vulcão's ash is grey). */
  color?: string;
}

export interface MapTheme {
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  sun: string;
  sunIntensity: number;
  sunDir: Vec3; // direction the light travels FROM (normalized-ish)
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  /**
   * Repaints the map's lime (the neon and banner trim, the containers, the Eitri and logo marks) in this colour (`#rrggbb`).
   * Look only, read by the client; a map without one keeps the lime.
   */
  accent?: string;
  snow?: SnowTheme;
  /**
   * A closed map with no sky: the theme is its look at every hour, with this exposure and this strength of the LEDs and
   * lamps (1 is a map by day), and no dusk, moon or eclipse reaches it.
   */
  indoors?: { readonly exposure: number; readonly glow: number };
  /** Replaces what the day cycle would derive from this day theme for the afternoon or the night. */
  phases?: Partial<Record<'afternoon' | 'night', Partial<Omit<MapTheme, 'phases' | 'snow'>>>>;
}

export interface MapLight {
  x: number;
  y: number;
  z: number;
  color: string;
}

/** The floor a player with feet at `y` stands on: the highest one at most a step and a jump under them. */
export function floorAt(floors: readonly { y: number; name: string }[], y: number): { index: number; name: string } | null {
  const index = floors.findLastIndex((floor) => floor.y <= y + 24);
  return index < 0 ? null : { index, name: floors[index].name };
}

export interface DeliverySpot { x: number; y: number; z: number; name: string }

export interface MapDef {
  /** Centre of the reboot desk at floor height. Approach from beside the solid desk. */
  terminal?: Vec3;
  /**
   * The grille of each duct opening, at floor height, with the way it faces out (player yaw). A player stands 24 units
   * back inside the duct from it: that is where a zombie respawns out of the mouth.
   */
  ductMouths?: readonly (Vec3 & { yaw: number })[];
  /** Where survivors board after the reboot in zombie process, at floor height. Without one the finished reboot wins the round. */
  escape?: Vec3;
  /** The antidote cabinets of zombie process: the floor point under each, and the way its doors face (player yaw). */
  antidotes?: readonly (Vec3 & { yaw: number })[];
  deliveries: readonly DeliverySpot[];
  id: string;
  name: string;
  subtitle: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** The part inside the outer walls, on a map whose ground goes on beyond them. Rounds open there and survivor bots stay in it. */
  yard?: MapDef['bounds'];
  dropArea: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Debug defusion bases by team, authored at their walking surface. */
  defuseBases?: readonly [BombPoint, BombPoint];
  /** CTF backpack bases by team, authored at their walking surface; flagBases stays the ground spot for the rest. */
  ctfBases?: readonly [BombPoint, BombPoint];
  /** Plant discs indexed by defending team. */
  defuseSites?: readonly [readonly BombSite[], readonly BombSite[]];
  flagBases: readonly [{ x: number; z: number }, { x: number; z: number }];
  /** A map with ground spawns and no glider landing area. */
  onFootOnly?: true;
  dropHeight: number;
  airdropPoints: { x: number; z: number }[];
  /** Food court counters where Hora de almoçar seats colleagues; empty on maps that cannot play it. */
  restaurants: { x: number; y: number; z: number; name: string; brand: FoodBrand }[];
  /** Food court chairs and benches the colleagues sit on, beside the restaurants' tables; empty where Hora de almoçar cannot be played. */
  seats: readonly LunchSeat[];
  /** Named floors, lowest first; empty on maps with a single level. Agents read the floor they stand on from it. */
  floors: readonly { y: number; name: string }[];
  /** Glass lifts of the map; empty where there are none. */
  lifts: readonly Lift[];
  /** Doors, shutters and grilles that open and shut; unset where there are none. */
  barriers?: readonly BarrierDef[];
  /** The turrets, posts, helicopter and civilians of an escape by air; unset where there is none. */
  rescue?: BaseEscape;
  /** Vehicles, signs, ceiling lamps and the broken cage, all look only: a vehicle stands over an undrawn solid box. */
  scenery?: BaseScenery;
  /** Where the base's hazards (fire, flood, lava, mines and the rest) can happen. */
  hazards?: BaseHazards;
  rewards?: import('./base/rewards.ts').BaseRewards;
  /** The card spots, lift card stops and power panels of a base with barriers. */
  access?: BaseAccess;
  /** Open to the weather (rain, snow, fog, lightning, embers): the look and sound follow the server clock, drawn from this climate pool (`WEATHER_POOLS`). Unset elsewhere. */
  weather?: WeatherPoolId;
  /** Places inside shops and rooms that roaming bots walk to now and then, so interiors are not left empty; empty where there are none. */
  interiors: readonly SupplyPoint[];
  /** Supply stands where a player restocks health, armour and ammunition; empty where there are none. */
  supplies: readonly SupplyPoint[];
  boxes: Box[];
  features: MapFeature[];
  lights: MapLight[];
  props: MapProp[];
  theme: MapTheme;
  /** A Christmas map: the hora de almoçar colleagues wear a hat, beard, antlers or scarf. Players never do. Look only. */
  festive?: true;
  /** The volcano floods the floor with lava twice a match, sooner when the score reaches a share of its limit (`eruption.ts`). */
  erupts?: true;
}
