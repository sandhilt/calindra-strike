import type { BurnMoment } from './scenario-burn.ts';
import type { AuraMode } from './scenario-aura.ts';
import type { EruptionChoice } from './scenario-eruption.ts';
import { WEATHER_POOLS, WEATHERS, eclipseAt, moonPhaseAt, scheduledClimateOf, type ClimateAt, type Eclipse, type GameMode, type MoonPhase, type WeaponId, type WeatherId, type WeatherPoolId } from '@calindra-strike/shared';
import type { LaptopStage } from './scenario-mode.ts';
import type { Carrying, SpectateChoice } from './scenario-spectate.ts';
import type { DoorsChoice } from './scenario-doors.ts';
import type { EscapeChoice } from './scenario-escape.ts';
import type { HazardPick } from './scenario-hazards.ts';
import type { RewardPick } from './scenario-rewards.ts';
import { MAX_PITCH_RADIANS } from './fly-camera.ts';

/** The climate the scenario explorer shows: the schedule on the page clock, or one forced. */
export type ClimateChoice = 'auto' | WeatherId;

/** An eclipse the explorer can hold for a still look: a solar one at totality by day, a lunar one (a blood moon) by night. */
export type EclipseChoice = 'solar' | 'lunar';

/** The **céu** row: the sky of the clock (a solar eclipse of the clock dims the day), or a held eclipse. */
export type SkyChoice = 'auto' | EclipseChoice;

export const SKY_CHOICES: readonly { v: SkyChoice; label: string }[] = [
  { v: 'auto', label: 'segue o relógio' },
  { v: 'solar', label: 'eclipse solar' },
  { v: 'lunar', label: 'eclipse lunar' },
];

/** The sky a choice draws: the moon, the eclipse depths (0..1), the sun's progress through a solar one, and how far toward the night look (0..1). */
export interface SkyState {
  moon: MoonPhase;
  lunar: number;
  solar: number;
  progress: number;
  night: number;
}

/** How long a chosen eclipse takes to form in the explorer, with the scene's light following it (tuning value: 6 s). */
export const ECLIPSE_FORM_MS = 6000;
/** Where the moon starts its crossing of the sun as a solar eclipse forms, in eclipse progress (0.5 is centred; tuning value). */
const SOLAR_FORM_START_PROGRESS = 0.2;

/** How far a chosen eclipse has formed `sinceMs` after it was picked: 0 at the pick, 1 once formed, eased in and out. */
export function eclipseFormed(sinceMs: number): number {
  const x = Math.min(1, Math.max(0, sinceMs / ECLIPSE_FORM_MS));
  return x * x * (3 - 2 * x);
}

/**
 * The sky of a choice at a server time, written into `into`. A held eclipse forms over `formed` (0..1, `eclipseFormed`) and then
 * holds at totality: a solar one slides the moon across the sun to its centre as the day dims; a lunar one first turns the day to
 * night, then reddens the moon to a blood moon. The clock's choice follows the eclipse the clock has now.
 */
export function skyStateOf(choice: SkyChoice, serverMs: number, into: SkyState = { moon: 'full', lunar: 0, solar: 0, progress: 0, night: 0 }, formed = 1): SkyState {
  if (choice === 'solar') {
    const progress = SOLAR_FORM_START_PROGRESS + (0.5 - SOLAR_FORM_START_PROGRESS) * formed;
    return Object.assign(into, { moon: 'new', lunar: 0, solar: formed, progress, night: 0 });
  }
  if (choice === 'lunar') return Object.assign(into, { moon: 'full', lunar: Math.max(0, 2 * formed - 1), solar: 0, progress: 0, night: Math.min(1, 2 * formed) });
  const eclipse: Eclipse = eclipseAt(serverMs);
  return Object.assign(into, {
    moon: moonPhaseAt(serverMs),
    lunar: eclipse.kind === 'lunar' ? eclipse.depth : 0,
    solar: eclipse.kind === 'solar' ? eclipse.depth : 0,
    progress: eclipse.progress,
    night: eclipse.kind === 'lunar' ? 1 : 0,
  });
}

/** Where a held eclipse's body sits in the frame: this far above the view's centre, as a share of the vertical field of view (tuning value). */
export const SKY_BODY_ABOVE_CENTRE = 0.3;

