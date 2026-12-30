import * as THREE from 'three';
import { brandImage } from '../../brand.ts';
import { type KitBox, mergeKit } from './festive-kits.ts';

/** Who wears a uniform instead of a player colour or an outfit: the two teams of the zombie mode and the base's staff. */
export type UniformId = 'task-force' | 'zombie' | 'scientist';

/** One place for the Eitri mark on the upper body: a square patch, facing front (-z) or back (+z). */
export interface MarkSpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  readonly back: boolean;
}

/**
 * A uniform as cloth plus boxes. The cloth covers the torso, arms, shoulders and trousers. The boxes are the gear over it, in
 * the frames that the outfits use (head: y up from the neck; torso: y 0 at the hips; leg: y 0 at the hip, boots at -32 to -27).
 */
export interface Uniform {
  readonly cloth: ClothId;
  readonly trousers: ClothId;
  readonly skin: string;
  readonly trim: string;
  readonly boots: string;
  readonly gloves: string;
  /** The lens over the eyes and the light it gives off. */
  readonly lens: string;
  readonly glow: string;
  readonly head: readonly KitBox[];
  readonly torso: readonly KitBox[];
  /** Gear of both legs, then of the right leg alone (the holster side). */
  readonly leg: readonly KitBox[];
  readonly rightLeg: readonly KitBox[];
  readonly mark: string;
  readonly marks: readonly MarkSpot[];
}

/** The camouflage a soldier wears: the woodland of the base, and four repaints of its pattern (preview's desert, white, blue, forest green). */
export type CamoId = 'woodland' | 'forest' | 'desert' | 'white' | 'blue';
export const CAMOS: readonly CamoId[] = ['woodland', 'forest', 'desert', 'white', 'blue'];

export type ClothId = CamoId | 'rags' | 'lab';

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, rot?: readonly [number, number, number]): KitBox =>
  ({ w, h, d, x, y, z, color, rot });
const sides = (make: (side: 1 | -1) => readonly KitBox[]): KitBox[] => [...make(-1), ...make(1)];

/* Field gear: coyote webbing over the camouflage, dark rubber and steel. */
const COVER = 0x55603a;
const COVER_DARK = 0x39422a;
const WEB = 0x7a6b45;
const POUCH = 0x625636;
const RUBBER = 0x1b1c1a;
const STEEL = 0x4a4f4c;
const SCARF = 0x9a8557;
const PATCH = 0x2a3220;

