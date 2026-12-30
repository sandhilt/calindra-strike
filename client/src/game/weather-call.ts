import type { WeatherCycle, WeatherId } from '@calindra-strike/shared';

/** The gale climates: the ventania, the ventania com chuva, the tempestade tropical and the furacão. */
const GALE_IDS: ReadonlySet<WeatherId> = new Set<WeatherId>(['gale', 'squall', 'tropical', 'hurricane']);

/** What the announcer says and the banner shows when a gale starts building. */
export const GALE_CALL = 'Tira a roupa da corda, vai começar o vendaval!';

/**
 * Calls a gale once as it starts building: when the next climate is a gale and the blend into it has begun. The call is
 * armed again only after the sky has been free of the gale, so a gale that lasts, or a client that joins in the middle
 * of one, never repeats it. Pure state, no browser: the caller plays the line.
 */
export class GaleCall {
  private armed = true;

  /** True on the one sample where the call should be made. */
  step(cycle: Pick<WeatherCycle, 'id' | 'next' | 'blend'>): boolean {
    const inGale = GALE_IDS.has(cycle.id);
    const approaching = !inGale && GALE_IDS.has(cycle.next) && cycle.blend > 0;
    if (approaching && this.armed) {
      this.armed = false;
      return true;
    }
    if (!approaching && !inGale) this.armed = true;
    return false;
  }
}

function desertWeatherWarning(id: WeatherId): string | null {
  if (id === 'hail') return 'Granizo! Procure cobertura.';
  if (id === 'radioactiveRain') return 'Chuva radioativa! Procure cobertura.';
  return null;
}

/** Warn on the incoming blend, or immediately if the round opens in hazardous weather. */
export class DesertWeatherCall {
  private current: string | null = null;

  step(cycle: WeatherCycle | null): string | null {
    const upcoming = cycle && cycle.blend > 0 ? desertWeatherWarning(cycle.next) : null;
    const warning = upcoming ?? (cycle && desertWeatherWarning(cycle.id));
    if (warning === this.current) return null;
    this.current = warning;
    return warning;
  }
}
