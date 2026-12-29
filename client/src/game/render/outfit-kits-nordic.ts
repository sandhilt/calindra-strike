import type { KitBox } from './festive-kits.ts';
import type { OutfitKit } from './outfit-kits.ts';

/*
 * Nordic ornaments carry the silhouette even when the team colours the helmet and trousers. Head units follow
 * avatar-proportions.ts (y up from the neck, the visor at z -7.4); torso units have y 0 at the hips.
 */

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, rot?: readonly [number, number, number]): KitBox =>
  ({ w, h, d, x, y, z, color, rot });

/* Odin */
const ODIN_HAT = 0x2f3d52;
const ODIN_SKIN = 0xe0c3a6;
const ODIN_BEARD = 0xb4bcc6;
const ODIN_BEARD_TIP = 0x9aa4af;
const ODIN_GOLD = 0xd9a441;
const LEATHER = 0x5a3a22;
const RAVEN = 0x14161a;
const RAVEN_BEAK = 0x3a3a3a;
const CLOAK = 0x1f2f57;
/* Valkyrie */
const STEEL = 0xc7d0d9;
const STEEL_DARK = 0x9aa6b2;
const WING = 0xeef2f5;
const BLOND = 0xffe08a;
const BLOND_DARK = 0xe8c060;
const GOLD = 0xd9a441;
const GOLD_LIGHT = 0xf1d27a;
/* Frost giant */
const ICE = 0xbfe3ef;
const ICE_DARK = 0x7fb9d4;
const ICE_SPIKE = 0xe8f7ff;
const ICICLE = 0xdff6ff;
const FUR_WHITE = 0xf2f6f8;
/* Fenrir */
const WOLF = 0x4b5058;
const WOLF_DARK = 0x2c2f35;
const WOLF_MUZZLE = 0xd9dde2;
const INNER_EAR = 0x8a8f97;
const NOSE_BLACK = 0x14161a;
const TEETH = 0xf4f1e8;
const CHAIN_BRIGHT = 0xe8edf2;
/* Forge dwarf */
const DWARF_SKIN = 0xc98f68;
const LEATHER_CAP = 0x6b4a2b;
const IRON = 0x8e979e;
const BRASS = 0xc9962e;
const LENS = 0x7fd3e0;
const DWARF_BEARD = 0xc8642a;
const DWARF_BEARD_LIGHT = 0xe39a4f;
const APRON = 0x4e3524;
const SOOT_LEATHER = 0x3b2516;
const WOOD = 0x6b4226;
/* Draugr */
const DRAUGR_SKIN = 0xb6d9cc;
const RUST = 0xb5612e;
const RUST_DARK = 0x7a3e1e;
const BONE = 0xe6dcc4;
const BONE_DARK = 0xb8ab8c;
const WRAP = 0xd8d2c0;
const WRAP_DARK = 0xb3ac98;
const EYE_GLOW = 0x9ee8ff;
const HOOD = 0x6b717a;
const HOOD_DARK = 0x4d535b;
const BASALT = 0x302b32;
const EMBER = 0xff8134;
const PEARL = 0xfff5da;
const AUBURN = 0x80402c;
const SCALE = 0x393747;

/** Spike of the frost giant's crown: x, height and tilt. Uneven heights, so the crown is not a comb. */
const ICE_SPIKES: readonly (readonly [number, number, number])[] = [
  [-5, 5, 0.15],
  [-2.4, 9, 0.05],
  [0.2, 4, -0.05],
  [2.8, 7, -0.1],
  [5.2, 3, -0.2],
];

/** Icicle under the frost giant's chin: x and length. */
const ICICLES: readonly (readonly [number, number])[] = [
  [-3.6, 6],
  [-1.8, 9],
  [0, 5],
  [1.8, 8],
  [3.6, 6],
];

export type NordicOutfitKey = 'odin' | 'valkyrie' | 'frost-giant' | 'fenrir-wolf' | 'forge-dwarf' | 'draugr'
  | 'fire-giant' | 'light-elf' | 'freya' | 'nidhogg';