const TASK_FORCE: Uniform = {
  cloth: 'woodland',
  trousers: 'woodland',
  skin: '#b07a55',
  trim: '#4b4a30',
  boots: '#5d4a31',
  gloves: '#2a2b25',
  lens: '#16211f',
  glow: '#04110c',
  head: [
    // A ballistic helmet over the ears: shell, crown, brim, ear cuts, side rails and the night vision mount.
    box(16.4, 5.4, 16.6, 0, 13.1, 0.3, COVER),
    box(13.2, 2, 13.4, 0, 16.6, 0.4, COVER),
    box(15, 1.2, 2.2, 0, 11, -9, COVER_DARK),
    ...sides((s) => [
      box(1.4, 5, 9, s * 8, 8.6, 2.4, COVER),
      box(1, 1.8, 8.4, s * 8.7, 12.6, 0.2, RUBBER),
      box(2.4, 4.6, 5, s * 8.1, 6.4, 1.4, RUBBER),
      box(0.8, 5.4, 1.2, s * 7.4, 3.6, -3.4, WEB),
    ]),
    box(16.8, 1.1, 17, 0, 11.7, 0.3, WEB),
    box(3.6, 3, 1.6, 0, 13.8, -8.6, RUBBER),
    box(6.6, 1.2, 1.4, 0, 1.7, -7.4, WEB),
    // Goggle frame and strap round the lens.
    box(13.6, 1, 2.6, 0, 11, -7.4, RUBBER),
    box(13.6, 1, 2.6, 0, 5, -7.4, RUBBER),
    ...sides((s) => [box(1.4, 6, 9, s * 7.2, 8, -3.6, RUBBER)]),
    // Microphone boom from the left headset.
    box(0.8, 0.8, 6.4, -7.6, 4, -4.6, RUBBER),
    box(2.2, 1.2, 1.2, -6.4, 3.4, -7.9, RUBBER),
    // A shemagh round the neck.
    box(12.6, 3.4, 12.4, 0, -0.1, 0, SCARF),
    box(9, 2.6, 3, 0, -1.6, -6.6, SCARF, [0.25, 0, 0]),
  ],
  torso: [
    // Plate carrier: front plate, shoulder straps, webbing rows and the admin pouch.
    box(19.6, 13.6, 2.4, 0, 14.6, -8.3, COVER_DARK),
    ...[10.2, 12.6].map((y) => box(19.8, 0.8, 2.6, 0, y, -8.4, WEB)),
    // Three rifle magazines in open pouches, tops showing.
    ...[-6.2, 0, 6.2].flatMap((x) => [
      box(5.2, 5.6, 2.6, x, 6.9, -10.2, POUCH),
      box(4, 2.2, 1.6, x, 10.6, -10.1, RUBBER),
      box(5.4, 1, 2.8, x, 8.6, -10.3, WEB),
    ]),
    ...sides((s) => [
      box(4.2, 1.6, 15.4, s * 7, 25, 0, WEB),
      box(1.4, 8, 14.4, s * 12.6, 10, 0, COVER_DARK),
      // Upper sleeve pocket with the unit patch, below the shoulder.
      box(0.8, 5, 5, s * 17.8, 21, 0, PATCH),
    ]),
    // Radio with its antenna on the left, first aid pouch on the right.
    box(3.6, 7, 3.4, -9.4, 16.6, -10, RUBBER),
    box(0.7, 15, 0.7, -10.4, 26.5, -9.4, RUBBER, [0, 0, 0.12]),
    box(4.4, 4.6, 2.4, 9, 16.8, -10, POUCH),
    box(2.4, 0.9, 0.5, 9, 17.2, -11.3, 0xb3281f),
    box(0.9, 2.4, 0.5, 9, 17.2, -11.3, 0xb3281f),
    // Duty belt: buckle, canteen, dump pouch.
    box(25, 3, 15, 0, 1.6, 0, WEB),
    box(5, 3.4, 1, 0, 1.6, -7.9, RUBBER),
    box(5, 7, 4.6, -10.4, 0.4, 8.6, COVER),
    box(6, 6, 3.6, 7.4, 0.6, 8.8, POUCH),
    // Assault pack: main bag, top flap, two pockets, a rolled mat under it.
    box(17.6, 17, 7.6, 0, 14.6, 11.6, COVER),
    box(18.2, 3, 8.4, 0, 22.4, 11.6, COVER_DARK),
    ...sides((s) => [box(1.4, 16, 8, s * 5.6, 14.4, 11.9, WEB)]),
    box(19, 4, 4.4, 0, 4.4, 11.4, SCARF),
  ],
  leg: [
    // Cargo pocket with its flap, knee pad with straps, bloused hem over laced boots.
    box(10.4, 1.4, 11.4, 0, -21.4, 0, WEB),
    box(8.4, 6.4, 2.6, 0, -18, -5.6, STEEL),
    box(6, 4, 1.2, 0, -18, -7.2, RUBBER),
    box(10.4, 1.4, 11.4, 0, -14.8, 0, WEB),
    box(10.8, 2.6, 11.8, 0, -25.6, 0, COVER),
    ...[-26.6, -28].map((y) => box(5.6, 0.6, 0.8, 0, y, -7.9, SCARF)),
    box(10.8, 1.4, 13.8, 0, -31.5, -1.6, RUBBER),
  ],
  rightLeg: [
    // Drop leg holster with the pistol grip out of it.
    box(2.6, 9, 6, 6, -7, 0, RUBBER),
    box(2, 4, 3, 6, -1.6, 1.6, STEEL, [0.3, 0, 0]),
    box(10.2, 1.2, 11, 0, -9.4, 0, WEB),
  ],
  mark: '#8fe000',
  marks: [
    { x: 0, y: 17.6, z: -9.7, size: 5.6, back: false },
    { x: 0, y: 14, z: 16, size: 11, back: true },
  ],
};

/* What is left of an office shirt, a tie and an arm. */
const WOUND = 0x7d1410;
const WOUND_DARK = 0x3d0a08;
const BONE = 0xd8cfae;
const TIE = 0x20304a;
const HAIR = 0x1d1a16;
const FLESH = 0x74934f;

