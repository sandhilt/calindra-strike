import { BTN, JAM_RAPS_TO_CLEAR, NO_JAMS, jamChange, jams, weaponDef, type Cmd, type PlayerState, type SimRules, type WeaponId } from '@calindra-strike/shared';

/**
 * How the explorer jams the walker: the match's chance (random), never, or always (forced on ready trigger pulls).
 * A forced jam (the button) works in every mode.
 */
export type JamMode = 'random' | 'never' | 'always';

/** The match's rule (WEAPON_JAM on): a gun that can jam rolls for it on each trigger pull. */
const MATCH_JAMS: SimRules = { weaponJam: true };

/**
 * The rules a walker's command runs under. Both are constants, so the per-tick command allocates nothing.
 * Always jams before the command (see `jamPull`), so it runs the match rule too: the roll never gets to draw on a forced pull.
 */
export function jamRules(mode: JamMode): SimRules {
  return mode === 'never' ? NO_JAMS : MATCH_JAMS;
}

/** Whether a gun can jam at all: the hammer and the MGL never do (`jams`). */
export function canJam(id: WeaponId): boolean {
  return jams(weaponDef(id));
}

/** The walker fields a forced jam reads and writes. */
export type JamWalker = Pick<PlayerState, 'weapon' | 'jam' | 'mag' | 'reload'>;

/**
 * Jams the gun in hand now, as the debug button does: its jam goes to JAM_RAPS_TO_CLEAR, so the trigger
 * does nothing until that many raps clear it. Returns null when it jammed, else the reason it did not.
 * Refused where the match could not roll a jam: a gun that cannot jam, an empty magazine, a reload in progress.
 */
export function forceJam(walker: JamWalker): string | null {
  if (!canJam(walker.weapon)) return 'esta arma não trava';
  if (walker.reload > 0) return 'termine a recarga antes de travar';
  if (walker.mag[walker.weapon] <= 0) return 'a arma precisa de uma bala no pente';
  walker.jam[walker.weapon] = JAM_RAPS_TO_CLEAR;
  return null;
}

/** The walker fields that decide whether a trigger pull fires a round: the same conditions `weaponTick` checks before it fires. */
export type PullWalker = JamWalker & Pick<PlayerState, 'tick' | 'nextFire' | 'deploy' | 'dropping' | 'sprinting' | 'attackHeld'>;

/** Whether a pull this command would spend a round, so the sempre mode jams only the pulls that would have fired. */
export function pullWouldFire(p: PullWalker, attack: boolean): boolean {
  const def = weaponDef(p.weapon);
  return attack && !p.dropping && !p.sprinting && p.deploy === 0 && p.reload === 0 && p.tick >= p.nextFire
    && p.jam[p.weapon] <= 0 && p.mag[p.weapon] > 0 && (def.auto || !p.attackHeld);
}

/**
 * The sempre mode, run before the walker's command: a trigger pull that would fire a round jams the gun instead.
 * The pull is marked held, so it is not also counted as one of the raps that clear the jam. Returns true when it forced one.
 */
export function jamPull(mode: JamMode, p: PullWalker, { buttons, weapon }: Pick<Cmd, 'buttons' | 'weapon'>): boolean {
  if (mode !== 'always' || weapon || (buttons & BTN.RELOAD) !== 0) return false;
  // Mirrors weaponTick before applyCmd advances timers, so the debug check can see readiness one tick late after cooldown or deploy.
  if (!pullWouldFire(p, (buttons & BTN.ATTACK) !== 0)) return false;
  if (forceJam(p) !== null) return false;
  p.attackHeld = true;
  return true;
}

/** The jam fields one command can change, copied before it so the change can be read after. */
export interface JamState {
  readonly weapon: WeaponId;
  readonly jam: readonly number[];
  readonly jamRapAt: number;
}

export function jamStateOf(p: Pick<PlayerState, 'weapon' | 'jam' | 'jamRapAt'>): JamState {
  return { weapon: p.weapon, jam: p.jam.slice(), jamRapAt: p.jamRapAt };
}

/** The jam sound a command makes: the gun jams, its last rap clears it, or a rap leaves it jammed. */
export type JamCue = 'jam' | 'jamClear' | 'rap';

/**
 * What a command's jam change plays, as the client plays it for the local player (the match's `jam` event,
 * and the rap predicted in `localSounds`). Null when the command changed no jam.
 */
export function jamCue(before: JamState, after: JamState): JamCue | null {
  const change = jamChange(before.jam, after.jam);
  if (change === 1) return 'jam';
  if (change === 0) return 'jamClear';
  if (after.jamRapAt !== before.jamRapAt && after.jam[after.weapon] > 0) return 'rap';
  return null;
}
