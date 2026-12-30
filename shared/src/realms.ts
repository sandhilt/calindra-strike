import { cycleRoll } from './day-cycle.ts';

/** What a side is called in a match: its name, the possessive used in sentences ("de Asgard") and its colour. */
export interface TeamIdentity {
  readonly name: string;
  readonly of: string;
  readonly color: string;
  /** Legacy names take the plural verb ("venceram"); realms take the singular ("venceu"). */
  readonly plural?: true;
}

/**
 * The nine realms of the Norse worlds. The index is the wire id (`MatchInfo.realms`), so new realms are appended only.
 */
export const REALMS = [
  { name: 'Asgard', of: 'de Asgard', color: '#ffd23f' },
  { name: 'Midgard', of: 'de Midgard', color: '#5fd068' },
  { name: 'Jotunheim', of: 'de Jotunheim', color: '#7fd8ff' },
  { name: 'Muspelheim', of: 'de Muspelheim', color: '#ff5a36' },
  { name: 'Niflheim', of: 'de Niflheim', color: '#a9b8e8' },
  { name: 'Vanaheim', of: 'de Vanaheim', color: '#1fd1a5' },
  { name: 'Alfheim', of: 'de Alfheim', color: '#ff9de2' },
  { name: 'Svartalfheim', of: 'de Svartalfheim', color: '#c98a4b' },
  { name: 'Helheim', of: 'de Helheim', color: '#a56bff' },
] as const;

/**
 * Sides with a fixed name instead of a drawn realm. Their wire ids start at `FACTION_ID_BASE`, clear of any realm
 * appended later, so everything that names a team from `MatchInfo.realms` names these too.
 */
export const FACTIONS = [
  { name: 'Task Manager Force', of: 'da Task Manager Force', color: '#8fe39a' },
  { name: 'Tsunami de zumbis', of: 'do Tsunami de zumbis', color: '#c93a2e' },
] as const;
export const FACTION_ID_BASE = 100;
/** Both sides of every zombie process match, survivors first. */
export const ZOMBIE_FACTIONS: readonly [number, number] = [FACTION_ID_BASE, FACTION_ID_BASE + 1];

/** The side behind a wire id, or undefined for an id this build does not know. */
function sideOf(id: number): TeamIdentity | undefined {
  return id >= FACTION_ID_BASE ? FACTIONS[id - FACTION_ID_BASE] : REALMS[id];
}

/**
 * The names the sides had before the realms. Used only when the server sends no realms (an older server):
 * `teamIdentity` falls back to them, so the wording of an old server stays as it was.
 */
export const LEGACY_TEAMS = [
  { name: 'Bulldogs', of: 'dos Bulldogs', color: '#9de82b', plural: true },
  { name: 'Martelos', of: 'dos Martelos', color: '#4a9dff', plural: true },
] as const;

/** Both sides of a match, team 0 first. */
export type TeamPair = readonly [TeamIdentity, TeamIdentity];

/**
 * Smallest OKLab distance two realms of a match may have, in normal vision and under each simulated colour blindness
 * (the worst of the three counts). A tuning value: at 0.18, 20 of the 36 pairs remain and every realm keeps at least one partner
 * (Vanaheim has only Helheim, Midgard Jotunheim and Helheim).
 */
export const REALM_MIN_DISTANCE = 0.18;

type Rgb = readonly [number, number, number];
type Matrix = readonly [Rgb, Rgb, Rgb];

/** Machado, Oliveira and Fernandes (2009), full severity, applied to linear RGB. */
const DEUTERANOPIA: Matrix = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881],
];
const PROTANOPIA: Matrix = [
  [0.152286, 1.052583, -0.204868],
  [0.114503, 0.786281, 0.099216],
  [-0.003882, -0.048116, 1.051998],
];

function hexToLinear(hex: string): Rgb {
  const channel = (offset: number): number => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

function applyMatrix(m: Matrix, c: Rgb): Rgb {
  const row = (r: Rgb): number => Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2]));
  return [row(m[0]), row(m[1]), row(m[2])];
}

/** OKLab (Björn Ottosson) of a linear RGB colour: lightness, green-red and blue-yellow. */
function toOklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** How the three views see a colour: normal, deuteranopia, protanopia. */
const VIEWS: readonly ((c: Rgb) => Rgb)[] = [
  (c) => c,
  (c) => applyMatrix(DEUTERANOPIA, c),
  (c) => applyMatrix(PROTANOPIA, c),
];

/** The smallest OKLab distance between two `#rrggbb` colours over the normal and the two colour-blind views. */
export function realmSeparation(hexA: string, hexB: string): number {
  return Math.min(...VIEWS.map((view) => {
    const a = toOklab(view(hexToLinear(hexA)));
    const b = toOklab(view(hexToLinear(hexB)));
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }));
}

/** Index pairs of `REALMS` (lower index first) whose separation reaches `REALM_MIN_DISTANCE`. */
function buildRealmPairs(): readonly (readonly [number, number])[] {
  const pairs: [number, number][] = [];
  for (let a = 0; a < REALMS.length; a++) {
    for (let b = a + 1; b < REALMS.length; b++) {
      if (realmSeparation(REALMS[a].color, REALMS[b].color) >= REALM_MIN_DISTANCE) pairs.push([a, b]);
    }
  }
  return pairs;
}

/** The pairs a match may draw from, computed once from the table. */
export const REALM_PAIRS = buildRealmPairs();

/** Salt that decides which realm of the pair is team 0, so the pair roll and the side roll are independent. */
const REALM_SIDE_SALT = 0x2f6b1d;

/**
 * The two realms of a match, as `[team 0, team 1]`. Pure and seeded like the day cycle: the same match id and seed
 * always give the same pair, so the server and any client reading the wire agree. The caller holds it for the whole match.
 */
export function realmPairFor(matchId: number, seed: number): readonly [number, number] {
  const key = matchId ^ seed;
  const [a, b] = REALM_PAIRS[Math.floor(cycleRoll(key) * REALM_PAIRS.length)];
  return cycleRoll(key ^ REALM_SIDE_SALT) < 0.5 ? [a, b] : [b, a];
}

/**
 * The match's `realms` as a client reads it: two different ids of `REALMS` or `FACTIONS`. Anything else is undefined, so a malformed
 * field counts as an older server and both sides keep their legacy names.
 */
export function realmsField(raw: unknown): [number, number] | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return undefined;
  const [a, b] = raw as unknown[];
  const known = (id: unknown): id is number => typeof id === 'number' && sideOf(id) !== undefined;
  return known(a) && known(b) && a !== b ? [a, b] : undefined;
}

/** The identity of a team in this match: its realm when the server sent realms, else the legacy name. */
export function teamIdentity(realms: readonly number[] | undefined, team: number): TeamIdentity {
  const realm = realms?.[team];
  return (realm === undefined ? undefined : sideOf(realm)) ?? LEGACY_TEAMS[team];
}

/** Both sides' identities, team 0 first: what a match's pair of realms reads as on the HUD and the podium. */
export function teamPair(realms: readonly number[] | undefined): TeamPair {
  return [teamIdentity(realms, 0), teamIdentity(realms, 1)];
}

/** The verb of a team winning: singular for a realm, plural for a legacy name. */
export function winVerb(team: TeamIdentity): string {
  return team.plural ? 'venceram' : 'venceu';
}
