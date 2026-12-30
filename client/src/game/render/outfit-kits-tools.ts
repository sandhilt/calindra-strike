import type { KitBox } from './festive-kits.ts';
import type { OutfitKit } from './outfit-kits.ts';

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, rot?: readonly [number, number, number]): KitBox =>
  ({ w, h, d, x, y, z, color, rot });

const sides = [-1, 1];
const INK = 0x20252e;
const STEEL = 0x89929c;
const WHITE = 0xf4f3eb;
const BRASS = 0xe4ad48;
const MINT = 0x88ffac;
const SEA = 0x62d8ea;
const RUSSET = 0xad522b;
const CREAM = 0xedd7ac;
const SLATE = 0x526270;

// The visor is the glass at the centre of each stepped lens.
function lens(radius: number): KitBox[] {
  return Array.from({ length: 12 }, (_, i) => {
    const a = i * Math.PI / 6;
    return box(radius * 0.54, 1.6, 3, -radius * Math.sin(a), 8 + radius * Math.cos(a),
      -8.2 - 0.03 * i, [WHITE, STEEL, INK, STEEL][Math.floor(i / 3)], [0, 0, a]);
  });
}

const headset = [
  box(18, 1.5, 4, 0, 15.6, 0, INK),
  ...sides.flatMap(s => [
    box(1.6, 8, 3, s * 8.3, 12, 0, STEEL),
    box(4, 8, 8, s * 9, 8, 0, INK),
    box(1, 5, 5, s * 11, 8, 0, SEA),
  ]),
  box(1, 1, 11, 9, 5, -6, STEEL, [-0.32, 0, 0]),
  box(4, 2, 2, 8, 3.4, -11, INK),
];

const shell = { trim: '#303442', pants: '#414957', boots: '#20222b', body: [], shirt: null, feet: [] };

