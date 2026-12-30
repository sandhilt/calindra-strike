import { LIFT_DOOR_HEIGHT_UNITS } from '../../lift.ts';
import { type Vec3 } from '../../math.ts';
import type { MapDef, MapProp, MapTheme } from '../types.ts';
import { addBunker } from './bunker.ts';
import { BASE_ACCESS } from './access.ts';
import { BASE_BARRIERS, DOORWAYS } from './doors.ts';
import { BASE_ESCAPE } from './escape.ts';
import { BASE_HAZARDS } from './hazards.ts';
import { BASE_REWARDS } from './rewards.ts';
import { addSandbox } from './sandbox-room.ts';
import { BASE_SCENERY } from './scenery.ts';
import { BASE_HALF_X, BASE_HALF_Z, BaseGeometry, DARK_CONCRETE, DESERT_HALF_X, DESERT_HALF_Z, scale, tintFor } from './geometry.ts';
import { addMine } from './mine.ts';
import { addPieceSolids } from './pieces.ts';
import { addRooms } from './rooms.ts';
import { addShell } from './shell.ts';
import { addUnderground } from './underground.ts';

const STOPS = [-860, -640, -420, -200, 0] as const;
const HELIPAD_Y = 176;
const FLAG_BASES = [{ x: -1550, z: -700 }, { x: 1550, z: 700 }] as const;

const THEME: MapTheme = {
  skyTop: '#819eb9', skyHorizon: '#d8c5a5', skyBottom: '#a3997f',
  fog: '#cab89c', fogNear: 720, fogFar: 4850,
  sun: '#ffe3b6', sunIntensity: 3, sunDir: { x: -0.65, y: 1, z: 0.38 },
  hemiSky: '#d3dbe0', hemiGround: '#b29164', hemiIntensity: 1.5,
  phases: {
    night: {
      skyTop: '#060912', skyHorizon: '#1b202a', skyBottom: '#12131a', fog: '#171922',
      sun: '#8d9bc1', sunIntensity: 0.35, hemiSky: '#7f8fb5', hemiGround: '#6f6663', hemiIntensity: 1.7,
    },
  },
};

function addLifts(geometry: BaseGeometry): void {
  const b = geometry.builder;
  const [west, east, north, south] = [654, 746, 244, 336] as const;
  const wall = 4;
  const canopy = 124;
  geometry.mirrored(() => {
    geometry.box(west - wall, STOPS[0], north - wall, east + wall, canopy, north, DARK_CONCRETE);
    geometry.box(west - wall, STOPS[0], south, east + wall, canopy, south + wall, DARK_CONCRETE);
    geometry.box(east, STOPS[0], north, east + wall, canopy, south, DARK_CONCRETE);
    for (const [i, y] of STOPS.entries()) {
      geometry.box(west - wall, y + LIFT_DOOR_HEIGHT_UNITS, north, west, STOPS[i + 1] ?? canopy, south, DARK_CONCRETE);
    }
    b.lift(scale(west), scale(north), scale(east), scale(south), STOPS, STOPS.map(y => ({
      y, minX: scale(west - wall), maxX: scale(west), minZ: scale(north), maxZ: scale(south),
    })), { called: true });
    b.prop({
      kind: 'lift', x: scale((west + east) / 2), z: scale((north + south) / 2), yaw: Math.PI / 2,
      width: scale(south - north), depth: scale(east - west), height: canopy,
      stops: STOPS.map(y => ({ y, side: 'front' })), cage: true,
    });
    b.landmark('Elevador', scale((west + east) / 2), scale((north + south) / 2));
  });
}

const GROUND_ROOMS = [
  ['Reator', 1490, -330], ['Laboratório', -1490, 330],
  ['Enfermaria', 230, -1650], ['Necrotério', -230, 1650],
  ['Armazém', 2203, -254], ['Arsenal', -2203, 254],
  ['Alojamento oeste', -1490, -1190], ['Alojamento leste', 1490, 1190],
] as const;

function addObjectives(g: BaseGeometry): void {
  const b = g.builder;
  for (const [name, x, z] of GROUND_ROOMS) {
    b.landmark(name, x, z);
    b.interior(x, 0, z);
    b.delivery(x, 0, z, name);
  }
  b.landmark('Bunker', 0, 0);
  b.landmark('Heliporto', 0, 0);
  b.interior(0, 0, -144);
  b.landmark('Galeria norte', 0, scale(-1006));
  b.landmark('Galeria sul', 0, scale(1006));

  // Opposite infirmary doors give both sides a short route to a dose.
  b.antidote(-308, 0, scale(-1304) + 7, Math.PI);
  b.antidote(10, 0, scale(-1120) - 7, 0);

  g.mirrored(() => {
    for (const door of DOORWAYS) b.doorway(door.x, door.z, door.width);
    b.supply(-1500, 0, -843);
    b.landmark('Mina', scale(1150), scale(340));
    b.interior(scale(1150), -860, scale(340));

    // Spawn mouths stand in full-height passages, independently of the crouch tunnels.
    b.prop({ kind: 'ductGrille', height: 96, x: scale(672), y: 0, z: scale(-1006), yaw: -Math.PI / 2 });
    b.prop({ kind: 'ductGrille', height: 96, x: scale(-672), y: 0, z: scale(-1006), yaw: Math.PI / 2 });
    b.prop({ kind: 'ductGrille', height: 96, x: scale(552), y: 0, z: scale(-432), yaw: 0 });
    // S1 has no rooms behind the pump room's side walls, so its mouth stands in the lift corridor.
    b.prop({ kind: 'ductGrille', x: scale(420), y: -200, z: scale(290), yaw: Math.PI / 2 });
    for (const [y, height] of [[-860, 90], [-640, 104], [-420, 90]]) {
      b.prop({ kind: 'ductGrille', x: scale(266), y, z: scale(-172.5), yaw: Math.PI / 2, height });
    }

    for (const [x, y, z] of [[-386.4, 176, -352.8], [1142.4, 192, -470.4], [-1142.4, 160, -873.6]]) {
      b.prop({ kind: 'alarmSiren', x, y, z });
    }

    for (const [x, y, z] of [[975, -86, 305.2], [990, -306, 327.6], [990, -526, 327.6], [990, -746, 327.6]]) {
      b.prop({ kind: 'alarmBeacon', x, y, z, yaw: Math.PI });
      b.light(x, y + 13, z - 18, '#ed252b');
    }
  });
}

