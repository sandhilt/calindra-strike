import {
  TICK_MS, ZOMBIE_TSUNAMI_AGAIN_MS, ZOMBIE_TSUNAMI_FIRST_MS, ZOMBIE_TSUNAMI_MAX, ZOMBIE_TSUNAMI_MIN, ZOMBIE_TSUNAMI_PER_SURVIVOR, ZOMBIE_TSUNAMI_QUIET_END_MS,
  ZOMBIE_TSUNAMI_RELEASE_MS, ZOMBIE_TSUNAMI_SHORT_CHANCE, ZOMBIE_TSUNAMI_SHORT_FIRST_MS, ZOMBIE_TSUNAMI_SHORT_MAX, ZOMBIE_TSUNAMI_SHORT_MIN,
  ZOMBIE_TSUNAMI_SHORT_PER_SURVIVOR, ZOMBIE_TSUNAMI_WARNING_MS, ZOMBIE_TSUNAMI_WAVE_MS,
} from './constants.ts';

/**
 * Tsunami de Zumbis: a sudden wave of extra zombies in the middle of a zombie process round. This is its whole clock, in
 * ticks: idle until the next one is due, a warning, then the wave, which releases its zombies one at a time and ends.
 */
export type Tsunami =
  /** `nextAt` null: no wave is due for the rest of the round. */
  | { readonly phase: 'idle'; readonly nextAt: number | null }
  | { readonly phase: 'warning'; readonly hitsAt: number; readonly nextAt: number | null }
  /** `left` zombies still to step out, the next one at `releaseAt`. */
  | { readonly phase: 'wave'; readonly left: number; readonly releaseAt: number; readonly hitsAt: number; readonly endsAt: number; readonly nextAt: number | null };

export const NO_TSUNAMI: Tsunami = { phase: 'idle', nextAt: null };

type Range = readonly [min: number, max: number];

/** How often and how large the waves of a map are. */
export interface TsunamiRules {
  /** Share of the rounds that get the first wave at all. */
  readonly chance: number;
  /** From the first rise to the first warning (ms). */
  readonly firstMs: Range;
  /** From one warning to the next (ms), or null for one wave a round at most. */
  readonly againMs: Range | null;
  readonly perSurvivor: number;
  readonly min: number;
  readonly max: number;
}

const ESCAPE_WAVES: TsunamiRules = {
  chance: 1, firstMs: ZOMBIE_TSUNAMI_FIRST_MS, againMs: ZOMBIE_TSUNAMI_AGAIN_MS,
  perSurvivor: ZOMBIE_TSUNAMI_PER_SURVIVOR, min: ZOMBIE_TSUNAMI_MIN, max: ZOMBIE_TSUNAMI_MAX,
};
const TERMINAL_WAVES: TsunamiRules = {
  chance: ZOMBIE_TSUNAMI_SHORT_CHANCE, firstMs: ZOMBIE_TSUNAMI_SHORT_FIRST_MS, againMs: null,
  perSurvivor: ZOMBIE_TSUNAMI_SHORT_PER_SURVIVOR, min: ZOMBIE_TSUNAMI_SHORT_MIN, max: ZOMBIE_TSUNAMI_SHORT_MAX,
};

export function tsunamiRules(map: { readonly escape?: unknown }): TsunamiRules {
  return map.escape ? ESCAPE_WAVES : TERMINAL_WAVES;
}

const ticksOf = (ms: number): number => Math.round(ms / TICK_MS);
const drawTick = (from: number, [min, max]: Range, random: () => number): number => from + ticksOf(min + random() * (max - min));

/** The schedule of a round, set at its first rise. */
export function armTsunami(tick: number, rules: TsunamiRules, random: () => number): Tsunami {
  return random() < rules.chance ? { phase: 'idle', nextAt: drawTick(tick, rules.firstMs, random) } : NO_TSUNAMI;
}

export function tsunamiSize(survivors: number, rules: TsunamiRules): number {
  return Math.min(rules.max, Math.max(rules.min, Math.round(rules.perSurvivor * survivors)));
}

/** What the wave reads of the round this tick. */
export interface TsunamiNow {
  readonly tick: number;
  readonly roundEndsAt: number;
  /** Survivors standing now: the wave is sized to them as it hits. */
  readonly survivors: number;
}

export type TsunamiEvent = 'warn' | 'hit' | 'release' | 'end';

/** One tick of the wave. */
export function stepTsunami(t: Tsunami, now: TsunamiNow, rules: TsunamiRules, random: () => number): { tsunami: Tsunami; event: TsunamiEvent | null } {
  const same = { tsunami: t, event: null };
  switch (t.phase) {
    case 'idle': {
      if (t.nextAt === null || now.tick < t.nextAt) return same;
      const hitsAt = now.tick + ticksOf(ZOMBIE_TSUNAMI_WARNING_MS);
      if (hitsAt > now.roundEndsAt - ticksOf(ZOMBIE_TSUNAMI_QUIET_END_MS)) return { tsunami: NO_TSUNAMI, event: null };
      const nextAt = rules.againMs ? drawTick(now.tick, rules.againMs, random) : null;
      return { tsunami: { phase: 'warning', hitsAt, nextAt }, event: 'warn' };
    }
    case 'warning': {
      if (now.tick < t.hitsAt) return same;
      const { hitsAt, nextAt } = t;
      return { tsunami: { phase: 'wave', left: tsunamiSize(now.survivors, rules), releaseAt: now.tick, hitsAt, endsAt: hitsAt + ticksOf(ZOMBIE_TSUNAMI_WAVE_MS), nextAt }, event: 'hit' };
    }
    case 'wave': {
      if (now.tick >= t.endsAt) return { tsunami: { phase: 'idle', nextAt: t.nextAt }, event: 'end' };
      if (t.left === 0 || now.tick < t.releaseAt) return same;
      return { tsunami: { ...t, left: t.left - 1, releaseAt: now.tick + ticksOf(ZOMBIE_TSUNAMI_RELEASE_MS) }, event: 'release' };
    }
  }
}

/** The ticks a wave under way hits and ends at, from its warning on; null while none is. */
export function tsunamiSpan(t: Tsunami): { hitsAt: number; endsAt: number } | null {
  if (t.phase === 'idle') return null;
  return { hitsAt: t.hitsAt, endsAt: t.phase === 'wave' ? t.endsAt : t.hitsAt + ticksOf(ZOMBIE_TSUNAMI_WAVE_MS) };
}
