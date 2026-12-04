import { WEATHER_IDS, WEATHERS, eclipseAt, moonPhaseAt, weatherAt, type ClimateAt, type Eclipse, type GameMode, type MoonPhase, type WeatherId } from '@calindra-strike/shared';
import type { LaptopStage } from './scenario-mode.ts';
import type { Carrying, SpectateChoice } from './scenario-spectate.ts';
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
