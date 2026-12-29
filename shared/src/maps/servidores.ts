import { mirroredBombSites } from '../defuse.ts';
import { DUCT_TINT, MapBuilder } from './builder.ts';
import type { MapDef } from './types.ts';

const X = 1152;
const Z = 960;
const WALL = 240;
const DECK = 96;
const BORE = 96;
const SHEET = 8;
const STEEL = { tint: DUCT_TINT, duct: true };
const CYAN = 0x49e4ff;
const AMBER = 0xffac38;

function roof(b: MapBuilder, x1: number, z1: number, x2: number, z2: number, y: number): void {
  b.add(x1, y, z1, x2, y + SHEET, z2, 'metal', STEEL);
  b.add(x1, y + SHEET, z1, x2, 3200, z2, 'clip', { visible: false, shoot: true });
}

/** The north and east legs share their corner. The outer wall doubles as the outside skin of the ring. */
function ducts(b: MapBuilder): void {
  const north = -Z + BORE;
  const east = X - BORE;
  roof(b, -X, -Z, X, north + SHEET, BORE);
  roof(b, east - SHEET, north + SHEET, X, -56, BORE);
  roof(b, east, -56, X, 56, BORE);
  roof(b, east - SHEET, 56, X, -north - SHEET, BORE);
  for (const [left, right] of [[-east, -480], [-384, 384], [480, east]]) {
    b.add(left, 0, north, right, BORE, north + SHEET, 'metal', STEEL);
  }
  for (const x of [-432, 432]) {
    for (const dx of [-56, 48]) b.add(x + dx, 0, north + SHEET, x + dx + SHEET, BORE, -672, 'metal', STEEL);
    roof(b, x - 56, north + SHEET, x + 56, -672, BORE);
    b.prop({ kind: 'ductGrille', x, y: 0, z: -672, yaw: Math.PI });
  }

  for (const [lo, hi] of [[north + SHEET, -480], [-384, -56], [56, 384], [480, -north - SHEET]]) {
    b.add(east - SHEET, 0, lo, east, BORE, hi, 'metal', STEEL);
  }
  for (const z of [-432, 432]) {
    for (const dz of [-56, 48]) b.add(864, 0, z + dz, east - SHEET, BORE, z + dz + SHEET, 'metal', STEEL);
    roof(b, 864, z - 56, east - SHEET, z + 56, BORE);
    b.prop({ kind: 'ductGrille', x: 864, y: 0, z, yaw: Math.PI / 2 });
  }

  // One 16-unit rise per nav cell. The ceiling follows the treads, including a closed riser above each step.
  b.stairs(768, east, -48, 48, '-x', DECK, 'metal');
  for (let x = east - 48; x >= 768; x -= 48) {
    const top = BORE + (east - x) / 3;
    for (const z of [-56, 48]) b.add(x, 0, z, x + 48, top, z + SHEET, 'metal', STEEL);
    roof(b, x, -56, x + 48, 56, top);
    b.add(x + 48, top - 16 + SHEET, -56, x + 48 + SHEET, top, 56, 'metal', STEEL);
  }
  b.prop({ kind: 'ductGrille', x: 768, y: DECK, z: 0, yaw: Math.PI / 2 });
  b.landmark('Duto lateral', 1104, 0);
}

/** A pair of back-to-back screens leaves an approach to the desk from each door. */
function core(b: MapBuilder): void {
  b.landmark('Terminal de reinício', 0, 0);
  b.block(0, 0, 80, 48, 42, 'charcoal');
  b.block(0, 0, 88, 56, 4, 'metal', 42);
  b.block(0, 0, 56, 10, 36, 'charcoal', 46);
  b.mirrored(() => {
    b.deco(-25, 51, -6, 25, 79, -5, 'white', 0x123543);
    for (const y of [57, 63, 69]) b.deco(-21, y, -7, y - 58, y + 2, -6, 'glow', CYAN);
    b.deco(-20, 46, -24, 20, 48, -12, 'charcoal');
    b.deco(26, 46, -21, 36, 50, -11, 'glow', 0xff4530);
  });
  b.rotated(() => {
    b.add(-198, 0, -198, -186, 160, -186, 'metal');
    b.wallX(-186, 186, -192, 12, 160, 'metal', [
      { from: -174, to: -72, bottom: 16, top: 136 },
      { from: -60, to: 60, bottom: 0, top: 112 },
      { from: 72, to: 174, bottom: 16, top: 136 },
    ]);
    for (const x of [-174, 72]) b.glassWall(x, 16, -195, x + 102, 136, -189, false);
    // Deep jambs stop diagonal shots skimming two adjacent doors into the far aisle.
    for (const x of [-72, 60]) b.add(x, 0, -264, x + 12, 112, -198, 'metal');
    b.add(-72, 112, -264, 72, 128, -198, 'charcoal');
    b.deco(-60, 118, -266, 60, 124, -264, 'glow', CYAN);
    b.prop({ kind: 'alarmBeacon', x: 0, y: 160, z: -192 });
  });
}

/** Shared hull per row. Vertical rails separate the cabinets, with patch panels and status LEDs facing the aisle. */
function rack(b: MapBuilder, x: number, z: number, count: number): void {
  const left = x - count * 36;
  const right = x + count * 36;
  b.add(left, 0, z - 36, right, 176, z + 36, 'charcoal');
  for (let start = left; start < right; start += 72) {
    b.deco(start + 2, 4, z + 36, start + 6, 172, z + 39, 'metal');
    for (let y = 14; y < 170; y += 24) {
      b.deco(start + 9, y, z + 36, start + 68, y + 14, z + 38, 'metal', 0x8497a9);
      b.deco(start + 14, y + 5, z + 38, start + 24, y + 8, z + 39, 'glow', y === 86 ? AMBER : CYAN);
    }
  }
  // The rails carry two separate fibre bundles along the top of the row.
  b.deco(left, 176, z - 16, right, 180, z + 16, 'metal');
  for (const dz of [-16, 12]) b.deco(left, 180, z + dz, right, 190, z + dz + 4, 'metal');
  b.deco(left, 180, z - 10, right, 186, z - 2, 'white', CYAN);
  b.deco(left, 180, z + 2, right, 186, z + 10, 'white', AMBER);
}

