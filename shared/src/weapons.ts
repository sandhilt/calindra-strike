import { CARRAPETA_AIRDROP_RESERVE, ECONOMY_MGL_PRICE, GOLD_DAMAGE_MULT } from './constants.ts';
import { DEG, clamp } from './math.ts';

export const WEAPON = {
  HAMMER: 0,
  PISTOL: 1,
  RIFLE: 2,
  SMG: 3,
  SHOTGUN: 4,
  SNIPER: 5,
  LMG: 6,
  MGL: 7,
  SKULD: 8,
  SINDRI: 9,
  GUNGNIR: 10,
  HUGINN: 11,
  CORVOS: 12,
  TEMPESTADE: 13,
  LOKI: 14,
  HEL: 15,
  VALQUIRIA: 16,
  SKADI: 17,
  BERSERKER: 18,
  HEIMDALL: 19,
  TYR: 20,
  FREYR: 21,
  VIDAR: 22,
  ODIN: 23,
  ULLR: 24,
  FENRIR: 25,
  SURTR: 26,
  SHIELD: 27,
  DRAUPNIR: 28,
  SLEIPNIR: 29,
} as const;
export type WeaponId = (typeof WEAPON)[keyof typeof WEAPON];

export interface SpreadDef {
  base: number; // radians, standing still
  move: number; // added at full run speed
  air: number; // added while airborne
  duckMult: number;
  perShot: number; // added per consecutive shot (spray inaccuracy)
  perShotMax: number;
  scoped?: number; // replaces base while zoomed
}

export interface RecoilDef {
  climb: number; // degrees per shot at the start of a spray
  maxPitch: number; // degrees, asymptotic climb
  sway: number; // degrees of horizontal wander once the climb settles
  swayPeriod: number; // shots per full horizontal cycle
  swayStart: number; // shot index where the wander begins
  recovery: number; // recoil index recovered per second when not firing
}

/** What the player looks through while aiming: iron sights, a reflex optic or the shield window. */
export type AdsKind = 'sights' | 'dot';

export interface AdsDef {
  kind: AdsKind;
  fov: number; // horizontal degrees at 4:3 while aiming (the default view is 90)
  speed: number; // units/s on the ground while aiming, replaces the weapon speed
  spreadMult: number; // multiplies the weapon's spread while aiming
}

/**
 * The tactical shield, carried in the primary slot. While it is held the holder takes no damage from a bullet that
 * comes through the front arc (shield.ts), moves slower and fights with the pistol. Tuning values.
 */
export interface ShieldDef {
  arcHalfRad: number; // radians either side of the facing that the shield covers
  speedMult: number; // multiplies the holder's move speed
  blocksLegs: boolean; // whether a shot to the legs is stopped too
  raisedArcHalfRad: number; // radians either side of facing with the shield raised
  raisedSpeedMult: number; // multiplies move speed with the shield raised
  raisedBlocksLegs: boolean; // whether the raised shield stops leg shots
}

export type WeaponCategory = 'melee' | 'pistol' | 'shotgun' | 'smg' | 'rifle' | 'sniper' | 'lmg' | 'special';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  tag: string; // short HUD label
  key: string;
  category: WeaponCategory;
  price: number | null; // ZPC, null if unavailable for purchase
  killReward: number; // ZPC
  /** Weight in the regular airdrop pool, set only on the legendaries (the HUD marks them LENDÁRIA). Any other gun with a price falls in the extra airdrops (`pickExtraWeapon`). */
  airdrop?: number;
  /** Selectable in the loadout menu. Only the three original primaries are; every other gun comes from the ZPC buy menu (price), or an airdrop. */
  loadout: boolean;
  special?: true;
  /** The Carrapeta holder's gun (the Azeitadora): sold in the ZPC buy menu, but never in the extra airdrops (its regular airdrop has its own roll) and never golden. */
  holderGun?: true;
  damage: number;
  pellets: number;
  headMult: number;
  rangeMod: number; // damage *= rangeMod ^ (distance / 500)
  range: number;
  armorPen: number; // CS "armor ratio": share of damage that goes through armor
  fireTicks: number;
  auto: boolean;
  burst?: number; // rounds resolved per trigger pull
  suppressed?: true;
  mag: number;
  reserve: number;
  /** Ticks to reload from an empty magazine. Derived from `reloadTiming`, never set by hand. */
  reloadTicks: number;
  /** Null when the weapon cannot reload. */
  reloadTiming: ReloadTiming | null;
  deployTicks: number;
  speed: number;
  scopedSpeed: number;
  zoomFov: number[]; // CS-style FOV per zoom level: horizontal degrees at 4:3 (default view is 90)
  /** Aim down sights, held with the right button. Weapons that have `zoomFov` keep their CS scope and have no `ads`. All values are tuning. */
  ads?: AdsDef;
  /** CS 1.6 AWP behaviour: discrete accuracy table and automatic re-scope after each bolt cycle. */
  csSniper?: boolean;
  spread: SpreadDef;
  recoil: RecoilDef;
  heavy?: { damage: number; ticks: number }; // melee alt attack
  /** Only the shield sets this. It never fires or reloads. */
  shield?: ShieldDef;
}

/**
 * Reload phases in ticks (60 per second), one row per weapon. Magazine weapons
 * swap the magazine out, push the fresh one in, then rack the slide or bolt.
 * The shotgun loads one shell per step like the CS 1.6 M3: a short start, one
 * shell step per round and a pump after the last one.
 */
export type ReloadTiming =
  | { kind: 'magazine'; outTicks: number; inTicks: number; boltTicks: number }
  | { kind: 'shells'; startTicks: number; shellTicks: number; pumpTicks: number };

export type ShellReloadTiming = Extract<ReloadTiming, { kind: 'shells' }>;

