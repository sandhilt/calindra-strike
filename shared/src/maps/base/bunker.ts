import { BLACK, CONCRETE, DARK_CONCRETE, scale, SHEET, STEEL, YELLOW, type BaseGeometry } from './geometry.ts';

const VENT = '#9aa3a0';
const BRACE = '#6f7a77';
const VENT_HEIGHT = 40;
const VENT_WIDTH = 44;
const PIPE_BLUE = '#7f98a3';
const PIPE_RED = '#c8472f';

export function hazardStripes(b: BaseGeometry, x1: number, z1: number, x2: number, z2: number, y: number): void {
  const count = 8;
  for (let i = 0; i < count; i++) {
    const from = i / count;
    const to = (i + 1) / count;
    b.box(x1 + (x2 - x1) * from, y, z1 + (z2 - z1) * from,
      x1 === x2 ? x1 + 3 : x1 + (x2 - x1) * to, y + 14, z1 === z2 ? z1 + 3 : z1 + (z2 - z1) * to,
      i % 2 ? YELLOW : BLACK, { look: true });
  }
}

function bunker(b: BaseGeometry): void {
  b.box(-288, 0, -264, -168, 160, -240, CONCRETE);
  b.box(-72, 0, -264, 288, 160, -240, CONCRETE);
  b.box(-168, 112, -264, -72, 160, -240, CONCRETE);
  hazardStripes(b, -168, -267, -72, -267, 114);

  for (const [z1, z2] of [[-264, -48], [48, 150], [194, 264]]) {
    b.box(288, 0, z1, 312, 160, z2, CONCRETE);
  }
  b.box(288, 40, 150, 312, 160, 194, CONCRETE);
  b.box(288, 96, -48, 312, 160, 48, CONCRETE);
  b.box(144, 0, -144, 192, 160, -96, DARK_CONCRETE);
  b.box(-312, 160, -264, 0, 176, 264, DARK_CONCRETE, { roof: true });
  b.stairs(24, 288, -330, -264, '+x', 176, 'concrete', 0, DARK_CONCRETE);

  b.box(4, 0, -218, 92, 62, -162, '#33414a', { ghost: true, mat: 'metal' });
  for (const x of [-280, -236, -192]) {
    b.box(x, 0, 196, x + 38, 92, 236, '#1d2529', { ghost: true, mat: 'metal' });
  }
  b.box(-286, 118, -236, -278, 126, 236, PIPE_BLUE, { look: true });
  b.box(-286, 132, -236, -278, 138, 236, PIPE_RED, { look: true });
}

function roofHelipad(b: BaseGeometry): void {
  // The preview's pad is painted above the roof slab. Use box geometry for its H and rim lights.
  const y = 176;
  for (const x of [-56, 31]) b.builder.deco(x, y + 0.2, -73, x + 25, y + 1, 73, 'white', 0xe9ebdd);
  b.builder.deco(-31, y + 0.2, -13, 31, y + 1, 13, 'white', 0xe9ebdd);
  for (let i = 0; i < 16; i++) {
    const a = i * (Math.PI / 8);
    const x = 212 * Math.cos(a);
    const z = 212 * Math.sin(a);
    b.builder.deco(x - 4, y + 0.2, z - 4, x + 4, y + 5, z + 4, 'glow', i % 2 ? 0xffd23a : 0x58ffa0);
  }
}

function standUpDucts(b: BaseGeometry): void {
  const sheet = { duct: true };
  const roof = { duct: true, roof: true };
  for (const [x1, x2] of [[312, 496], [608, 816]]) {
    b.box(x1, 0, -56, x2, 96, -48, SHEET, sheet);
  }
  b.box(312, 0, 48, 816, 96, 56, SHEET, sheet);
  for (const x of [496, 600]) b.box(x, 0, -432, x + 8, 96, -48, SHEET, sheet);
  b.box(312, 96, -56, 816, 104, 56, STEEL, roof);
  b.box(496, 96, -432, 608, 104, -56, STEEL, roof);
  hazardStripes(b, 496, -435, 608, -435, 96);

  for (const [x1, x2] of [[-672, -384], [-288, 288], [384, 672]]) {
    b.box(x1, 0, -960, x2, 96, -952, SHEET, sheet);
  }
  b.box(-672, 96, -1064, 672, 104, -952, STEEL, roof);
  b.box(-672, 0, -1064, 150, 96, -1056, SHEET, sheet);
  b.box(194, 0, -1064, 672, 96, -1056, SHEET, sheet);
  b.box(150, 40, -1064, 194, 96, -1056, SHEET, sheet);
  hazardStripes(b, -384, -952, -288, -952, 96);
  hazardStripes(b, 288, -952, 384, -952, 96);
  hazardStripes(b, -675, -1056, -675, -956, 96);
  hazardStripes(b, 672, -1056, 672, -956, 96);
}

