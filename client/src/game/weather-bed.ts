import { denseFogShare } from '@calindra-strike/shared';

/** What the weather bed should play, each 0..1: the rain hiss, the wind and the soft hush of a dense fog. */
export interface WeatherBedLevels {
  rain: number;
  wind: number;
  hush: number;
}

export const SILENT_WEATHER: WeatherBedLevels = { rain: 0, wind: 0, hush: 0 };

/**
 * The weather bed's levels for this moment: silent on a map without weather and on the podium, so the last round's
 * storm never plays over the results or carries into the next match. Otherwise the climate's own rain and wind, and a
 * hush as thick as the fog is dense (`denseFogShare`: full in the neblina, part of it in the sandstorm and nevasca).
 */
export function weatherBedLevels(hasWeather: boolean, onPodium: boolean, mix: { rain: number; wind: number; fog: number }): WeatherBedLevels {
  if (!hasWeather || onPodium) return SILENT_WEATHER;
  return { rain: mix.rain, wind: mix.wind, hush: denseFogShare(mix.fog) };
}
