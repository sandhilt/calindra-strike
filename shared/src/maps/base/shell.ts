import { BASE_HALF_X, BASE_HALF_Z, DESERT_HALF_X, DESERT_HALF_Z, scale, tintFor, type BaseGeometry } from './geometry.ts';

const HALF_X = 1728;
const HALF_Z = 1344;
const WALL = 32;
const WALL_TOP = 240;
const GATE_START_Z = 670;
const GATE_END_Z = 930;
const CONCRETE = '#8b9184';
const DARK_CONCRETE = '#59614f';
const OLIVE = '#5b6b3b';
const YELLOW = '#ffd023';
const WOOD = '#6d5a34';
const SAND = '#9c8b6c';

function floor(b: BaseGeometry): void {
  // Break the slab around the two lift shafts and the two descending ducts.
  for (const [x1, z1, x2, z2] of [
    [-HALF_X, -HALF_Z, HALF_X, -702],
    [-HALF_X, -702, -547, -534], [-497, -702, HALF_X, -534],
    [-HALF_X, -534, HALF_X, -338],
    [-HALF_X, -338, -748, -242], [-652, -338, HALF_X, -242],
    [-HALF_X, -242, HALF_X, 242],
    [-HALF_X, 242, 652, 338], [748, 242, HALF_X, 338],
    [-HALF_X, 338, HALF_X, 534],
    [-HALF_X, 534, 497, 702], [547, 534, HALF_X, 702],
    [-HALF_X, 702, HALF_X, HALF_Z],
  ]) b.box(x1, -40, z1, x2, 0, z2, '#4b5248', { mat: 'ground' });
}

/** The sand outside the walls, where the mines lie. */
function desert(b: BaseGeometry): void {
  for (const [x1, z1, x2, z2] of [
    [-DESERT_HALF_X, -DESERT_HALF_Z, DESERT_HALF_X, -BASE_HALF_Z], [-DESERT_HALF_X, BASE_HALF_Z, DESERT_HALF_X, DESERT_HALF_Z],
    [-DESERT_HALF_X, -BASE_HALF_Z, -BASE_HALF_X, BASE_HALF_Z], [BASE_HALF_X, -BASE_HALF_Z, DESERT_HALF_X, BASE_HALF_Z],
  ]) b.builder.add(x1, -40, z1, x2, 0, z2, 'sand', { tint: tintFor('sand', SAND) });
}

function perimeter(b: BaseGeometry): void {
  const outerX = HALF_X + WALL;
  const outerZ = HALF_Z + WALL;
  b.box(-outerX, 0, -outerZ, outerX, WALL_TOP, -HALF_Z, CONCRETE);
  b.box(HALF_X, 0, -HALF_Z, outerX, WALL_TOP, GATE_START_Z, CONCRETE);
  b.box(HALF_X, 0, GATE_END_Z, outerX, WALL_TOP, HALF_Z, CONCRETE);
  for (const z of [646, GATE_END_Z]) b.box(HALF_X - 14, 0, z, HALF_X + 46, 268, z + 24, DARK_CONCRETE);
  b.box(HALF_X - 8, 244, 646, HALF_X + 40, 268, 954, DARK_CONCRETE);
  b.box(HALF_X - 11, 250, 660, HALF_X - 8, 262, 940, YELLOW, { look: true });
  b.box(HALF_X + 40, 250, 660, HALF_X + 43, 262, 940, YELLOW, { look: true });
  b.box(-HALF_X, 232, -HALF_Z, HALF_X, 240, -HALF_Z + 6, YELLOW, { look: true });

  // Keep even a jump off cover on the inside of the perimeter: the gates are the only way out.
  const clip = { visible: false, shoot: true };
  b.builder.add(-scale(outerX), WALL_TOP, -scale(outerZ), scale(outerX), 3200, -scale(HALF_Z), 'clip', clip);
  b.builder.add(scale(HALF_X), WALL_TOP, -scale(HALF_Z), scale(outerX), 3200, scale(HALF_Z), 'clip', clip);
}