const ZOMBIE: Uniform = {
  cloth: 'rags',
  trousers: 'rags',
  skin: '#7a9a55',
  trim: '#2b2622',
  boots: '#1f1915',
  gloves: '#6f8f4c',
  lens: '#2a0806',
  glow: '#ff1c0a',
  head: [
    // Matted hair in clumps, a torn cheek, an open jaw with teeth.
    box(14.8, 2.4, 14.8, 0, 14.8, 0.6, HAIR),
    box(14.8, 7, 3, 0, 11, 6.6, HAIR),
    box(5, 3, 2.4, -4.4, 13.2, -7, HAIR, [0, 0, 0.3]),
    box(3, 4, 0.8, 5.2, 3.6, -7.2, WOUND),
    box(7.6, 2.6, 0.8, -0.6, 3.6, -7.2, WOUND_DARK),
    ...[-3, -1, 1, 2.6].map((x) => box(1, 1, 0.6, x, 4.4, -7.6, BONE)),
    box(2.4, 5, 5, 7.2, 9.6, 1.4, WOUND_DARK),
  ],
  torso: [
    // A badge, a loose tie, ribs under a tear and stains down the front.
    box(3.2, 15, 0.8, 0.8, 14.4, -7.4, TIE, [0, 0, 0.09]),
    box(9, 8, 0.8, -6.4, 10.4, -7.2, WOUND_DARK),
    ...[8, 10.6, 13].map((y) => box(7.4, 1, 0.8, -6.2, y, -7.7, BONE, [0, 0, 0.08])),
    box(7, 4, 0.7, 7.4, 6, -7.2, WOUND),
    box(5, 7, 0.7, 6.8, 20, 7.2, WOUND),
    box(7.4, 3, 8.4, 14, 19.4, 0, FLESH),
  ],
  leg: [box(9.6, 6, 10.6, 0, -23, 0, FLESH), box(5, 3.4, 0.7, 1.4, -18, -5.3, WOUND)],
  rightLeg: [],
  mark: '#ff2a1c',
  marks: [
    { x: 4.8, y: 16.6, z: -7.6, size: 7, back: false },
    { x: 0, y: 13, z: 7.6, size: 13, back: true },
  ],
};

const COAT = 0xe6e8e3;
const COAT_SHADE = 0xc4cac6;
const TEAL = 0x0f3b46;

const SCIENTIST: Uniform = {
  cloth: 'lab',
  trousers: 'lab',
  skin: '#c08a64',
  trim: '#2f5a63',
  boots: '#22262a',
  gloves: '#5fa7b5',
  lens: '#9fd4e2',
  glow: '#0a2a33',
  head: [
    box(14.6, 3, 14.6, 0, 14.6, 0.4, 0x3a2a1d),
    box(14.6, 6, 4, 0, 11, 5.6, 0x3a2a1d),
    // Safety goggles and a paper mask.
    box(13.4, 0.9, 2, 0, 10.8, -7.4, 0x20262a),
    box(13.4, 0.9, 2, 0, 5.2, -7.4, 0x20262a),
    box(9, 4, 2, 0, 2.8, -7.2, 0x8fc3cf),
  ],
  torso: [
    // An open coat: lapels, buttons, pockets with pens, a badge, and tails to the knee.
    ...sides((s) => [
      box(9.4, 21.4, 1.2, s * 7.6, 13.8, -7.4, COAT),
      box(2.6, 9, 0.8, s * 3.6, 19, -8.1, COAT_SHADE, [0, 0, s * 0.22]),
      box(6.4, 5, 0.8, s * 7.6, 6.6, -8.2, COAT_SHADE),
      box(9.6, 14, 1.2, s * 7.4, -4, -7.6, COAT),
      box(1.2, 14, 14.6, s * 12.4, -4, 0, COAT),
    ]),
    box(25, 14, 1.2, 0, -4, 7.6, COAT),
    box(5, 21, 0.6, 0, 13.6, -7.2, TEAL),
    ...[0x2f6fd0, 0xc3221a].map((c, i) => box(0.7, 3, 0.7, 6 + i * 1.4, 17.4, -8.4, c)),
    box(12.6, 12.6, 0.8, 0, 14, 7.4, TEAL),
    box(6.4, 6.4, 0.6, -7.6, 16.4, -8.2, TEAL),
  ],
  leg: [],
  rightLeg: [],
  mark: '#ffffff',
  marks: [
    { x: -7.6, y: 16.4, z: -8.6, size: 5.2, back: false },
    { x: 0, y: 14, z: 7.9, size: 10, back: true },
  ],
};

export const UNIFORMS: Readonly<Record<UniformId, Uniform>> = { 'task-force': TASK_FORCE, zombie: ZOMBIE, scientist: SCIENTIST };

/** World units one repeat of the cloth covers, so the pattern has the same size on an arm and on the chest. */
const CLOTH_TILE_UNITS = 40;
const CLOTH_PIXELS = 256;

interface ClothSpec {
  readonly ground: string;
  readonly blots: readonly (readonly [string, number, number])[];
  readonly weave: number;
}