/** One side of a valkyrie's wing: four feathers, each a little higher and further back than the last. */
function wing(side: 1 | -1): KitBox[] {
  return [0, 1, 2, 3].map((i) =>
    box(2.8, 7.4 - i * 0.6, 2.6, side * (8.6 + i * 1.6), 16.2 + i * 1.7, 2.6 + i * 2.4, WING, [-0.7 - i * 0.12, 0, side * (0.5 + i * 0.15)]),
  );
}

export const NORDIC_OUTFIT_KITS: { readonly [K in NordicOutfitKey]: OutfitKit } = {
  odin: {
    key: 'odin',
    helmet: '#e0c3a6',
    head: [
      // A wide traveller's hat in darker blue-grey, its brim drooping at the front and back.
      box(27, 1.0, 22, 0, 14.6, -0.5, ODIN_HAT, [0.12, 0, 0]),
      box(10, 6, 10, 0, 18.4, 0, ODIN_HAT),
      // A long grey beard down the chest from the visor's bottom edge, with a longer tip.
      box(7.2, 21, 2.6, 0, -6.5, -8.4, ODIN_BEARD),
      box(4.4, 5, 2.4, 0, -19.5, -8.4, ODIN_BEARD_TIP),
      // A gold patch over the right side of the visor, clear of its aiming middle, and the leather strap round the side.
      box(3, 4, 0.8, 4.6, 8, -8.2, ODIN_GOLD),
      box(0.8, 8.6, 14.4, 7, 7.2, 0, LEATHER),
    ],
    torso: [
      box(23.6, 3.2, 14.6, 0, 1.4, 0, 0x3b2a1c),
      // A dark blue cloak over the pack.
      box(18, 22, 1.8, 0, 13.5, 14.7, CLOAK),
      // A clear black raven on the left shoulder base, its beak to the front.
      box(5.6, 4.4, 8, -12.8, 26.8, 0.4, RAVEN),
      box(3.4, 3.4, 3.4, -13, 30, -3, RAVEN),
      box(1.8, 1.4, 3, -13, 30, -5.2, RAVEN_BEAK),
      box(2.6, 1, 5, -13, 25.2, 5, RAVEN),
    ],
    body: [],
    shirt: null,
    feet: [],
    trim: '#3b2a1c',
    pants: '#3a3f48',
    boots: '#2a1f16',
  },
  valkyrie: {
    key: 'valkyrie',
    helmet: '#c7d0d9',
    head: [
      // A light steel winged helmet: a dome with a rim, and feathered wings swept back and up from each side.
      box(12.6, 3, 12.6, 0, 16.4, 0, STEEL),
      box(9, 2, 9, 0, 18.9, 0, STEEL),
      box(14.8, 0.8, 14.8, 0, 14.4, 0, STEEL_DARK),
      ...wing(1),
      ...wing(-1),
      // A long blond braid over the back, from the head down behind the pack.
      box(4, 3.6, 8, 0, 3, 10.8, BLOND),
      box(4, 4, 2.6, 0, -1.2, 15, BLOND),
      box(3.6, 4, 2.6, 0.7, -5.2, 15, BLOND_DARK),
      box(3.8, 4, 2.6, -0.7, -9.2, 15, BLOND),
      box(3.6, 4, 2.6, 0.7, -13.2, 15, BLOND_DARK),
      box(3, 4, 2.4, -0.4, -17.2, 15, BLOND),
    ],
    torso: [
      // A gold belt with a buckle.
      box(24.2, 3.2, 14.6, 0, 1.4, 0, GOLD),
      box(3.6, 3, 1, 0, 1.4, -7.8, GOLD_LIGHT),
    ],
    body: [],
    shirt: null,
    feet: [],
    trim: '#4a4f57',
    pants: '#2f3a4a',
    boots: '#3a2a1a',
  },
  'frost-giant': {
    key: 'frost-giant',
    helmet: '#bfe3ef',
    head: [
      // A band of ice with a crown of spikes of uneven heights.
      box(12.6, 1.8, 14.2, 0, 15.9, 0, ICE_DARK),
      ...ICE_SPIKES.map(([x, h, tilt]) => box(2.2, h, 2.2, x, 16.8 + h / 2, 0, ICE_SPIKE, [0, 0, tilt])),
      // A block of beard under the visor, with icicles of uneven lengths hanging from it.
      box(9, 3.6, 4.2, 0, 0.6, -6.2, ICE_DARK),
      ...ICICLES.map(([x, h]) => box(1.2, h, 1.2, x, -0.4 - h / 2, -6.8, ICICLE)),
    ],
    torso: [
      // Fur round the hips, above the legs.
      box(26, 4.6, 16, 0, 1.0, 0, FUR_WHITE),
    ],
    body: [],
    shirt: null,
    feet: [],
    trim: '#5d8ea6',
    pants: '#6e8fa3',
    boots: '#3d5a6b',
  },
  'fenrir-wolf': {
    key: 'fenrir-wolf',
    helmet: '#4b5058',
    head: [
      // Tall upright pointed ears with a pale inside.
      box(3.6, 6, 2.6, -4.2, 17.4, 0.4, WOLF, [0, 0, 0.1]),
      box(3.6, 6, 2.6, 4.2, 17.4, 0.4, WOLF, [0, 0, -0.1]),
      box(2.2, 4, 1.8, -4.2, 22.4, 0.4, WOLF, [0, 0, 0.15]),
      box(2.2, 4, 1.8, 4.2, 22.4, 0.4, WOLF, [0, 0, -0.15]),
      box(1.6, 5.2, 0.6, -4.2, 18.6, -1, INNER_EAR),
      box(1.6, 5.2, 0.6, 4.2, 18.6, -1, INNER_EAR),
      // A long grey-white muzzle under the visor, a black nose and teeth.
      box(6.4, 4, 8.6, 0, 2.6, -10.4, WOLF_MUZZLE),
      box(2.6, 2.2, 1.6, 0, 3.4, -15.1, NOSE_BLACK),
      ...[-2.2, -0.7, 0.8, 2.3].map((x) => box(0.9, 1.8, 0.9, x, 0.4, -14.9, TEETH)),
    ],
    torso: [
      // Grey-white fur on the chest.
      box(8, 9, 1.4, 0, 7, -9.6, WOLF_MUZZLE),
      // A broken bright chain at the neck: three links on the chest, a gap, and the loose end.
      box(1.4, 2.6, 0.5, 0, 20.4, -9.4, CHAIN_BRIGHT),
      box(1.4, 2.6, 0.5, -1.2, 18, -9.6, CHAIN_BRIGHT, [0, 0, 0.7]),
      box(1.4, 2.6, 0.5, 1.2, 15.6, -9.4, CHAIN_BRIGHT, [0, 0, -0.7]),
      box(1.4, 2.6, 0.5, 2.6, 13.4, -9.6, CHAIN_BRIGHT, [0, 0, 0.9]),
      // A bushy tail from the bottom of the pack.
      box(3.6, 3.6, 8, 0, 4.4, 17.4, WOLF),
      box(2.8, 2.8, 6, 0, 2.4, 24.4, WOLF),
      box(2.4, 2.4, 2.8, 0, 2.4, 28, WOLF_DARK),
    ],
    body: [],
    shirt: null,
    feet: [],
    trim: '#2c2f35',
    pants: '#3c4148',
    boots: '#22252a',
  },
  'forge-dwarf': {
    key: 'forge-dwarf',
    helmet: '#c98f68',
    head: [
      // A round leather cap with an iron band.
      box(14.8, 1.2, 14.8, 0, 14.2, 0, IRON),
      box(14.4, 3.2, 14.4, 0, 16.2, 0, LEATHER_CAP),
      box(12.2, 2, 12.2, 0, 18.8, 0, LEATHER_CAP),
      // Big round brass welding goggles pushed up on the brow: a brass ring in two bars, and a blue lens.
      ...[-3.6, 3.6].flatMap((x) => [
        box(5, 3.4, 0.6, x, 17.4, -7.9, BRASS),
        box(3.4, 5, 0.6, x, 17.4, -7.7, BRASS),
        box(3.2, 3.2, 0.8, x, 17.4, -7.3, LENS),
      ]),
      // A moustache in the lighter ginger, its ends curled up, under the visor.
      box(15, 2.6, 2.6, 0, 3.8, -10.6, DWARF_BEARD_LIGHT),
      ...[-1, 1].map((s) => box(2.4, 2.4, 2.4, s * 8.2, 3.2, -9.8, DWARF_BEARD_LIGHT)),
      // The beard, in two shades of ginger and stepping in as it goes down. Each step sits a little further forward than the
      // one above, so it reads as a beard with depth and not a flat board.
      box(20, 6.2, 4.2, 0, -0.6, -8.2, DWARF_BEARD),
      box(16, 9.7, 3.6, 0, -8.55, -9, DWARF_BEARD),
      box(11, 5, 3.4, 0, -15.9, -9.6, DWARF_BEARD_LIGHT),
      // Two braids hang from the last step, with a gap between them where the leather apron shows, each with an iron ring.
      ...[-1, 1].flatMap((s) => [
        box(3.4, 3.2, 3.4, s * 3.7, -20, -10, DWARF_BEARD),
        box(4.2, 1.2, 4.2, s * 3.7, -22.2, -10, IRON),
        box(3, 2.2, 3, s * 3.7, -23.9, -10, DWARF_BEARD_LIGHT),
      ]),
    ],
    torso: [
      // The belt is the same width and depth as the body, so the waist line is straight.
      box(24.6, 3.2, 14.6, 0, 1.4, 0, SOOT_LEATHER),
      box(3.4, 3, 1, 0, 1.4, -7.8, IRON),
      // A soot-brown leather apron below the beard.
      box(15.4, 12.4, 1.2, 0, -5.2, -9, APRON),
      // A hammer on the back, its head across the pack.
      box(1.2, 16, 4.2, 4, 13, 15.9, WOOD),
      box(5, 3.6, 3.2, 4, 22, 15.6, IRON),
    ],
    body: [],
    shirt: null,
    feet: [],
    trim: '#3b2516',
    pants: '#4a3b2c',
    boots: '#2a1a10',
  },
  draugr: {
    key: 'draugr',
    helmet: '#b6d9cc',
    head: [
      // A rusted, dented helmet of orange-brown rust with a broken horn: a stub on one side and a jagged horn on the other.
      box(14.6, 0.8, 14.6, 0, 14.4, 0, RUST_DARK),
      box(13.2, 3, 13.2, 0, 16.4, 0, RUST),
      box(4.4, 1.2, 3.6, 3, 18.4, -2.2, RUST_DARK),
      box(2.4, 3.2, 2.4, -7.6, 16.4, 0, BONE, [0, 0, 0.35]),
      box(2.2, 4.2, 2.2, 7.8, 17.8, 0, BONE, [0, 0, -0.55]),
      box(1.6, 1.6, 1.6, 9.9, 20.2, 0.3, BONE_DARK, [0.3, 0, -0.9]),
      // A bony brow and cheekbones on the pale face, and cold ice-blue eyes glowing at the visor's edges.
      box(12.4, 1.2, 1.4, 0, 11.4, -7.8, BONE),
      box(1.6, 3, 1.2, -5.6, 3.6, -7.6, BONE),
      box(1.6, 3, 1.2, 5.6, 3.6, -7.6, BONE),
      box(1.2, 1.4, 0.8, -5.2, 8.2, -8.2, EYE_GLOW),
      box(1.2, 1.4, 0.8, 5.2, 8.2, -8.2, EYE_GLOW),
    ],
    torso: [
      box(24.6, 3.2, 14.6, 0, 1.4, 0, 0x2a2e2c),
      box(3.4, 3, 1, 0, 1.4, -7.8, BONE),
      // Torn pale wraps across the chest.
      box(1.2, 11, 0.6, -2.8, 12, -10.3, WRAP),
      box(1.6, 8, 0.6, 2.8, 10.5, -10.4, WRAP),
      box(6.6, 1, 0.6, 0, 16.5, -10.5, WRAP_DARK),
      // A torn grey hood over the shoulders and down the back.
      box(16.4, 3.4, 15, 0, 24.8, 0, HOOD),
      box(13, 9, 1.6, -1, 17, 14.6, HOOD),
      box(4, 4, 1.6, -4.4, 8.2, 14.6, HOOD_DARK),
      box(3, 3, 1.6, 2.5, 9.4, 14.6, HOOD_DARK),
    ],
    body: [],
    shirt: null,
    feet: [],
    trim: '#2a2e2c',
    pants: '#3d4541',
    boots: '#1f2422',
  },
  'fire-giant': {
    key: 'fire-giant',
    helmet: '#302b32',
    head: [
      // Wide hooked horns with a molten seam between the rock and the tip.
      ...[-1, 1].flatMap((s) => [
        box(9, 5, 6, s * 9, 14, 0, BASALT, [0, 0, s * 0.32]),
        box(4.6, 2, 5, s * 12, 18, 0, EMBER),
        box(3.6, 6, 4, s * 11.6, 21, 0, BASALT, [0, 0, s * 0.22]),
        box(1.3, 5, 1, s * 5.6, 12.8, -7.7, EMBER, [0, 0, s * 0.4]),
        box(1.2, 6, 1, s * 4, 11, 7.6, EMBER, [0, 0, s * 0.5]),
        box(1, 5, 1, s * 3.8, 6.6, 7.3, GOLD_LIGHT, [0, 0, -s * 0.55]),
      ]),
      box(13, 4, 3, 0, 3, -7, BASALT),
      box(9, 1, 1, 0, 3, -8.6, EMBER),
    ],
    torso: [
      ...[-1, 1].flatMap((s) => [
        box(8, 4, 9.6, s * 11, 28, 1, BASALT, [0, 0, -s * 0.24]),
        box(1.4, 4, 10.4, s * 11, 28.2, 1, EMBER, [0, 0, -s * 0.24]),
      ]),
      box(1.6, 9, 1, 1, 16, -10, EMBER, [0, 0, -0.5]),
      box(1.3, 7, 1, 0, 10, -10.2, GOLD_LIGHT, [0, 0, 0.45]),
    ],
    body: [], shirt: null, feet: [],
    trim: '#342d30', pants: '#423b41', boots: '#221e22',
  },
  'light-elf': {
    key: 'light-elf',
    helmet: '#eccdb4',
    head: [
      box(16, 4, 16, 0, 16, 0, PEARL),
      box(14.4, 15, 3, 0, 9, 8, PEARL),
      box(16.6, 1.8, 17, 0, 13, 0, GOLD),
      box(3, 3, 1, 0, 13.4, -8.7, GOLD_LIGHT, [0, 0, 0.78]),
      ...[-1, 1].flatMap((s) => [
        box(3, 13.4, 3, s * 7, 8, -5, PEARL),
        box(8, 3.6, 2.6, s * 10.4, 10, 0, 0xf4ccb1, [0, 0, s * 0.55]),
        box(4, 2.2, 2, s * 14, 13.8, 0, 0xf4ccb1, [0, 0, s * 0.85]),
        box(1.2, 3, 1.2, s * 10, 7, -1, GOLD),
      ]),
    ],
    torso: [
      box(3, 3, 1, 0, 21.5, -9.8, GOLD_LIGHT, [0, 0, 0.78]),
      box(2, 16, 1, 0, 15, 14.7, GOLD),
    ],
    body: [], shirt: null, feet: [],
    trim: '#766957', pants: '#827f76', boots: '#514a44',
  },
  freya: {
    key: 'freya',
    helmet: '#e6b99c',
    head: [
      box(16, 5, 16, 0, 16, 0, AUBURN),
      box(15.4, 12.6, 3, 0, 9, 7.6, AUBURN),
      // A gold crown, so the head reads as Freya's and the braids do not pass for a beard.
      box(13, 1.6, 4, 0, 19.2, -6.6, GOLD),
      ...[-4.5, 0, 4.5].map((x) => box(1.8, x === 0 ? 4 : 2.6, 1.8, x, x === 0 ? 21.8 : 21, -6.6, GOLD_LIGHT)),
      ...[-1, 1].flatMap((s) => [
        box(8, 3, 4, s * 4.5, 15, -7.3, 0xb76b40, [0, 0, -s * 0.38]),
        ...[0, 1, 2, 3, 4, 5].map((i) =>
          box(4, 4.6, 4, s * (8.4 + i * 0.9), 12 - i * 3.5, -6.2 - i, i % 2 ? AUBURN : 0xb76b40, [0, 0, s * (i % 2 ? 0.45 : -0.45)])),
        box(4.2, 1.6, 4.2, s * 12.9, -7.6, -11, GOLD),
        box(3, 4, 3, s * 12.9, -10, -11.3, AUBURN),
      ]),
    ],
    torso: [
      // Brisingamen hangs between the braids. The pendant sits above the vest.
      box(16, 2, 2, 0, 25, -10, GOLD),
      box(5, 5, 2, 0, 23.2, -11, GOLD_LIGHT, [0, 0, 0.78]),
      box(3, 3, 1, 0, 23.2, -12.2, 0xb64c24, [0, 0, 0.78]),
      box(24, 5, 6, 0, 25, 11.4, 0x584539),
      ...[-1, 1].flatMap((s) => [0, 1, 2, 3].flatMap((i) => [
        box(4.5, 26 - i * 3, 2, s * (4.2 + i * 2.9), 13 + i * 1.5, 15 - i * 0.6, i % 2 ? 0x705747 : 0x947a62, [0, 0, s * 0.14]),
        box(4, 4, 2.2, s * (5.4 + i * 2.8), 2 + i * 3, 15.35 - i * 0.6, BONE, [0.12, 0, s * 0.17]),
      ])),
    ],
    body: [], shirt: null, feet: [],
    trim: '#523831', pants: '#514048', boots: '#382523',
  },
  nidhogg: {
    key: 'nidhogg',
    helmet: '#393747',
    head: [
      // Lighter than the scales, so the snout stands out against the gun.
      box(11, 5, 12, 0, 2.6, -12, 0x7d6da6),
      box(9, 2, 10, 0, -2.6, -12, 0x9a8fc0),
      ...[-1, 1].flatMap((s) => [
        box(4, 12, 4, s * 6, 16, 5, BONE, [0.85, 0, -s * 0.3]),
        box(2.4, 6, 2.4, s * 8.3, 21, 12, BONE_DARK, [1, 0, -s * 0.2]),
        box(7.5, 2.5, 4, s * 4, 12.7, -7, SCALE, [0, 0, s * 0.25]),
        box(2, 1.6, 2, s * 3, 4, -17.6, NOSE_BLACK),
        box(1.6, 3, 1.6, s * 4, -0.8, -17, TEETH),
        box(1, 2, 1, s * 1.6, -0.5, -17.4, TEETH),
      ]),
    ],
    torso: [
      ...[-1, 1].flatMap((s) => [
        box(3, 20, 4, s * 8, 23, 16, SCALE, [0, 0, -s * 0.47]),
        box(2.6, 25, 3, s * 13, 20, 17, BONE_DARK, [0, 0, s * 0.08]),
        box(7, 17, 2, s * 9.5, 18, 16, 0x625b71, [0, 0, -s * 0.22]),
        box(2, 13, 2, s * 9, 13, 17.8, SCALE, [0, 0, -s * 0.36]),
      ]),
      box(5, 5, 13, 0, 3, 18, SCALE, [0.34, 0, 0]),
      box(4, 4, 14, 4, 0, 28, SCALE, [0, 0.65, 0]),
      box(3, 3, 9, 11, 2, 34, BONE_DARK, [-0.55, 1, 0]),
    ],
    body: [], shirt: null, feet: [],
    trim: '#272532', pants: '#464251', boots: '#24212b',
  },
};