/** Total ticks of a reload that loads `shells` rounds (ignored by magazine weapons). */
export function reloadTotalTicks(t: ReloadTiming, shells: number): number {
  return t.kind === 'magazine' ? t.outTicks + t.inTicks + t.boltTicks : t.startTicks + shells * t.shellTicks + t.pumpTicks;
}

/** Ticks of one shell step. The step that loads the last round also includes the pump. */
export function shellStepTicks(t: ShellReloadTiming, shellsLeft: number): number {
  return t.shellTicks + (shellsLeft === 1 ? t.pumpTicks : 0);
}

export type ReloadPhase = 'out' | 'in' | 'bolt' | 'start' | 'shell' | 'pump';

export interface ReloadCursor {
  phase: ReloadPhase;
  /** 0..1 inside the phase. */
  t: number;
  /** Shell step index while phase is 'shell', 0 otherwise. */
  shell: number;
}

/** Where a reload that began `elapsedTicks` ago is, or null before it starts and after it ends. */
export function reloadCursor(timing: ReloadTiming, elapsedTicks: number, shells: number): ReloadCursor | null {
  if (elapsedTicks < 0 || elapsedTicks >= reloadTotalTicks(timing, shells)) return null;
  const at = (phase: ReloadPhase, from: number, len: number, shell = 0): ReloadCursor => ({ phase, t: (elapsedTicks - from) / len, shell });
  if (timing.kind === 'magazine') {
    const { outTicks, inTicks, boltTicks } = timing;
    if (elapsedTicks < outTicks) return at('out', 0, outTicks);
    if (elapsedTicks < outTicks + inTicks) return at('in', outTicks, inTicks);
    return at('bolt', outTicks + inTicks, boltTicks);
  }
  const { startTicks, shellTicks, pumpTicks } = timing;
  if (elapsedTicks < startTicks) return at('start', 0, startTicks);
  const loadEnd = startTicks + shells * shellTicks;
  if (elapsedTicks >= loadEnd) return at('pump', loadEnd, pumpTicks);
  const shell = Math.floor((elapsedTicks - startTicks) / shellTicks);
  return at('shell', startTicks + shell * shellTicks, shellTicks, shell);
}

/** Moments of a reload that make a sound, as a fraction of the phase they belong to. */
export const RELOAD_CUE_AT = { out: 0.35, in: 0.75, bolt: 0.08, shell: 0.85, pump: 0.05 } as const;
export type ReloadCue = keyof typeof RELOAD_CUE_AT;
export interface ReloadCueAt {
  tick: number;
  cue: ReloadCue;
}

/** Every sound of a reload that loads `shells` rounds, in order, as ticks since the reload began. */
export function reloadCues(timing: ReloadTiming, shells: number): ReloadCueAt[] {
  if (timing.kind === 'magazine') {
    const { outTicks, inTicks, boltTicks } = timing;
    return [
      { tick: outTicks * RELOAD_CUE_AT.out, cue: 'out' },
      { tick: outTicks + inTicks * RELOAD_CUE_AT.in, cue: 'in' },
      { tick: outTicks + inTicks + boltTicks * RELOAD_CUE_AT.bolt, cue: 'bolt' },
    ];
  }
  const { startTicks, shellTicks, pumpTicks } = timing;
  const cues: ReloadCueAt[] = [];
  for (let i = 0; i < shells; i++) cues.push({ tick: startTicks + (i + RELOAD_CUE_AT.shell) * shellTicks, cue: 'shell' });
  cues.push({ tick: startTicks + shells * shellTicks + pumpTicks * RELOAD_CUE_AT.pump, cue: 'pump' });
  return cues;
}

type WeaponSpec = Omit<WeaponDef, 'reloadTicks'>;

const W = (d: WeaponSpec): WeaponDef => {
  const { reloadTiming } = d;
  return { ...d, reloadTicks: reloadTiming ? reloadTotalTicks(reloadTiming, d.mag) : 0 };
};

