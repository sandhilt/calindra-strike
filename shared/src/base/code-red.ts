import { TICK_RATE } from '../constants.ts';
import type { Vec3 } from '../math.ts';

/**
 * Code Red alarm posts. After the first zombie rises, any survivor at one of the posts can trigger a shared
 * cooldown that emits directives for the rest of the base (shut grilles, arm turrets, call or queue rescue).
 * This module does not import the other base systems.
 */
export interface CodeRedPostDef extends Vec3 {
  readonly id: string;
}

export interface CodeRedActor extends Vec3 {
  readonly id: string;
  readonly isZombie: boolean;
  readonly alive: boolean;
}

export interface CodeRedState {
  /** Shared cooldown before Code Red can be triggered again. */
  readonly cooldownTicks: number;
  /** Remaining duration of the alarm lights and sirens. */
  readonly alarmTicks: number;
  readonly lastPostId: string | null;
  readonly lastActorId: string | null;
  readonly lastTick: number | null;
}

export interface CodeRedContext {
  /** True only after the first zombie rises; locked during the calm. */
  readonly firstZombieRisen: boolean;
  readonly helicopterGone: boolean;
  readonly satelliteDown: boolean;
}

export type CodeRedHelicopterOutcome = 'calling' | 'waitingForSatellite' | 'alreadyPresent';

export type CodeRedEvent =
  | {
      readonly type: 'codeRedActivated';
      readonly postId: string;
      readonly actorId: string;
      readonly helicopter: CodeRedHelicopterOutcome;
    }
  | { readonly type: 'shutGrilles'; readonly clearanceUnits: number; readonly heightUnits: number }
  | { readonly type: 'armTurrets' }
  | { readonly type: 'callHelicopter' }
  | { readonly type: 'queueHelicopterCall' }
  | { readonly type: 'codeRedAlarmEnded' };

export type CodeRedResult =
  | { readonly kind: 'ok'; readonly state: CodeRedState; readonly events: readonly CodeRedEvent[] }
  | { readonly kind: 'refused'; readonly why: 'range' | 'dead' | 'zombie' | 'locked' | 'cooldown'; readonly remainingTicks?: number };

export interface CodeRedStep {
  readonly state: CodeRedState;
  readonly events: readonly CodeRedEvent[];
}

/** Reach of a Code Red post and floor tolerance (units, tuning). */
export const CODE_RED_REACH_UNITS = 84;
export const CODE_RED_FLOOR_UNITS = 60;
/** Shared cooldown between activations (150 s, tuning). */
export const CODE_RED_COOLDOWN_TICKS = 150 * TICK_RATE;
/** Alarm duration after an activation (24 s, tuning). */
export const CODE_RED_ALARM_TICKS = 24 * TICK_RATE;
/** Grilles with somebody standing this close are left open when Code Red shuts the ducts (units, tuning). */
export const CODE_RED_GRILLE_CLEARANCE_UNITS = 24;
export const CODE_RED_GRILLE_HEIGHT_UNITS = 40;

export function initialCodeRedState(): CodeRedState {
  return { cooldownTicks: 0, alarmTicks: 0, lastPostId: null, lastActorId: null, lastTick: null };
}

export const isCodeRedAlarmActive = (state: CodeRedState): boolean => state.alarmTicks > 0;

export function findCodeRedPost(posts: readonly CodeRedPostDef[], at: Vec3): CodeRedPostDef | null {
  let nearest: CodeRedPostDef | null = null;
  let bestDist = CODE_RED_REACH_UNITS;
  for (const post of posts) {
    if (Math.abs(at.y - post.y) >= CODE_RED_FLOOR_UNITS) continue;
    const dist = Math.hypot(at.x - post.x, at.z - post.z);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = post;
    }
  }
  return nearest;
}

/** Triggers Code Red at a post; works during blackouts because posts carry no power check. */
export function activateCodeRed(
  posts: readonly CodeRedPostDef[],
  state: CodeRedState,
  actor: CodeRedActor,
  context: CodeRedContext,
  tick: number,
): CodeRedResult {
  const post = findCodeRedPost(posts, actor);
  if (!post) return { kind: 'refused', why: 'range' };
  if (!actor.alive) return { kind: 'refused', why: 'dead' };
  if (actor.isZombie) return { kind: 'refused', why: 'zombie' };
  if (!context.firstZombieRisen) return { kind: 'refused', why: 'locked' };
  if (state.cooldownTicks > 0) return { kind: 'refused', why: 'cooldown', remainingTicks: state.cooldownTicks };

  const helicopter: CodeRedHelicopterOutcome = !context.helicopterGone
    ? 'alreadyPresent'
    : context.satelliteDown
      ? 'waitingForSatellite'
      : 'calling';

  const events: CodeRedEvent[] = [
    { type: 'codeRedActivated', postId: post.id, actorId: actor.id, helicopter },
    { type: 'shutGrilles', clearanceUnits: CODE_RED_GRILLE_CLEARANCE_UNITS, heightUnits: CODE_RED_GRILLE_HEIGHT_UNITS },
    { type: 'armTurrets' },
  ];
  if (helicopter === 'calling') events.push({ type: 'callHelicopter' });
  if (helicopter === 'waitingForSatellite') events.push({ type: 'queueHelicopterCall' });

  return {
    kind: 'ok',
    state: {
      cooldownTicks: CODE_RED_COOLDOWN_TICKS,
      alarmTicks: CODE_RED_ALARM_TICKS,
      lastPostId: post.id,
      lastActorId: actor.id,
      lastTick: tick,
    },
    events,
  };
}

/** Advances cooldown and alarm timers by one tick. Returns the same object when idle. */
export function stepCodeRed(state: CodeRedState): CodeRedStep {
  if (state.cooldownTicks === 0 && state.alarmTicks === 0) return { state, events: [] };
  const cooldownTicks = Math.max(0, state.cooldownTicks - 1);
  const alarmTicks = Math.max(0, state.alarmTicks - 1);
  const events: CodeRedEvent[] = state.alarmTicks > 0 && alarmTicks === 0 ? [{ type: 'codeRedAlarmEnded' }] : [];
  return { state: { ...state, cooldownTicks, alarmTicks }, events };
}
