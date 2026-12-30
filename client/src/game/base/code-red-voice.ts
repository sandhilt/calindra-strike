import type { VoiceProfile } from '../speech.ts';

/**
 * The Base Militar's public address line when Code Red (KERNEL PANIC) starts. Uses "Kernel panic" to match the
 * owner's 2026-12-30 naming decision (`docs/zombie-mode.md`).
 */
export const CODE_RED_SPEECH = 'Atenção. Kernel panic. Todos ao heliporto.';

/** Public address voice: slow and low, distinct from the quick teammate radio calls and riding the same radio channel. */
export const CODE_RED_VOICE: VoiceProfile = { lang: 'pt-BR', pitch: 0.6, rate: 0.85 };

/**
 * Tracks whether the Base Militar Code Red alarm is already running, so the public address line speaks once per
 * transition from no alarm to alarm — never on each snapshot and never for a player who joins mid-alarm.
 */
export class CodeRedVoice {
  private wasActive: boolean | null = null;

  /** Feeds the current snapshot's `codeRed.alarmTicks`. Returns the line to speak when the alarm just started, else null. */
  step(alarmTicks: number): string | null {
    const active = alarmTicks > 0;
    const started = this.wasActive === false && active;
    this.wasActive = active;
    return started ? CODE_RED_SPEECH : null;
  }

  /** Forgets the last seen state when leaving the round or the map, so a later join mid-alarm stays silent. */
  reset(): void {
    this.wasActive = null;
  }
}
