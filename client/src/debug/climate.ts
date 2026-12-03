import { WEATHER_IDS, WEATHERS, eclipseAt, moonPhaseAt, weatherAt, type ClimateAt, type Eclipse, type GameMode, type MoonPhase, type WeatherId } from '@calindra-strike/shared';
import type { LaptopStage } from './scenario-mode.ts';
import type { Carrying, SpectateChoice } from './scenario-spectate.ts';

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

/** The sky a choice draws: the moon, the eclipse depths (0..1) and the sun's progress through a solar one, and the night look. */
export interface SkyState {
  moon: MoonPhase;
  lunar: number;
  solar: number;
  progress: number;
  night: boolean;
}

/**
 * The sky of a choice at a server time, written into `into`. A held eclipse is fixed at totality (solar, centred on the
 * sun) or full (lunar, a blood moon on the night look); the clock's choice follows the eclipse the clock has now.
 */
export function skyStateOf(choice: SkyChoice, serverMs: number, into: SkyState = { moon: 'full', lunar: 0, solar: 0, progress: 0, night: false }): SkyState {
  if (choice === 'solar') return Object.assign(into, { moon: 'new', lunar: 0, solar: 1, progress: 0.5, night: false });
  if (choice === 'lunar') return Object.assign(into, { moon: 'full', lunar: 1, solar: 0, progress: 0, night: true });
  const eclipse: Eclipse = eclipseAt(serverMs);
  return Object.assign(into, {
    moon: moonPhaseAt(serverMs),
    lunar: eclipse.kind === 'lunar' ? eclipse.depth : 0,
    solar: eclipse.kind === 'solar' ? eclipse.depth : 0,
    progress: eclipse.progress,
    night: eclipse.kind === 'lunar',
  });
}

/** Where the scenario explorer opens: a map by id, a climate, and whether the lightning flash is held at its peak. */
export interface ExplorerStart {
  map?: string;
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
}

/** The **clima** row of the explorer: the clock first, then every climate in schedule-table order. */
export const CLIMATE_CHOICES: readonly { v: ClimateChoice; label: string }[] = [
  { v: 'auto', label: 'segue o relógio' },
  ...WEATHER_IDS.map((id) => ({ v: id, label: WEATHERS[id].label })),
];

/** A climate forced by the choice, or the schedule on the page clock: the same rules the match reads. */
export function climateFunction(choice: ClimateChoice): ClimateAt {
  if (choice === 'auto') return weatherAt;
  return (_at, into) => {
    into.id = choice;
    into.next = choice;
    into.blend = 0;
    return into;
  };
}