/** Cable trays on the inner faces of the perimeter walls, above the duct roofs, so they hang on solid wall. */
function trays(b: MapBuilder): void {
  b.rotated(() => b.deco(-1000, 200, -Z, 1000, 212, -Z + 8, 'metal', 0x9aa6b4));
}

function equipment(b: MapBuilder): void {
  b.landmark('Passarela', 696, 0);
  b.add(624, DECK - 12, -192, 768, DECK, 192, 'metal');
  b.stairs(624, 768, -480, -192, '+z', DECK, 'metal');
  b.stairs(624, 768, 192, 480, '-z', DECK, 'metal');
  b.deco(624, DECK, -192, 630, DECK + 1, 192, 'glow', AMBER);
  b.supply(696, DECK, 120);

  b.landmark('Refrigeração', 888, -696);
  b.block(888, -696, 216, 144, 156, 'white', 0, { tint: 0x88b7c6 });
  for (const x of [840, 936]) {
    b.prop({ kind: 'vent', x, y: 94, z: -624, yaw: Math.PI, width: 84, height: 84 });
    b.deco(x - 38, 156, -744, x + 38, 170, -648, 'metal');
  }
  for (const y of [18, 32]) b.deco(784, y, -624, 992, y + 8, -616, 'white', CYAN);
  rack(b, -384, -552, 6);
  rack(b, 384, -552, 6);
  b.landmark('Corredor frio', 0, -624);
  b.landmark('Base', -864, -672);
  b.point(-864, -672);
  b.point(0, -720);
  b.point(528, -288);
  b.point(312, 0);
}

export function buildServidores(): MapDef {
  const b = new MapBuilder();
  b.add(-X - 32, -32, -Z - 32, X + 32, 0, Z + 32, 'tile');
  b.mirrored(() => {
    b.add(-X - 32, 0, -Z - 32, X + 32, WALL, -Z, 'metal');
    b.add(X, 0, -Z, X + 32, WALL, Z, 'metal');
    b.add(-X - 32, WALL, -Z - 32, X + 32, 3200, -Z, 'clip', { visible: false, shoot: true });
    b.add(X, WALL, -Z, X + 32, 3200, Z, 'clip', { visible: false, shoot: true });
  });
  b.sealOutside(X, Z);
  trays(b);
  core(b);
  b.rotated(() => {
    rack(b, 0, -384, 6);
    b.prop({ kind: 'speaker', x: 0, y: 96, z: -339, yaw: 0, station: 'servidores' });
  });
  b.mirrored(() => {
    ducts(b);
    equipment(b);
    for (const x of [-768, 0, 768]) b.prop({ kind: 'speaker', x, y: 164, z: -951, yaw: 0, station: 'servidores' });
    b.prop({ kind: 'speaker', x: 1143, y: 164, z: 0, yaw: -Math.PI / 2, station: 'servidores' });
  });
  for (const [s, side] of [[1, 'Norte'], [-1, 'Sul']] as const) {
    b.delivery(0, 0, -720 * s, 'Corredor frio ' + side);
    b.delivery(300 * s, 0, -300 * s, 'Racks ' + side);
    b.delivery(888 * s, 0, -552 * s, 'Refrigeração ' + side);
    b.delivery(696 * s, DECK, -120 * s, s === 1 ? 'Passarela Leste' : 'Passarela Oeste');
    b.prop({ kind: 'plaque', x: -276 * s, y: 82, z: -594 * s, yaw: s === 1 ? 0 : Math.PI,
      width: 132, height: 76, text: s === 1 ? 'backup' : 'uptime' });
  }
  return {
    id: 'servidores',
    name: 'Sala de Servidores',
    subtitle: 'já tentou desligar e ligar de novo?',
    bounds: { minX: -X, maxX: X, minZ: -Z, maxZ: Z },
    dropArea: { minX: -744, maxX: 744, minZ: -648, maxZ: 648 },
    dropHeight: 960,
    terminal: { x: 0, y: 0, z: 0 },
    ductMouths: b.props.filter(p => p.kind === 'ductGrille'),
    flagBases: [{ x: -864, z: -672 }, { x: 864, z: 672 }],
    defuseSites: mirroredBombSites([
      { x: 300, y: 0, z: -300, label: 'A', radius: 72 },
      { x: -300, y: 0, z: 300, label: 'B', radius: 72 },
    ]),
    airdropPoints: b.points,
    deliveries: b.deliveries,
    restaurants: [], seats: [], lifts: [], interiors: [],
    floors: [{ y: 0, name: 'Piso técnico' }, { y: DECK, name: 'Passarelas' }],
    supplies: b.supplies,
    boxes: b.boxes, features: b.features, props: b.props, lights: b.lights,
    theme: {
      skyTop: '#3270a4', skyHorizon: '#c4e6f8', skyBottom: '#edf7ff',
      fog: '#c5dbea', fogNear: 1800, fogFar: 5600,
      sun: '#fff3e4', sunIntensity: 2.8, sunDir: { x: 0.45, y: 0.8, z: 0.3 },
      hemiSky: '#eaf3ff', hemiGround: '#758399', hemiIntensity: 1.6,
    },
  };
}
