import type { GunLocker, RewardCache } from '../../base/gear.ts';
import type { BaseSandbox } from '../../base/sandbox.ts';
import { BASE_SANDBOX } from './sandbox.ts';
import type { PatientBed } from '../../base/patients.ts';
import type { Vec3 } from '../../math.ts';
import { WEAPON } from '../../weapons.ts';

export interface BaseRewards {
  readonly lockers: readonly GunLocker[];
  readonly caches: readonly RewardCache[];
  readonly nooks: readonly Vec3[];
  readonly beds: readonly PatientBed[];
  readonly core: Vec3;
  readonly tank: Vec3;
  readonly boron: Vec3;
  readonly reagent: Vec3;
  /** Index in the map's hazard rooms for a reactor leak. */
  readonly reactorRoom: number;
  /** The locked room and the console of its game. */
  readonly sandbox: BaseSandbox;
}

const at = (x: number, z: number, y = 0): Vec3 => ({ x, y, z });

/** World units. The preview's layout already stores the horizontal reward coordinates in these units. */
export const BASE_REWARDS: BaseRewards = {
  lockers: [
    { at: at(-2342, 114), weapon: WEAPON.SNIPER },
    { at: at(-2342, 6), weapon: WEAPON.LMG },
    { at: at(-2342, 60), weapon: WEAPON.BERSERKER },
    { at: at(-2342, -48), weapon: WEAPON.SHOTGUN },
    { at: at(-1479.8, -1366.4), weapon: WEAPON.SMG, barracks: true },
    { at: at(-1430.8, -1366.4), weapon: WEAPON.DRAUPNIR, barracks: true },
    { at: at(-1381.8, -1366.4), weapon: WEAPON.FENRIR, barracks: true },
    { at: at(1479.8, 1366.4), weapon: WEAPON.SKADI, barracks: true },
    { at: at(1430.8, 1366.4), weapon: WEAPON.GUNGNIR, barracks: true },
    { at: at(1381.8, 1366.4), weapon: WEAPON.SLEIPNIR, barracks: true },
  ],
  caches: [
    { at: at(-2200, -230), kind: 'ammo' },
    // The infirmary already has its antidote cabinets. The preview's serum is the morgue's reward.
    { at: at(-60, 1700), kind: 'serum' },
    { at: at(1480, 1010), kind: 'kit' },
    { at: at(-1480, -1010), kind: 'kit' },
  ],
  nooks: [
    at(-874, -458, -200), at(-334, 442, -200), at(314, -458, -200),
    // The first S2 nook sits in the open corner between two solid nitrogen tanks, not behind one.
    at(-1056, 340, -420), at(-768, -460, -420), at(1032, -352, -420),
    at(-1064, 456, -640), at(-1064, -300, -640), at(1060, -444, -640),
    // The first mine nook is nudged off the solid at (1390, 769).
    at(1388.3, 767.9, -860), at(-1396, -740, -860), at(1642, -275, -860),
    at(-1648, 16, -860), at(-28, 736, -860),
  ],
  beds: [
    ...[-238, -98, 42, 182].map((x): PatientBed => ({ at: at(x, -1765.4, 19.6), ward: 'infirmary' })),
    ...[238, 98, -42, -182].map((x): PatientBed => ({ at: at(x, 1765.4, 40.79), ward: 'morgue' })),
  ],
  // The preview's core and tank sit at ±1008 before the machine houses are stretched horizontally.
  core: at(1411.2, 0),
  tank: at(-1411.2, 0),
  boron: at(2181.7, -205.5), // Off the shelf at the preview's (2184, -200).
  reagent: at(-1260, -330),
  reactorRoom: 0,
  sandbox: BASE_SANDBOX,
};