export const WEAPONS: readonly WeaponDef[] = [
  W({
    id: WEAPON.HAMMER,
    reloadTiming: null,
    name: 'Martelo do Eitri',
    tag: 'MARTELO',
    key: 'hammer',
    category: 'melee',
    price: null,
    killReward: 1500,
    loadout: false,
    damage: 55,
    pellets: 1,
    headMult: 1.4,
    rangeMod: 1,
    range: 72,
    armorPen: 0.85,
    fireTicks: 27,
    auto: true,
    mag: 0,
    reserve: 0,
    deployTicks: 30,
    speed: 280,
    scopedSpeed: 280,
    zoomFov: [],
    spread: { base: 0, move: 0, air: 0, duckMult: 1, perShot: 0, perShotMax: 0 },
    recoil: { climb: 0, maxPitch: 0, sway: 0, swayPeriod: 1, swayStart: 99, recovery: 10 },
    heavy: { damage: 95, ticks: 60 },
  }),
  W({
    id: WEAPON.PISTOL,
    reloadTiming: { kind: 'magazine', outTicks: 42, inTicks: 52, boltTicks: 36 },
    name: 'Faísca P9',
    tag: 'FAÍSCA',
    key: 'pistol',
    category: 'pistol',
    price: null,
    killReward: 300,
    loadout: false,
    damage: 34,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.79,
    range: 4096,
    armorPen: 0.5,
    fireTicks: 9,
    auto: false,
    mag: 12,
    reserve: 48,
    deployTicks: 40,
    speed: 250,
    scopedSpeed: 250,
    zoomFov: [],
    ads: { kind: 'sights', fov: 78, speed: 200, spreadMult: 0.8 },
    spread: { base: 0.006, move: 0.05, air: 0.18, duckMult: 0.8, perShot: 0.018, perShotMax: 0.06 },
    recoil: { climb: 1.4, maxPitch: 6, sway: 0.6, swayPeriod: 6, swayStart: 2, recovery: 7 },
  }),
  W({
    id: WEAPON.RIFLE,
    reloadTiming: { kind: 'magazine', outTicks: 55, inTicks: 55, boltTicks: 40 },
    name: 'Forja R7',
    tag: 'R7',
    key: 'rifle',
    category: 'rifle',
    price: 2700,
    killReward: 300,
    loadout: true,
    damage: 36,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.98,
    range: 8192,
    armorPen: 0.775,
    fireTicks: 6,
    auto: true,
    mag: 30,
    reserve: 90,
    deployTicks: 60,
    speed: 221,
    scopedSpeed: 221,
    zoomFov: [],
    ads: { kind: 'dot', fov: 66, speed: 175, spreadMult: 0.65 },
    spread: { base: 0.0035, move: 0.11, air: 0.25, duckMult: 0.75, perShot: 0.004, perShotMax: 0.035 },
    recoil: { climb: 0.75, maxPitch: 7, sway: 1.6, swayPeriod: 14, swayStart: 7, recovery: 8 },
  }),
  W({
    id: WEAPON.SMG,
    reloadTiming: { kind: 'magazine', outTicks: 45, inTicks: 45, boltTicks: 35 },
    name: 'Brokkr SMG',
    tag: 'BROKKR',
    key: 'smg',
    category: 'smg',
    price: 1500,
    killReward: 600,
    loadout: true,
    damage: 26,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.84,
    range: 4096,
    armorPen: 0.6,
    fireTicks: 5,
    auto: true,
    mag: 30,
    reserve: 120,
    deployTicks: 45,
    speed: 240,
    scopedSpeed: 240,
    zoomFov: [],
    ads: { kind: 'sights', fov: 68, speed: 170, spreadMult: 0.7 },
    spread: { base: 0.009, move: 0.04, air: 0.15, duckMult: 0.8, perShot: 0.002, perShotMax: 0.02 },
    recoil: { climb: 0.45, maxPitch: 4, sway: 1, swayPeriod: 10, swayStart: 5, recovery: 9 },
  }),
  W({
    id: WEAPON.SHOTGUN,
    reloadTiming: { kind: 'shells', startTicks: 20, shellTicks: 20, pumpTicks: 20 },
    name: 'Trovão 12',
    tag: 'TROVÃO',
    key: 'shotgun',
    category: 'shotgun',
    price: 1700,
    killReward: 900,
    loadout: true,
    damage: 22,
    pellets: 9,
    headMult: 2,
    rangeMod: 0.6,
    range: 3000,
    armorPen: 0.5,
    fireTicks: 50,
    auto: false,
    mag: 7,
    reserve: 28,
    deployTicks: 50,
    speed: 230,
    scopedSpeed: 230,
    zoomFov: [],
    ads: { kind: 'sights', fov: 78, speed: 170, spreadMult: 0.85 },
    spread: { base: 0.065, move: 0.02, air: 0.06, duckMult: 0.9, perShot: 0, perShotMax: 0 },
    recoil: { climb: 3, maxPitch: 6, sway: 0, swayPeriod: 1, swayStart: 99, recovery: 3 },
  }),
  W({
    id: WEAPON.SNIPER,
    reloadTiming: { kind: 'magazine', outTicks: 50, inTicks: 55, boltTicks: 45 },
    name: 'Mjölnir',
    tag: 'AWP',
    key: 'sniper',
    category: 'sniper',
    price: 4750,
    killReward: 100,
    airdrop: 0.65,
    loadout: false,
    damage: 115,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.99,
    range: 8192,
    armorPen: 0.97,
    fireTicks: 87,
    auto: false,
    mag: 10,
    reserve: 20,
    deployTicks: 70,
    speed: 210,
    scopedSpeed: 150,
    zoomFov: [40, 10],
    csSniper: true,
    spread: { base: 0.001, move: 0, air: 0, duckMult: 1, perShot: 0, perShotMax: 0 },
    recoil: { climb: 2, maxPitch: 2, sway: 0, swayPeriod: 1, swayStart: 99, recovery: 2 },
  }),
  W({
    id: WEAPON.LMG,
    reloadTiming: { kind: 'magazine', outTicks: 100, inTicks: 110, boltTicks: 70 },
    name: 'Ragnarök',
    tag: 'RAGNARÖK',
    key: 'lmg',
    category: 'lmg',
    price: 5750,
    killReward: 300,
    airdrop: 0.35,
    loadout: false,
    damage: 33,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.97,
    range: 8192,
    armorPen: 0.8,
    fireTicks: 5,
    auto: true,
    mag: 100,
    reserve: 100,
    deployTicks: 75,
    speed: 215,
    scopedSpeed: 215,
    zoomFov: [],
    ads: { kind: 'sights', fov: 70, speed: 120, spreadMult: 0.6 },
    spread: { base: 0.012, move: 0.08, air: 0.25, duckMult: 0.7, perShot: 0.001, perShotMax: 0.02 },
    recoil: { climb: 0.5, maxPitch: 5, sway: 2.2, swayPeriod: 18, swayStart: 8, recovery: 7 },
  }),
  W({
    id: WEAPON.MGL,
    reloadTiming: { kind: 'magazine', outTicks: 40, inTicks: 80, boltTicks: 35 },
    name: 'Azeitadora Fafnir MGL',
    tag: 'AZT',
    key: 'mgl',
    category: 'special',
    price: ECONOMY_MGL_PRICE,
    killReward: 300,
    loadout: false,
    special: true,
    holderGun: true,
    damage: 125,
    pellets: 1,
    headMult: 1,
    rangeMod: 1,
    range: 3000,
    armorPen: 0.85,
    fireTicks: 42,
    auto: false,
    mag: 6,
    reserve: CARRAPETA_AIRDROP_RESERVE,
    deployTicks: 32,
    speed: 220,
    scopedSpeed: 220,
    zoomFov: [],
    ads: { kind: 'sights', fov: 72, speed: 150, spreadMult: 0.6 },
    spread: { base: 0.003, move: 0.01, air: 0.04, duckMult: 0.75, perShot: 0, perShotMax: 0 },
    recoil: { climb: 2, maxPitch: 4, sway: 0, swayPeriod: 1, swayStart: 0, recovery: 5 },
  }),
  W({
    id: WEAPON.SKULD,
    reloadTiming: { kind: 'magazine', outTicks: 38, inTicks: 52, boltTicks: 40 },
    name: 'Skuld G18',
    key: 'skuld',
    tag: 'SKULD',
    category: 'pistol',
    price: 400,
    killReward: 300,
    loadout: false,
    damage: 25,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.75,
    range: 4096,
    armorPen: 0.475,
    fireTicks: 21,
    auto: false,
    burst: 3,
    mag: 20,
    reserve: 120,
    deployTicks: 40,
    speed: 250,
    scopedSpeed: 250,
    zoomFov: [],
    ads: { kind: 'sights', fov: 78, speed: 200, spreadMult: 0.8 },
    spread: { base: 0.009, move: 0.045, air: 0.15, duckMult: 0.8, perShot: 0.016, perShotMax: 0.055 },
    recoil: { climb: 1.05, maxPitch: 5, sway: 0.45, swayPeriod: 6, swayStart: 2, recovery: 8 },
  }),
  W({
    id: WEAPON.SINDRI,
    reloadTiming: { kind: 'magazine', outTicks: 46, inTicks: 57, boltTicks: 40 },
    name: 'Sindri P2',
    key: 'sindri',
    tag: 'SINDRI',
    category: 'pistol',
    price: 600,
    killReward: 300,
    loadout: false,
    damage: 40,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.8,
    range: 4096,
    armorPen: 0.625,
    fireTicks: 10,
    auto: false,
    mag: 13,
    reserve: 52,
    deployTicks: 40,
    speed: 250,
    scopedSpeed: 250,
    zoomFov: [],
    ads: { kind: 'sights', fov: 78, speed: 200, spreadMult: 0.8 },
    spread: { base: 0.007, move: 0.055, air: 0.19, duckMult: 0.8, perShot: 0.02, perShotMax: 0.065 },
    recoil: { climb: 1.65, maxPitch: 7, sway: 0.7, swayPeriod: 6, swayStart: 2, recovery: 7 },
  }),
  W({
    id: WEAPON.GUNGNIR,
    reloadTiming: { kind: 'magazine', outTicks: 46, inTicks: 54, boltTicks: 38 },
    name: 'Gungnir .50',
    key: 'gungnir',
    tag: 'GUNGNIR',
    category: 'pistol',
    price: 650,
    killReward: 300,
    loadout: false,
    damage: 54,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.81,
    range: 4096,
    armorPen: 0.75,
    fireTicks: 14,
    auto: false,
    mag: 7,
    reserve: 35,
    deployTicks: 40,
    speed: 250,
    scopedSpeed: 250,
    zoomFov: [],
    ads: { kind: 'sights', fov: 78, speed: 200, spreadMult: 0.8 },
    spread: { base: 0.005, move: 0.065, air: 0.22, duckMult: 0.8, perShot: 0.027, perShotMax: 0.08 },
    recoil: { climb: 2.6, maxPitch: 9, sway: 0.95, swayPeriod: 6, swayStart: 2, recovery: 6 },
  }),
  W({
    id: WEAPON.HUGINN,
    reloadTiming: { kind: 'magazine', outTicks: 44, inTicks: 56, boltTicks: 42 },
    name: 'Huginn 5-7',
    key: 'huginn',
    tag: 'HUGINN',
    category: 'pistol',
    price: 750,
    killReward: 300,
    loadout: false,
    damage: 24,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.885,
    range: 4096,
    armorPen: 0.775,
    fireTicks: 9,
    auto: false,
    mag: 20,
    reserve: 100,
    deployTicks: 40,
    speed: 250,
    scopedSpeed: 250,
    zoomFov: [],
    ads: { kind: 'sights', fov: 78, speed: 200, spreadMult: 0.8 },
    spread: { base: 0.0045, move: 0.04, air: 0.16, duckMult: 0.8, perShot: 0.012, perShotMax: 0.05 },
    recoil: { climb: 1.1, maxPitch: 5, sway: 0.4, swayPeriod: 6, swayStart: 2, recovery: 8 },
  }),
  W({
    id: WEAPON.CORVOS,
    reloadTiming: { kind: 'magazine', outTicks: 72, inTicks: 120, boltTicks: 70 },
    name: 'Corvos',
    key: 'corvos',
    tag: 'CORVOS',
    category: 'pistol',
    price: 800,
    killReward: 300,
    loadout: false,
    damage: 36,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.75,
    range: 4096,
    armorPen: 0.525,
    fireTicks: 8,
    auto: false,
    mag: 30,
    reserve: 120,
    deployTicks: 40,
    speed: 250,
    scopedSpeed: 250,
    zoomFov: [],
    ads: { kind: 'sights', fov: 78, speed: 200, spreadMult: 0.8 },
    spread: { base: 0.011, move: 0.065, air: 0.22, duckMult: 0.8, perShot: 0.022, perShotMax: 0.09 },
    recoil: { climb: 1.55, maxPitch: 7, sway: 0.85, swayPeriod: 6, swayStart: 2, recovery: 7 },
  }),
  W({
    id: WEAPON.TEMPESTADE,
    reloadTiming: { kind: 'shells', startTicks: 20, shellTicks: 18, pumpTicks: 12 },
    name: 'Tempestade X14',
    key: 'tempestade',
    tag: 'TEMPEST',
    category: 'shotgun',
    price: 3000,
    killReward: 900,
    loadout: false,
    damage: 20,
    pellets: 6,
    headMult: 2,
    rangeMod: 0.7,
    range: 3000,
    armorPen: 0.5,
    fireTicks: 15,
    auto: true,
    mag: 7,
    reserve: 32,
    deployTicks: 46,
    speed: 240,
    scopedSpeed: 240,
    zoomFov: [],
    ads: { kind: 'sights', fov: 78, speed: 175, spreadMult: 0.85 },
    spread: { base: 0.076, move: 0.025, air: 0.07, duckMult: 0.9, perShot: 0.005, perShotMax: 0.025 },
    recoil: { climb: 2.4, maxPitch: 8, sway: 0.8, swayPeriod: 8, swayStart: 2, recovery: 5 },
  }),
  W({
    id: WEAPON.LOKI,
    reloadTiming: { kind: 'magazine', outTicks: 42, inTicks: 49, boltTicks: 35 },
    name: 'Loki M10',
    key: 'loki',
    tag: 'LOKI',
    category: 'smg',
    price: 1400,
    killReward: 300,
    loadout: false,
    damage: 29,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.82,
    range: 4096,
    armorPen: 0.57,
    fireTicks: 4,
    auto: true,
    mag: 30,
    reserve: 90,
    deployTicks: 45,
    speed: 250,
    scopedSpeed: 250,
    zoomFov: [],
    ads: { kind: 'sights', fov: 72, speed: 180, spreadMult: 0.75 },
    spread: { base: 0.016, move: 0.058, air: 0.19, duckMult: 0.8, perShot: 0.006, perShotMax: 0.052 },
    recoil: { climb: 0.65, maxPitch: 6, sway: 1.7, swayPeriod: 9, swayStart: 3, recovery: 8 },
  }),
  W({
    id: WEAPON.HEL,
    reloadTiming: { kind: 'magazine', outTicks: 44, inTicks: 53, boltTicks: 36 },
    name: 'Hel TMP',
    key: 'hel',
    tag: 'HEL',
    category: 'smg',
    price: 1250,
    killReward: 300,
    loadout: false,
    suppressed: true,
    damage: 20,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.85,
    range: 4096,
    armorPen: 0.5,
    fireTicks: 4,
    auto: true,
    mag: 30,
    reserve: 120,
    deployTicks: 45,
    speed: 250,
    scopedSpeed: 250,
    zoomFov: [],
    ads: { kind: 'sights', fov: 70, speed: 180, spreadMult: 0.68 },
    spread: { base: 0.006, move: 0.032, air: 0.13, duckMult: 0.8, perShot: 0.002, perShotMax: 0.018 },
    recoil: { climb: 0.35, maxPitch: 3.5, sway: 0.8, swayPeriod: 10, swayStart: 5, recovery: 10 },
  }),
  W({
    id: WEAPON.VALQUIRIA,
    reloadTiming: { kind: 'magazine', outTicks: 64, inTicks: 82, boltTicks: 64 },
    name: 'Valquíria U45',
    key: 'valquiria',
    tag: 'VALQ',
    category: 'smg',
    price: 1700,
    killReward: 600,
    loadout: false,
    damage: 30,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.82,
    range: 4096,
    armorPen: 0.6,
    fireTicks: 6,
    auto: true,
    mag: 25,
    reserve: 90,
    deployTicks: 45,
    speed: 235,
    scopedSpeed: 235,
    zoomFov: [],
    ads: { kind: 'sights', fov: 68, speed: 170, spreadMult: 0.7 },
    spread: { base: 0.008, move: 0.042, air: 0.16, duckMult: 0.8, perShot: 0.003, perShotMax: 0.026 },
    recoil: { climb: 0.72, maxPitch: 5.5, sway: 1.15, swayPeriod: 10, swayStart: 4, recovery: 8 },
  }),
  W({
    id: WEAPON.SKADI,
    reloadTiming: { kind: 'magazine', outTicks: 62, inTicks: 80, boltTicks: 60 },
    name: 'Skadi P90',
    key: 'skadi',
    tag: 'SKADI',
    category: 'smg',
    price: 2350,
    killReward: 300,
    loadout: false,
    damage: 21,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.885,
    range: 4096,
    armorPen: 0.75,
    fireTicks: 5,
    auto: true,
    mag: 50,
    reserve: 100,
    deployTicks: 45,
    speed: 250,
    scopedSpeed: 250,
    zoomFov: [],
    ads: { kind: 'dot', fov: 70, speed: 185, spreadMult: 0.72 },
    spread: { base: 0.008, move: 0.028, air: 0.14, duckMult: 0.8, perShot: 0.003, perShotMax: 0.029 },
    recoil: { climb: 0.4, maxPitch: 4.5, sway: 1.3, swayPeriod: 12, swayStart: 7, recovery: 9 },
  }),
  W({
    id: WEAPON.BERSERKER,
    reloadTiming: { kind: 'magazine', outTicks: 54, inTicks: 55, boltTicks: 39 },
    name: 'Berserker AK',
    key: 'berserker',
    tag: 'BERSERK',
    category: 'rifle',
    price: 2500,
    killReward: 300,
    loadout: false,
    damage: 36,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.98,
    range: 8192,
    armorPen: 0.775,
    fireTicks: 6,
    auto: true,
    mag: 30,
    reserve: 90,
    deployTicks: 45,
    speed: 221,
    scopedSpeed: 221,
    zoomFov: [],
    ads: { kind: 'sights', fov: 72, speed: 157, spreadMult: 0.72 },
    spread: { base: 0.006, move: 0.078, air: 0.21, duckMult: 0.7, perShot: 0.004, perShotMax: 0.046 },
    recoil: { climb: 1.18, maxPitch: 10, sway: 1.7, swayPeriod: 11, swayStart: 5, recovery: 8 },
  }),
  W({
    id: WEAPON.HEIMDALL,
    reloadTiming: { kind: 'magazine', outTicks: 66, inTicks: 66, boltTicks: 56 },
    name: 'Heimdall M4',
    key: 'heimdall',
    tag: 'HEIMDALL',
    category: 'rifle',
    price: 3100,
    killReward: 300,
    loadout: false,
    suppressed: true,
    damage: 32,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.97,
    range: 8192,
    armorPen: 0.7,
    fireTicks: 5,
    auto: true,
    mag: 30,
    reserve: 90,
    deployTicks: 45,
    speed: 230,
    scopedSpeed: 230,
    zoomFov: [],
    ads: { kind: 'dot', fov: 72, speed: 165, spreadMult: 0.68 },
    spread: { base: 0.004, move: 0.06, air: 0.18, duckMult: 0.72, perShot: 0.003, perShotMax: 0.032 },
    recoil: { climb: 0.65, maxPitch: 6.5, sway: 1.45, swayPeriod: 12, swayStart: 6, recovery: 9 },
  }),
  W({
    id: WEAPON.TYR,
    reloadTiming: { kind: 'magazine', outTicks: 54, inTicks: 57, boltTicks: 53 },
    name: 'Tyr Galil',
    key: 'tyr',
    tag: 'TYR',
    category: 'rifle',
    price: 2000,
    killReward: 300,
    loadout: false,
    damage: 30,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.98,
    range: 8192,
    armorPen: 0.775,
    fireTicks: 6,
    auto: true,
    mag: 35,
    reserve: 90,
    deployTicks: 45,
    speed: 240,
    scopedSpeed: 240,
    zoomFov: [],
    ads: { kind: 'dot', fov: 74, speed: 168, spreadMult: 0.74 },
    spread: { base: 0.008, move: 0.082, air: 0.21, duckMult: 0.75, perShot: 0.004, perShotMax: 0.044 },
    recoil: { climb: 0.94, maxPitch: 8.1, sway: 2.1, swayPeriod: 10, swayStart: 4, recovery: 8 },
  }),
  W({
    id: WEAPON.FREYR,
    reloadTiming: { kind: 'magazine', outTicks: 62, inTicks: 70, boltTicks: 66 },
    name: 'Freyr F2',
    key: 'freyr',
    tag: 'FREYR',
    category: 'rifle',
    price: 2250,
    killReward: 300,
    loadout: false,
    damage: 30,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.96,
    range: 8192,
    armorPen: 0.7,
    fireTicks: 24,
    auto: false,
    burst: 3,
    mag: 25,
    reserve: 90,
    deployTicks: 45,
    speed: 240,
    scopedSpeed: 240,
    zoomFov: [],
    ads: { kind: 'sights', fov: 73, speed: 170, spreadMult: 0.72 },
    spread: { base: 0.006, move: 0.072, air: 0.19, duckMult: 0.73, perShot: 0.004, perShotMax: 0.039 },
    recoil: { climb: 0.92, maxPitch: 7.7, sway: 1.8, swayPeriod: 10, swayStart: 5, recovery: 9 },
  }),
  W({
    id: WEAPON.VIDAR,
    reloadTiming: { kind: 'magazine', outTicks: 65, inTicks: 76, boltTicks: 57 },
    name: 'Vidar AUG',
    key: 'vidar',
    tag: 'VIDAR',
    category: 'rifle',
    price: 3500,
    killReward: 300,
    loadout: false,
    damage: 32,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.96,
    range: 8192,
    armorPen: 0.7,
    fireTicks: 5,
    auto: true,
    mag: 30,
    reserve: 90,
    deployTicks: 45,
    speed: 240,
    scopedSpeed: 150,
    zoomFov: [55],
    spread: { base: 0.006, move: 0.067, air: 0.19, duckMult: 0.72, perShot: 0.003, perShotMax: 0.037, scoped: 0.003 },
    recoil: { climb: 0.87, maxPitch: 7.4, sway: 1.55, swayPeriod: 11, swayStart: 5, recovery: 9 },
  }),
  W({
    id: WEAPON.ODIN,
    reloadTiming: { kind: 'magazine', outTicks: 58, inTicks: 70, boltTicks: 52 },
    name: 'Odin SG',
    key: 'odin',
    tag: 'ODIN',
    category: 'rifle',
    price: 3500,
    killReward: 300,
    loadout: false,
    damage: 33,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.955,
    range: 8192,
    armorPen: 0.7,
    fireTicks: 6,
    auto: true,
    mag: 30,
    reserve: 90,
    deployTicks: 45,
    speed: 235,
    scopedSpeed: 150,
    zoomFov: [55],
    spread: { base: 0.007, move: 0.069, air: 0.195, duckMult: 0.72, perShot: 0.0035, perShotMax: 0.041, scoped: 0.0035 },
    recoil: { climb: 0.98, maxPitch: 8, sway: 1.4, swayPeriod: 11, swayStart: 5, recovery: 8 },
  }),
  W({
    id: WEAPON.ULLR,
    reloadTiming: { kind: 'magazine', outTicks: 46, inTicks: 47, boltTicks: 35 },
    name: 'Ullr Scout',
    key: 'ullr',
    tag: 'ULLR',
    category: 'sniper',
    price: 2750,
    killReward: 300,
    loadout: false,
    damage: 75,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.98,
    range: 8192,
    armorPen: 0.85,
    fireTicks: 75,
    auto: false,
    mag: 10,
    reserve: 90,
    deployTicks: 55,
    speed: 260,
    scopedSpeed: 220,
    zoomFov: [40, 15],
    spread: { base: 0.064, move: 0.12, air: 0.27, duckMult: 0.55, perShot: 0, perShotMax: 0, scoped: 0.0015 },
    recoil: { climb: 2.2, maxPitch: 3.8, sway: 0, swayPeriod: 1, swayStart: 99, recovery: 6 },
  }),
  W({
    id: WEAPON.FENRIR,
    reloadTiming: { kind: 'magazine', outTicks: 93, inTicks: 91, boltTicks: 96 },
    name: 'Fenrir G3',
    key: 'fenrir',
    tag: 'FENRIR',
    category: 'sniper',
    price: 5000,
    killReward: 300,
    loadout: false,
    damage: 80,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.98,
    range: 8192,
    armorPen: 0.825,
    fireTicks: 15,
    auto: false,
    mag: 20,
    reserve: 90,
    deployTicks: 65,
    speed: 210,
    scopedSpeed: 150,
    zoomFov: [40, 15],
    spread: { base: 0.052, move: 0.115, air: 0.25, duckMult: 0.68, perShot: 0.008, perShotMax: 0.06, scoped: 0.003 },
    recoil: { climb: 2.2, maxPitch: 8, sway: 1.9, swayPeriod: 7, swayStart: 2, recovery: 5 },
  }),
  W({
    id: WEAPON.SURTR,
    reloadTiming: { kind: 'magazine', outTicks: 105, inTicks: 104, boltTicks: 92 },
    name: 'Surtr 550',
    key: 'surtr',
    tag: 'SURTR',
    category: 'sniper',
    price: 4200,
    killReward: 300,
    loadout: false,
    damage: 70,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.98,
    range: 8192,
    armorPen: 0.725,
    fireTicks: 15,
    auto: false,
    mag: 30,
    reserve: 90,
    deployTicks: 65,
    speed: 210,
    scopedSpeed: 150,
    zoomFov: [40, 15],
    spread: { base: 0.046, move: 0.105, air: 0.23, duckMult: 0.68, perShot: 0.006, perShotMax: 0.05, scoped: 0.003 },
    recoil: { climb: 1.75, maxPitch: 6.8, sway: 1.6, swayPeriod: 8, swayStart: 3, recovery: 6 },
  }),
  W({
    id: WEAPON.SHIELD,
    reloadTiming: null,
    name: 'Svalinn Firewall',
    tag: 'ESCUDO',
    key: 'shield',
    category: 'special',
    price: 1800,
    killReward: 300,
    airdrop: 0.05,
    loadout: false,
    damage: 0,
    pellets: 1,
    headMult: 1,
    rangeMod: 1,
    range: 0,
    armorPen: 1,
    fireTicks: 0,
    auto: false,
    mag: 0,
    reserve: 0,
    deployTicks: 30,
    speed: 240,
    scopedSpeed: 240,
    zoomFov: [],
    spread: { base: 0, move: 0, air: 0, duckMult: 1, perShot: 0, perShotMax: 0 },
    recoil: { climb: 0, maxPitch: 0, sway: 0, swayPeriod: 1, swayStart: 99, recovery: 10 },
    shield: {
      arcHalfRad: 60 * DEG, speedMult: 0.85, blocksLegs: false,
      raisedArcHalfRad: 85 * DEG, raisedSpeedMult: 0.6, raisedBlocksLegs: true,
    },
  }),
  W({
    id: WEAPON.DRAUPNIR,
    name: 'Draupnir .44',
    tag: 'DRAUPNIR',
    key: 'draupnir',
    category: 'pistol',
    price: 700,
    killReward: 300,
    loadout: false,
    damage: 58,
    pellets: 1,
    headMult: 4,
    rangeMod: 0.82,
    range: 4096,
    armorPen: 0.8,
    fireTicks: 24,
    auto: false,
    mag: 6,
    reserve: 36,
    reloadTiming: { kind: 'magazine', outTicks: 40, inTicks: 56, boltTicks: 30 },
    deployTicks: 40,
    speed: 250,
    scopedSpeed: 250,
    zoomFov: [],
    ads: { kind: 'sights', fov: 76, speed: 200, spreadMult: 0.75 },
    spread: { base: 0.004, move: 0.06, air: 0.2, duckMult: 0.8, perShot: 0.03, perShotMax: 0.08 },
    recoil: { climb: 3, maxPitch: 9, sway: 0.7, swayPeriod: 6, swayStart: 2, recovery: 6 },
  }),
  W({
    id: WEAPON.SLEIPNIR,
    reloadTiming: { kind: 'shells', startTicks: 20, shellTicks: 19, pumpTicks: 18 },
    name: 'Sleipnir 12',
    key: 'sleipnir',
    tag: 'SLEIPNIR',
    category: 'shotgun',
    price: 2300,
    killReward: 900,
    loadout: false,
    damage: 19,
    pellets: 8,
    headMult: 2,
    rangeMod: 0.65,
    range: 3000,
    armorPen: 0.5,
    fireTicks: 28,
    auto: false,
    mag: 8,
    reserve: 32,
    deployTicks: 46,
    speed: 215,
    scopedSpeed: 215,
    zoomFov: [],
    ads: { kind: 'sights', fov: 78, speed: 160, spreadMult: 0.85 },
    spread: { base: 0.07, move: 0.025, air: 0.07, duckMult: 0.9, perShot: 0.005, perShotMax: 0.025 },
    recoil: { climb: 2.8, maxPitch: 8, sway: 0.8, swayPeriod: 8, swayStart: 2, recovery: 5 },
  }),
];