/**
 * The yaw and pitch that face a body in the sky (`body` is its direction from the viewer, as the sun's light comes), with
 * the body SKY_BODY_ABOVE_CENTRE of the vertical field above the centre. The horizon then shows in the lower part of the frame
 * for any body under about 0.8 of the field from the horizon. Yaw and pitch follow the explorer's flight convention.
 */
export function skyViewAngles(body: { x: number; y: number; z: number }, verticalFovDeg: number): { yaw: number; pitch: number } {
  const elevation = Math.atan2(body.y, Math.hypot(body.x, body.z));
  const pitch = elevation - SKY_BODY_ABOVE_CENTRE * (verticalFovDeg * Math.PI / 180);
  return { yaw: Math.atan2(-body.x, -body.z), pitch: Math.max(-MAX_PITCH_RADIANS, Math.min(MAX_PITCH_RADIANS, pitch)) };
}

/** Where the scenario explorer opens: a map by id, a climate, and whether the lightning flash is held at its peak. */
export interface ExplorerStart {
  map?: string;
  /** A stand-in on fire at one moment of a burn (`burn=prone`). */
  burn?: BurnMoment;
  /** The gun in the **arma** row (`weapon=` with a studio parameter). */
  weapon?: WeaponId;
  climate?: ClimateChoice;
  /** The **céu** row's held eclipse (`eclipse=solar` or `eclipse=lunar` on the viewer URL). */
  eclipse?: EclipseChoice;
  flash?: boolean;
  /** A game mode whose objective stands in the scene, with the defusion laptop's stage and story. */
  mode?: GameMode;
  laptop?: LaptopStage;
  story?: number;
  /** The spectator camera and what the stand-in carries (`spectate=chase`, `carry=flag-0`, `walk=1`); any of them puts the stand-in in the scene. */
  spectate?: SpectateChoice;
  carry?: Carrying;
  walking?: boolean;
  aura?: AuraMode;
  fall?: number;
  /** The stand-in wears the vest (`vest=1`). */
  vest?: boolean;
  /** The restaurant of the hora de almoçar objective (`restaurant=2`, an index into the map's restaurants). */
  restaurant?: number;
  /** The Vulcão's eruption held or played (`eruption=`, see `scenario-eruption.ts`). */
  eruption?: EruptionChoice;
  /** The flood's second the `flood` still holds at (`floodAt=`), 0 to the flood's length. */
  floodAt?: number;
  /** The **portas** row (`doors=open`), on a map with doors. */
  doors?: DoorsChoice;
  /** The **fuga** row (`escape=red`), on a map with an escape by air. */
  escape?: EscapeChoice;
  /** The **perigos** row (`hazard=lava`), on a map with hazards. */
  hazard?: HazardPick;
  reward?: RewardPick;
  /** The tank's creature for `reward=` (`creature=<index>`). */
  specimen?: number;
  /** Hora de almoçar's walk in (`lunch=arrival`): the colleagues come from the far side and sit down one by one. */
  lunch?: 'arrival';
}

/**
 * The **clima** row of the explorer on a map: the clock first, then the climates of the map's pool in table order. A map
 * without weather lists the clock only, and its row is locked.
 */
export function climateChoicesOf(pool: WeatherPoolId | undefined): readonly { v: ClimateChoice; label: string }[] {
  const ids: readonly WeatherId[] = pool ? WEATHER_POOLS[pool] : [];
  return [{ v: 'auto', label: 'segue o relógio' }, ...ids.map((id) => ({ v: id, label: WEATHERS[id].label }))];
}

/**
 * The climate choice a map shows: a climate outside the map's pool falls back to the clock. A map without weather keeps
 * the choice, so it comes back on the next weather map.
 */
export function climateOnMap(choice: ClimateChoice, pool: WeatherPoolId | undefined): ClimateChoice {
  if (!pool || choice === 'auto') return choice;
  const ids: readonly WeatherId[] = WEATHER_POOLS[pool];
  return ids.includes(choice) ? choice : 'auto';
}

/** A climate held for good by the choice, or the pool's schedule on the page clock. A map without weather never reads it, so its clock is clear. */
export function climateFunction(choice: ClimateChoice, pool: WeatherPoolId | undefined): ClimateAt {
  if (choice !== 'auto') return forcedClimate(choice);
  return pool ? scheduledClimateOf(pool) : forcedClimate('clear');
}

function forcedClimate(id: WeatherId): ClimateAt {
  return (_at, into) => {
    into.id = id;
    into.next = id;
    into.blend = 0;
    return into;
  };
}
