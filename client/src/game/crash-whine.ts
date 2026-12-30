import type { AircraftKind } from '@calindra-strike/shared';

/** A falling whine: its pitch at the start, its pitch at the crash, and its length (Hz and seconds). */
export interface CrashWhine {
  readonly hz: number;
  readonly endHz: number;
  readonly seconds: number;
}

/** Tuning values. A jet's scream sits higher than a helicopter's beat, and both fall as the craft comes in. */
const WHINE_JET_HZ = 1500;
const WHINE_HELI_HZ = 900;
const WHINE_FALL_SHARE = 0.18;
const WHINE_SECONDS = 2.4;

export function crashWhineOf(kind: AircraftKind): CrashWhine {
  const hz = kind === 'jet' ? WHINE_JET_HZ : WHINE_HELI_HZ;
  return { hz, endHz: hz * WHINE_FALL_SHARE, seconds: WHINE_SECONDS };
}