/** Weapon reload timings indexed by id for callers that only need the timing. */
export const RELOAD_TIMING: Readonly<Partial<Record<WeaponId, ReloadTiming | null>>> =
  Object.fromEntries(WEAPONS.map(({ id, reloadTiming }) => [id, reloadTiming]));

export const WEAPON_COUNT = WEAPONS.length;
export const PRIMARY_CHOICES: readonly WeaponId[] = WEAPONS.filter((def) => def.loadout).map((def) => def.id);
/** The regular airdrop's pool: the legendaries, each at its `airdrop` weight (the Azeitadora has its own roll, `CARRAPETA_AIRDROP_CHANCE`). */
const AIRDROP_POOL = WEAPONS.flatMap(({ id, airdrop }) => airdrop === undefined ? [] : [{ id, weight: airdrop }]);
const AIRDROP_WEIGHT = AIRDROP_POOL.reduce((total, entry) => total + entry.weight, 0);
export const LEGENDARIES: readonly WeaponId[] = AIRDROP_POOL.map(({ id }) => id);
/**
 * The extra airdrops' pool: every other gun the buy menu sells, each as likely as the next. The hammer and the stock pistol
 * have no price (everyone has them) and the Azeitadora is a `holderGun` with its own regular-airdrop roll, so they keep out.
 */