function cover(b: BaseGeometry): void {
  for (const [x1, z1, x2, z2, height] of [
    [-480, -624, -240, -528, 96], [-72, -792, 168, -696, 96],
    [288, -720, 384, -528, 96], [-744, -576, -648, -400, 96], [672, -760, 768, -664, 72],
    [1430, -900, 1526, -660, 96], [1560, -880, 1656, -640, 96], [1480, 620, 1576, 860, 96],
    [700, -1290, 940, -1194, 96], [1000, -1270, 1096, -1174, 72], [-1600, -760, -1504, -520, 96],
  ]) b.box(x1, 0, z1, x2, height, z2, OLIVE, { mat: 'container' });

  for (const [x1, z1, x2, z2] of [[-216, -416, 24, -392], [672, -470, 860, -446]]) {
    b.box(x1, 0, z1, x2, 44, z2, '#a8976a', { mat: 'sandbag' });
  }
  for (const [x1, z1, x2, z2, height] of [
    [-565, -458, -295, -322, 74], [-1247, -616, -1133, -344, 132],
    [796, -640, 944, -560, 64], [1210, -1264, 1290, -1116, 64],
  ]) b.box(x1, 0, z1, x2, height, z2, OLIVE, { ghost: true, hidden: true, mat: 'metal' });
  // The fuel cistern: the client's base dressing draws it.
  b.box(-740, 0, -812, -590, 78, -748, OLIVE, { ghost: true, hidden: true, mat: 'metal' });

  for (const [x, z, top] of [
    [92, -600, 40], [134, -596, 40], [112, -598, 78], [620, -700, 40],
    [-900, -420, 40], [-862, -424, 40], [1240, -960, 44],
    [1470, 470, 38], [1512, 476, 38], [1490, 512, 38], [560, -1240, 38],
    [520, -1236, 38], [-1480, -1000, 38], [-1440, -1010, 38],
  ]) b.box(x - 19, top - 38, z - 19, x + 19, top, z + 19, WOOD, { mat: 'crate', hidden: true });

  for (const [x, z] of [[1570, -500], [-1080, -1180], [-1330, -1180]]) {
    b.box(x - 136, 0, z - 57, x + 136, 132, z + 57, OLIVE, { ghost: true, hidden: true, mat: 'container' });
  }
}

function yardPaint(b: BaseGeometry): void {
  for (let x = -560; x < 560; x += 110) b.box(x, 0.2, -506, x + 56, 0.9, -500, '#b9a03a', { look: true });
  for (let z = -620; z < -360; z += 70) b.box(1010, 0.2, z, 1016, 0.9, z + 36, '#b9a03a', { look: true });
  for (const [x, z, width, depth] of [[-420, -700, 130, 90], [430, -330, 90, 60], [900, -520, 120, 70], [-1000, -540, 140, 60]]) {
    b.box(x, 0.1, z, x + width, 0.5, z + depth, '#2b2f2a', { look: true });
  }
}

function liftCanopy(b: BaseGeometry): void {
  for (const dx of [-54, 54]) for (const dz of [-54, 54]) {
    const x = 700 + dx;
    const z = 290 + dz;
    b.box(x - 4, 0, z - 4, x + 4, 124, z + 4, YELLOW, { mat: 'metal' });
  }
  b.box(638, 124, 228, 762, 132, 352, DARK_CONCRETE, { roof: true });
  for (const [x1, z1, x2, z2] of [
    [644, 234, 756, 242], [644, 338, 756, 346], [644, 242, 652, 338], [748, 242, 756, 338],
  ]) b.box(x1, 0.2, z1, x2, 1.2, z2, YELLOW, { look: true });
}

export function addShell(b: BaseGeometry): void {
  floor(b);
  desert(b);
  b.mirrored(() => {
    perimeter(b);
    cover(b);
    yardPaint(b);
    liftCanopy(b);
    b.box(1008, 0, -912, 1200, 96, -720, CONCRETE);
    b.stairs(1008, 1104, -720, -528, '-z', 96, 'concrete', 0, DARK_CONCRETE);
  });
  b.builder.sealOutside(DESERT_HALF_X, DESERT_HALF_Z, 0);
}