export const TOOL_OUTFIT_KITS = {
  'browser-orb': {
    ...shell, key: 'browser-orb', helmet: '#afb8bd',
    head: [
      ...lens(7.5),
      ...sides.flatMap(s => [
        box(3, 9, 11, s * 7.4, 8, 0, STEEL),
        box(2, 6, 7, s * 8.6, 8, 0, WHITE),
        box(2, 4, 1, s * 4.6, 8, -8.6, SEA),
      ]),
      box(2, 1.6, 1, -4, 9, -9.2, WHITE),
    ],
    torso: [
      box(12, 10, 2, 0, 14, 14, STEEL),
      box(8, 8, 1, 0, 14, 15.2, INK, [0, 0, Math.PI / 4]),
      box(4, 4, 1, 0, 14, 16, SEA),
    ],
  },
  'fire-fox': {
    ...shell, key: 'fire-fox', helmet: '#b3582d', pants: '#593c34',
    head: [
      ...sides.flatMap(s => [
        box(5, 8, 5, s * 6, 17, 0, RUSSET, [0, 0, -s * 0.2]),
        box(3, 5, 4, s * 7, 22, 0, INK),
        box(2.5, 5, 1, s * 6, 17, -2.6, CREAM),
        box(6, 4, 5, s * 7, 5, -6.1, CREAM, [0, 0, s * 0.35]),
        box(1.6, 2.8, 1, s * 4, 8, -8.8, BRASS),
      ]),
      box(7, 4, 7, 0, 3, -9, WHITE),
      box(3, 2, 2, 0, 4.3, -13, INK),
    ],
    torso: [
      box(6, 6, 10, 0, 7, 16, RUSSET, [-0.45, 0, 0]),
      box(8, 12, 7, 3, 14, 21, RUSSET, [0, 0, -0.4]),
      box(6, 7, 6, 4, 21, 21, 0xff7a22, [0, 0, 0.7]),
      box(3, 6, 4, 2, 25, 21, 0xffde62, [0, 0, -0.25]),
    ],
  },
  pointer: {
    ...shell, key: 'pointer', helmet: '#363840',
    head: [
      // Offset steps form a solid arrow pointing up and left.
      ...Array.from({ length: 6 }, (_, i) =>
        box(17 - i * 2.8, 2.1, 13 - i, -i * 1.4, 14.8 + i * 2, 0, WHITE)),
      box(4, 8, 3, 5.6, 12, -7, WHITE, [0, 0, 0.5]),
      box(1, 9, 1, 7.1, 18, 2, INK),
      ...sides.map(s => box(1, 4, 1.5, 7 + s, 23, 2, SEA, [0, 0, s * 0.6])),
    ],
    torso: [
      box(2, 11, 2, 0, 14, 14, WHITE),
      ...sides.map(s => box(7, 2, 2.5, 0, 14 + s * 5, 14.1, WHITE)),
    ],
  },
  'code-critter': {
    ...shell, key: 'code-critter', helmet: '#985841',
    head: [
      ...sides.flatMap(s => [
        box(1, 9, 1, s * 5, 18, 0, INK, [0, 0, -s * 0.4]),
        box(3, 3, 3, s * 7, 22, 0, BRASS),
        box(3, 3, 9, s * 8, 5, -3, RUSSET),
        box(5, 4, 5, s * 10, 5, -9, 0xdb7047),
        box(2, 5, 4, s * 12, 8, -9, 0xf39567, [0, 0, s * 0.3]),
        box(2, 3, 3, s * 8.8, 8, -9, 0xf39567),
        box(2, 3, 1, s * 4, 8, -8.8, WHITE),
      ]),
      box(5, 1, 2, 0, 3.1, -7, INK),
    ],
    torso: [
      box(15, 10, 2, 0, 14, 14, INK),
      ...sides.map(s => box(4, 1.2, 1, -3, 14 + s * 1.2, 15.4, MINT, [0, 0, -s * 0.7])),
      box(5, 1, 1, 3, 12, 15.4, MINT),
    ],
  },
  'codex-scribe': {
    ...shell, key: 'codex-scribe', helmet: '#ded9cd',
    head: [
      ...sides.flatMap(s => [
        box(2, 9.5, 4, s * 8, 18, 0, INK),
        box(5, 2, 3, s * 6, 22, 0, BRASS),
        box(5, 2, 3, s * 6, 14.2, 0, BRASS),
        box(3, 2, 1, s * 4.7, 8, -8.8, SEA),
        box(3, 5, 4, s * 7, 5.1, 0, STEEL),
      ]),
      box(6, 2, 2, 0, 3, -7, STEEL),
    ],
    torso: [
      box(12, 14, 2, 0, 14, 14.1, CREAM),
      ...sides.map(s => box(15, 3, 4, 0, 14 + s * 7, 15, WHITE)),
      ...[11, 14, 17].map(y => box(7, 0.7, 1, -1, y, 15.2, INK)),
      box(1, 21, 1, 4, 17, 17, BRASS, [0, 0, -0.45]),
      box(4, 10, 2, 7, 23, 17, SLATE, [0, 0, -0.45]),
    ],
  },
  'open-terminal': {
    ...shell, key: 'open-terminal', helmet: '#cdc9b7',
    head: [
      box(18, 13, 14, 0, 8.6, 0.4, CREAM),
      box(16, 9, 2, 0, 8, -7.3, INK),
      box(4, 1, 1, -5, 9, -8.6, MINT),
      box(2, 1, 1, 5.8, 3.1, -7, BRASS),
      box(14, 1, 11, 0, 15.2, 0, INK),
      box(13, 1.5, 10, 0, 19.5, 3, STEEL, [1, 0, 0]),
    ],
    torso: [
      box(14, 10, 3, 0, 14, 14, CREAM),
      ...[11, 13, 15, 17].map(y => box(9, 1, 1, 0, y, 15.8, INK)),
    ],
  },
  llama: {
    ...shell, key: 'llama', helmet: '#e7d9bd', pants: '#786153',
    head: [
      box(10, 11, 10, 0, 16, 0, CREAM),
      box(13, 7, 12, 0, 20, -2, WHITE),
      box(8, 5, 6, 0, 18, -10, CREAM),
      box(3, 1.5, 1, 0, 19, -13, INK),
      ...sides.flatMap(s => [
        box(3, 7, 4, s * 5, 24, -1, CREAM, [0, 0, -s * 0.2]),
        box(1.5, 4, 1, s * 5.3, 25, -3, RUSSET),
        box(2, 2.5, 1, s * 4.5, 21, -8.2, INK),
        box(2, 10, 8, s * 7, 11, 0, WHITE),
      ]),
    ],
    torso: [9, 14, 19].flatMap(y => [
      box(14, 4.6, 4, 0, y, 15, SLATE),
      box(7, 1, 1, -2, y, 17.2, INK),
      box(1.5, 1.5, 1, 5, y, 17.2, MINT),
    ]),
  },
  channels: {
    ...shell, key: 'channels', helmet: '#53495a',
    head: [
      ...headset,
      ...[0.85, 0, -0.85].map((angle, i) =>
        box(2, 13, 2, 0, 19, i * 2 - 2, [BRASS, MINT, 0xd56990][i], [0, 0, angle])),
    ],
    torso: [
      box(3, 4, 3, 0, 20, 15, INK),
      box(6, 7, 5, 0, 15, 15, BRASS),
      box(10, 2, 6, 0, 11, 15, BRASS),
      box(3, 3, 3, 0, 9, 15, WHITE),
    ],
  },
  meetings: {
    ...shell, key: 'meetings', helmet: '#373942',
    head: [
      ...headset, ...lens(5.6),
      box(2, 2, 1, 6, 13, -8, 0xff5149),
      box(2, 2, 1, -4.1, 9, -9, SEA),
    ],
    torso: [
      box(3, 9, 2, 0, 8, 14, STEEL),
      box(13, 13, 2, 0, 16, 14.5, INK),
      box(4, 7, 1, 0, 17, 15.8, WHITE),
      box(1, 3, 1, 0, 13, 16, WHITE),
      box(6, 1, 1, 0, 12, 16.1, WHITE),
      box(2, 16, 1, 0, 16, 17, 0xff5149, [0, 0, -0.78]),
    ],
  },
  whale: {
    ...shell, key: 'whale', helmet: '#596d7c',
    head: [
      // Broad forehead, low jaw and pleated throat.
      box(20, 6.5, 18, 0, 13.8, -2.1, SLATE),
      box(16, 3, 14, 0, 17, -1, SLATE),
      box(19, 4, 12, 0, 3, -6, WHITE),
      box(18, 1, 5, 0, 5, -9.1, INK),
      ...[-6, -3, 0, 3, 6].map(x => box(0.6, 2.6, 1, x, 2.8, -11.7, STEEL)),
      box(4, 1, 4, 0, 18.6, 0, INK),
      box(2, 6, 2, 0, 22, 0, SEA),
      ...sides.flatMap(s => [
        box(4, 8, 14, s * 8, 8, -2, SLATE),
        box(2.5, 3, 1, s * 8, 8, -9.4, INK),
        box(1, 1, 1, s * 8, 8.7, -10, WHITE),
        box(8, 2, 6, s * 11, 5, 2, SLATE, [0, 0, -s * 0.45]),
        box(7, 2, 2, s * 3, 25, 0, SEA, [0, 0, s * 0.4]),
        box(2, 3, 2, s * 7, 24, 0, SEA),
      ]),
    ],
    torso: [RUSSET, STEEL, 0x49747a].flatMap((color, i) => {
      const y = 9 + 5 * i;
      return [
        box(15, 4.8, 6, 0, y, 16, color),
        ...[-6, -3, 0, 3, 6].map(x => box(0.7, 4, 1, x, y, 19, INK)),
      ];
    }),
  },
} satisfies Record<string, OutfitKit>;