function addRadios(b: BaseGeometry['builder']): void {
  b.mirrored(() => {
    b.prop({ kind: 'speaker', station: 'base', x: scale(1160), y: 130, z: scale(-336) - 8, yaw: Math.PI });
    b.prop({ kind: 'speaker', station: 'base', x: scale(-1056), y: 124, z: scale(-624) + 8, yaw: 0 });
    b.prop({ kind: 'speaker', station: 'base', x: scale(1465), y: 104, z: scale(-344) + 8, yaw: 0 });
    b.prop({ kind: 'speaker', station: 'base', x: scale(350), y: 104, z: -BASE_HALF_Z + 8, yaw: 0 });
    // A mast in each corner of the roof, clear of the rotor.
    for (const x of [-400, 400]) {
      b.block(x, -330, 16, 16, 120, 'metal', HELIPAD_Y, { tint: tintFor('metal', DARK_CONCRETE) });
      b.prop({ kind: 'speaker', station: 'base', x, y: HELIPAD_Y + 96, z: -314, yaw: 0 });
    }
    b.prop({ kind: 'speaker', station: 'base', x: scale(600), y: -96, z: scale(346) - 8, yaw: Math.PI });
    for (const y of STOPS.slice(0, -1)) {
      b.prop({ kind: 'speaker', station: 'base', x: scale(250) - 8, y: y + 104, z: scale(-60), yaw: -Math.PI / 2 });
    }
  });
}

/** The field radios: a solid metal case and a thin antenna on top, as in the preview (44 × 58 × 44 units). */
function addFieldRadios(b: BaseGeometry['builder'], radios: readonly Vec3[]): void {
  for (const { x, y, z } of radios) {
    b.block(x, z, 44, 44, 58, 'metal', y);
    b.block(x + 12, z + 12, 3, 3, 70, 'metal', y + 58, { solid: false });
  }
}

function addEquipmentSolids(b: BaseGeometry['builder']): void {
  for (const [items, width, depth, height] of [
    [BASE_ESCAPE.codeRedPosts, 28, 28, 53],
    [[BASE_ESCAPE.satellite], 64, 56, 73],
    [BASE_ESCAPE.fuelTanks, 52, 88, 58],
  ] as const) {
    for (const { x, y, z } of items) b.block(x, z, width, depth, height, 'metal', y, { visible: false });
  }
}

const GRILLE = (p: MapProp): p is Extract<MapProp, { kind: 'ductGrille' }> => p.kind === 'ductGrille';
const ORIGIN: Vec3 = { x: 0, y: 0, z: 0 };

export function buildBase(): MapDef {
  const geometry = new BaseGeometry();
  addShell(geometry);
  addBunker(geometry);
  addRooms(geometry);
  addUnderground(geometry);
  addSandbox(geometry);
  addMine(geometry);
  addLifts(geometry);
  addObjectives(geometry);
  const b = geometry.builder;
  addRadios(b);
  addFieldRadios(b, BASE_ESCAPE.radios);
  addEquipmentSolids(b);
  addPieceSolids(b);

  const around = (x: number, z: number) => ({ minX: -x, maxX: x, minZ: -z, maxZ: z });
  return {
    id: 'base', name: 'Base Militar', subtitle: 'Quarentena no deserto', onFootOnly: true, weather: 'desert',
    bounds: around(DESERT_HALF_X, DESERT_HALF_Z), yard: around(BASE_HALF_X, BASE_HALF_Z), dropArea: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }, dropHeight: 0, airdropPoints: [],
    terminal: ORIGIN, escape: { ...ORIGIN, y: HELIPAD_Y }, antidotes: b.antidotes,
    ductMouths: b.props.filter(GRILLE), barriers: BASE_BARRIERS, access: BASE_ACCESS, rescue: BASE_ESCAPE, scenery: BASE_SCENERY, hazards: BASE_HAZARDS, rewards: BASE_REWARDS,
    flagBases: FLAG_BASES, restaurants: b.restaurants, seats: b.seats,
    floors: [...STOPS.map((y, i) => ({ y, name: ['Ring 0', 'Ring 1', 'Ring 2', 'Ring 3', 'Térreo'][i] })), { y: HELIPAD_Y, name: 'Heliporto' }],
    deliveries: b.deliveries, interiors: b.interiors, supplies: b.supplies,
    lifts: b.lifts, boxes: b.boxes, features: b.features, lights: b.lights, props: b.props, theme: THEME,
  };
}