export const EXTRA_AIRDROP_WEAPONS: readonly WeaponId[] = WEAPONS.filter(({ airdrop, price, holderGun }) => airdrop === undefined && price !== null && !holderGun).map(({ id }) => id);
/** Every gun that can fall from the sky, in the table's order (the Azeitadora included, through its own roll in the regular airdrop). */
export const AIRDROP_WEAPONS: readonly WeaponId[] = WEAPONS.filter(({ airdrop, price }) => airdrop !== undefined || price !== null).map(({ id }) => id);

export function weaponSlot(def: WeaponDef): 1 | 2 | 3 {
  return def.category === 'melee' ? 3 : def.category === 'pistol' ? 2 : 1;
}

/** Pick a legendary from a uniform roll in [0, 1). `withheld` weapons are left out of the pool (an operator switch), the rest keep their weights. */
export function pickLegendary(r: number, withheld: readonly WeaponId[] = []): WeaponId {
  const pool = withheld.length === 0 ? AIRDROP_POOL : AIRDROP_POOL.filter(({ id }) => !withheld.includes(id));
  const total = withheld.length === 0 ? AIRDROP_WEIGHT : pool.reduce((sum, entry) => sum + entry.weight, 0);
  const roll = r * total;
  let cutoff = 0;
  for (const { id, weight } of pool) {
    cutoff += weight;
    if (roll < cutoff) return id;
  }
  return pool[pool.length - 1].id;
}