function crawlVent(b: BaseGeometry, x1: number, x2: number, z: number, gaps: readonly [number, number][] = []): void {
  let start = x1;
  for (const [from, to] of [...gaps, [x2, x2]]) {
    if (from > start) b.box(start, 0, z + VENT_WIDTH, from, VENT_HEIGHT, z + VENT_WIDTH + 3, VENT, { duct: true });
    start = to;
  }
  b.box(x1, 0, z - 3, x2, VENT_HEIGHT, z, VENT, { duct: true });
  b.box(x1, VENT_HEIGHT, z - 3, x2, VENT_HEIGHT + 3, z + VENT_WIDTH + 3, VENT, { roof: true, duct: true });
  for (let x = x1 + 40; x < x2; x += 72) {
    b.box(x, 43, z - 5, x + 4, 46, z + 49, BRACE, { look: true, roof: true, mat: 'metal' });
    b.box(x, 0, z - 6, x + 4, 46, z - 3, BRACE, { look: true, mat: 'metal' });
    b.box(x, 0, z + 47, x + 4, 46, z + 50, BRACE, { look: true, mat: 'metal' });
  }
}

function crawlDucts(b: BaseGeometry): void {
  crawlVent(b, 312, 816, 150);
  crawlVent(b, 1200, 1424, 110);
  b.box(-903, 0, -1290, -900, 40, -1008, VENT, { duct: true });
  b.box(-856, 0, -1246, -853, 40, -1008, VENT, { duct: true });
  b.box(-903, 40, -1293, -853, 43, -1008, VENT, { duct: true, roof: true });
  crawlVent(b, -856, -300, -1290, [[-560, -516]]);
  b.box(-903, 0, -1293, -856, 40, -1290, VENT, { duct: true });
  b.box(147, 0, -1104, 150, 40, -1064, VENT, { duct: true });
  b.box(194, 0, -1104, 197, 40, -1064, VENT, { duct: true });
  b.box(147, 40, -1104, 197, 43, -1064, VENT, { duct: true, roof: true });
}

function pipes(b: BaseGeometry): void {
  for (const z of [-44, 40]) b.box(312, 84, z, 816, 88, z + 4, '#1c1c1a', { look: true });
  for (const z of [-150, -174, -198]) {
    b.box(312, 128, z - 6, 816, 140, z + 6, z === -174 ? PIPE_RED : PIPE_BLUE, { look: true });
  }
  for (const x of [1250, 1274]) b.box(x - 7, 140, -640, x + 7, 154, 620, PIPE_BLUE, { look: true });
  for (const z of [-600, -300, 0, 300, 600]) b.box(1240, 0, z - 5, 1246, 160, z + 5, DARK_CONCRETE, { look: true });
}

export function addBunker(b: BaseGeometry): void {
  b.box(-44, 0, -28, 44, 42, 28, '#2a3338', { ghost: true, mat: 'metal' });
  b.box(-31, 42, -2, 31, 63, 3, '#33414a', { look: true, mat: 'metal' });
  b.box(-27, 47, -2.2, 27, 60, -2, '#46ffd0', { look: true, mat: 'glow' });
  b.builder.light(scale(0), 110, scale(0), '#46ffd0');
  b.mirrored(() => {
    bunker(b);
    standUpDucts(b);
    crawlDucts(b);
    pipes(b);
  });
  roofHelipad(b);
}
