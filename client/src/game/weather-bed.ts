/** What the weather bed should play: the climate's rain and wind, or silence. */
export interface WeatherBedLevels {
  rain: number;
  wind: number;
}

const SILENT: WeatherBedLevels = { rain: 0, wind: 0 };

/**
 * The weather bed's levels for this moment: silent on a map without weather and on the podium, so the last round's
 * storm never plays over the results or carries into the next match. Otherwise the climate's own rain and wind.
 */
export function weatherBedLevels(hasWeather: boolean, onPodium: boolean, levels: WeatherBedLevels): WeatherBedLevels {
  return hasWeather && !onPodium ? levels : SILENT;
}