/** Pick an extra airdrop gun from a uniform roll in [0, 1): any gun in `EXTRA_AIRDROP_WEAPONS`, all alike. */
export function pickExtraWeapon(r: number): WeaponId {
  return EXTRA_AIRDROP_WEAPONS[Math.min(EXTRA_AIRDROP_WEAPONS.length - 1, Math.floor(r * EXTRA_AIRDROP_WEAPONS.length))];
}

/** CS 1.6 AWP accuracy (cone units), straight from the 1.6 logic: stand still and scope. */
export function csSniperSpread(onGround: boolean, speed: number, lowered: boolean, zoomed: boolean): number {
  let spread: number;
  if (!onGround) spread = 0.85;
  else if (speed > 140) spread = 0.25;
  else if (speed > 10) spread = 0.1;
  else if (lowered) spread = 0;
  else spread = 0.001;
  if (!zoomed) spread += 0.08;
  return spread;
}

/** Base damage for a hitscan impact, before range and hit zone modifiers. */
export function weaponDamage(def: WeaponDef, gold: boolean, heavy: boolean): number {
  if (heavy) return def.heavy?.damage ?? def.damage;
  return def.damage * (gold ? GOLD_DAMAGE_MULT : 1);
}

export function weaponDef(id: number): WeaponDef {
  return WEAPONS[id] ?? WEAPONS[WEAPON.HAMMER];
}

