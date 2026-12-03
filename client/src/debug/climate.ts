import { WEATHER_IDS, WEATHERS, weatherAt, type ClimateAt, type WeatherId } from '@calindra-strike/shared';

/** The climate the scenario explorer shows: the schedule on the page clock, or one forced. */
export type ClimateChoice = 'auto' | WeatherId;

/** Where the scenario explorer opens: a map by id, a climate, and whether the lightning flash is held at its peak. */
export interface ExplorerStart {
  map?: string;
  climate?: ClimateChoice;
  flash?: boolean;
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