/** The woodland's patches from the largest to the smallest: how many, and the radius in units of each size. */
const WOODLAND_PATCHES: readonly (readonly [number, number])[] = [[13, 6.4], [11, 5], [9, 3.4], [9, 2.4]];

/** A repaint of the woodland: the same patches and the same pattern, in new colours, one per woodland patch. */
const repaint = (ground: string, patches: readonly string[]): ClothSpec => ({
  ground,
  blots: WOODLAND_PATCHES.map(([count, units], i) => [patches[i], count, units] as const),
  weave: 0.1,
});

/** The cloth's ground colour, then its patches from the largest to the smallest: colour, how many, radius in units. */
const CLOTH: Readonly<Record<ClothId, ClothSpec>> = {
  woodland: { ground: '#6d7349', blots: [['#3f4d2c', 13, 6.4], ['#5b4a30', 11, 5], ['#23271c', 9, 3.4], ['#8c8a5e', 9, 2.4]], weave: 0.1 },
  forest: repaint('#424d39', ['#2c3426', '#333b2f', '#1f221b', '#4c5842']),
  desert: repaint('#c8a878', ['#a27c4e', '#86663f', '#57422c', '#dcc79c']),
  white: repaint('#dfe5e8', ['#aab5ba', '#c4ccd0', '#566066', '#f4f7f8']),
  blue: repaint('#5f7f9e', ['#33516f', '#22374f', '#111c2b', '#8fabc4']),
  rags: { ground: '#7d8584', blots: [['#5f6664', 9, 6], ['#4a3a30', 8, 4.6], ['#6d1712', 7, 3.6], ['#2c2624', 8, 2.4]], weave: 0.16 },
  lab: { ground: '#e2e5e0', blots: [['#d2d7d3', 8, 6]], weave: 0.05 },
};