/** Magazine and reserve capacities under the holder's current ammo rules. */
export function magCapacity(def: WeaponDef, halved: boolean): number {
  return halved ? Math.ceil(def.mag / 2) : def.mag;
}

export function reserveCapacity(def: WeaponDef, halved: boolean): number {
  return halved ? Math.ceil(def.reserve / 2) : def.reserve;
}

/** Rounds a reload still has to load: the room in the magazine, limited by the reserve. */
export function shellsToLoad(def: WeaponDef, mag: number, reserve: number, halved = false): number {
  return Math.max(0, Math.min(magCapacity(def, halved) - mag, reserve));
}

export function isWeaponId(v: unknown): v is WeaponId {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < WEAPON_COUNT;
}

/**
 * Recoil as a smooth, learnable pattern: a fast vertical climb that settles,
 * then a slow horizontal wander, like a CS spray. Returns [pitch, yaw] in radians.
 */
export function recoilOffset(def: WeaponDef, index: number): [number, number] {
  if (index <= 0 || def.recoil.climb === 0) return [0, 0];
  const r = def.recoil;
  const pitch = r.maxPitch * (1 - Math.exp((-index * r.climb) / r.maxPitch));
  let yaw = 0;
  if (index > r.swayStart && r.sway > 0) {
    const k = index - r.swayStart;
    const ramp = clamp(k / 3, 0, 1);
    yaw = r.sway * ramp * Math.sin((k / r.swayPeriod) * Math.PI * 2);
  }
  return [pitch * DEG, yaw * DEG];
}

/** CS-style armour absorption. Returns health damage and armour consumed. */
export function absorbArmor(damage: number, armor: number, armorPen: number): { hp: number; armorLoss: number } {
  if (armor <= 0) return { hp: damage, armorLoss: 0 };
  let hp = damage * armorPen;
  let armorLoss = (damage - hp) * 0.5;
  if (armorLoss > armor) {
    armorLoss = armor;
    hp = damage - armor * 2;
  }
  return { hp, armorLoss };
}