/** A repeatable sequence in 0..1, so every client and every reload draws the same cloth. */
function sequence(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** Draws one blot as a ring of overlapping discs. It is repeated past each edge, so the tile has no seam. */
function blot(g: CanvasRenderingContext2D, random: () => number, radius: number): void {
  const x = random() * CLOTH_PIXELS;
  const y = random() * CLOTH_PIXELS;
  const lobes = Array.from({ length: 6 }, (_, i) => {
    const angle = (i / 6) * Math.PI * 2 + random();
    const reach = radius * (0.5 + random() * 0.9);
    return { dx: Math.cos(angle) * reach * 1.5, dy: Math.sin(angle) * reach * 0.8, r: radius * (0.45 + random() * 0.45) };
  });
  for (const ox of [-CLOTH_PIXELS, 0, CLOTH_PIXELS]) {
    for (const oy of [-CLOTH_PIXELS, 0, CLOTH_PIXELS]) {
      for (const { dx, dy, r } of [{ dx: 0, dy: 0, r: radius }, ...lobes]) {
        g.beginPath();
        g.arc(x + ox + dx, y + oy + dy, r, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}

const clothTextures = new Map<ClothId, THREE.CanvasTexture>();

/** One texture per cloth for the whole match, drawn the first time somebody wears it. */
function clothTexture(id: ClothId): THREE.CanvasTexture {
  const cached = clothTextures.get(id);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CLOTH_PIXELS;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const { ground, blots, weave } = CLOTH[id];
  g.fillStyle = ground;
  g.fillRect(0, 0, CLOTH_PIXELS, CLOTH_PIXELS);
  const random = sequence(7919);
  for (const [color, count, units] of blots) {
    g.fillStyle = color;
    for (let i = 0; i < count; i++) blot(g, random, (units / CLOTH_TILE_UNITS) * CLOTH_PIXELS * (0.7 + random() * 0.6));
  }
  // Ripstop: a fine grid of darker threads.
  g.fillStyle = `rgba(10,12,8,${weave})`;
  for (let i = 0; i < CLOTH_PIXELS; i += 8) {
    g.fillRect(i, 0, 1, CLOTH_PIXELS);
    g.fillRect(0, i, CLOTH_PIXELS, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  clothTextures.set(id, texture);
  return texture;
}

export function clothMaterialParams(id: ClothId): THREE.MeshStandardMaterialParameters {
  return { map: clothTexture(id), roughness: 0.92 };
}

const clothBoxes = new Map<string, THREE.BoxGeometry>();

/** A box whose texture coordinates follow its size in units, so the cloth is not stretched over a long or a flat part. */
export function clothBox(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `${w},${h},${d}`;
  const cached = clothBoxes.get(key);
  if (cached) return cached;
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.getAttribute('uv');
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]] as const;
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4);
    const [across, up] = faces[face];
    // Each face starts elsewhere on the cloth, so two sides of a sleeve differ.
    uv.setXY(i, (uv.getX(i) * across) / CLOTH_TILE_UNITS + face * 0.37 + w * 0.13, (uv.getY(i) * up) / CLOTH_TILE_UNITS + face * 0.21 + h * 0.07);
  }
  clothBoxes.set(key, geometry);
  return geometry;
}

export interface UniformGear {
  readonly head: THREE.BufferGeometry;
  readonly torso: THREE.BufferGeometry;
  readonly leftLeg: THREE.BufferGeometry | null;
  readonly rightLeg: THREE.BufferGeometry | null;
}

/** The soldier's camouflage, from the player's id: the same for every client, and spread over the five patterns. */
export function camoFor(id: number): CamoId {
  let h = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return CAMOS[(h >>> 0) % CAMOS.length];
}

/** The olive and tan of the gear, in the colours of one camouflage, so a helmet and a vest match the cloth they sit on. */
interface GearTints {
  readonly cover: number;
  readonly coverDark: number;
  readonly web: number;
  readonly pouch: number;
}

const shade = (hex: string, factor: number): number => {
  const [r, g, b] = [1, 3, 5].map((at) => Math.min(255, Math.round(parseInt(hex.slice(at, at + 2), 16) * factor)));
  return (r << 16) | (g << 8) | b;
};
const gearOn = (ground: string): GearTints => ({
  cover: shade(ground, 1), coverDark: shade(ground, 0.65), web: shade(ground, 1.15), pouch: shade(ground, 0.7),
});
const GEAR_TINTS: Readonly<Record<CamoId, GearTints>> = {
  woodland: { cover: COVER, coverDark: COVER_DARK, web: WEB, pouch: POUCH },
  forest: gearOn(CLOTH.forest.ground),
  desert: gearOn(CLOTH.desert.ground),
  white: gearOn(CLOTH.white.ground),
  blue: gearOn(CLOTH.blue.ground),
};

const retint = (color: number, tints: GearTints): number => {
  if (color === COVER) return tints.cover;
  if (color === COVER_DARK) return tints.coverDark;
  if (color === WEB) return tints.web;
  return color === POUCH ? tints.pouch : color;
};

const wearing = new Map<string, Uniform>();

/** A uniform in one camouflage: the task force's cloth and gear repainted. The woodland is the uniform's own, and so is any other uniform. */
export function uniformFor(id: UniformId, camo?: CamoId): Uniform {
  const base = UNIFORMS[id];
  if (!camo || id !== 'task-force' || camo === 'woodland') return base;
  const key = `${id}:${camo}`;
  const cached = wearing.get(key);
  if (cached) return cached;
  const tints = GEAR_TINTS[camo];
  const recolor = (boxes: readonly KitBox[]): KitBox[] => boxes.map((b) => ({ ...b, color: retint(b.color, tints) }));
  const made: Uniform = {
    ...base, cloth: camo, trousers: camo, head: recolor(base.head), torso: recolor(base.torso), leg: recolor(base.leg), rightLeg: recolor(base.rightLeg),
  };
  wearing.set(key, made);
  return made;
}

const gear = new Map<string, UniformGear>();

/** The gear of a uniform in one camouflage, one merged geometry per joint, shared by everyone who wears it. */
export function uniformGear(id: UniformId, camo?: CamoId): UniformGear {
  const u = uniformFor(id, camo);
  const key = `${id}:${u.cloth}`;
  const cached = gear.get(key);
  if (cached) return cached;
  const right = [...u.leg, ...u.rightLeg];
  const made: UniformGear = {
    head: mergeKit(`${key} head`, u.head),
    torso: mergeKit(`${key} torso`, u.torso),
    leftLeg: u.leg.length > 0 ? mergeKit(`${key} left leg`, u.leg) : null,
    rightLeg: right.length > 0 ? mergeKit(`${key} right leg`, right) : null,
  };
  gear.set(key, made);
  return made;
}

let mark: THREE.Texture | null = null;

/** The Eitri mark in white on transparent, so the material's colour paints it. Empty when the brand image did not load. */
export function markTexture(): THREE.Texture {
  if (mark) return mark;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const image = brandImage('eitri');
  if (image) {
    const g = canvas.getContext('2d') as CanvasRenderingContext2D;
    g.drawImage(image, 0, 0, canvas.width, canvas.height);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  mark = new THREE.CanvasTexture(canvas);
  return mark;
}
