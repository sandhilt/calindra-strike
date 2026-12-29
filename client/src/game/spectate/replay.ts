import { RF_ALIVE, RF_DROP, lerpAngle, type GameEvent } from '@calindra-strike/shared';

// Tuning values. Leave room for the death camera and the fall before the shortest normal respawn.
export const REPLAY_BEAT_MS = 800;
export const REPLAY_BEFORE_MS = 3000;
export const REPLAY_AFTER_MS = 400;
export const REPLAY_KEEP_MS = 4000;
const MIN_LIFE_MS = 1000;
const TELEPORT_UNITS = 400;

export interface Snap {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  flags: number;
  w: number;
  lean: number;
}

export function playerSnap(t: number, [, x, y, z, yaw, pitch, flags, w, lean = 0]: readonly number[]): Snap {
  return { t, x, y, z, yaw, pitch, flags, w, lean };
}

function teleported(a: Snap, b: Snap): boolean {
  return Math.hypot(b.x - a.x, b.z - a.z) > TELEPORT_UNITS;
}

export function interpolate(a: Snap, b: Snap | undefined, t: number): Snap {
  if (!b || t <= a.t) return a;
  if (t >= b.t) return b;
  const k = (t - a.t) / Math.max(1, b.t - a.t);
  const nearest = k < 0.5 ? a : b;
  if (!(a.flags & b.flags & RF_ALIVE) || teleported(a, b)) return nearest;
  return {
    t,
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    z: a.z + (b.z - a.z) * k,
    yaw: lerpAngle(a.yaw, b.yaw, k),
    pitch: a.pitch + (b.pitch - a.pitch) * k,
    flags: nearest.flags,
    w: nearest.w,
    lean: a.lean + (b.lean - a.lean) * k,
  };
}

type Frame = { readonly t: number; readonly rows: readonly (readonly number[])[] };
type Shot = { readonly t: number; readonly event: Extract<GameEvent, { k: 'shot' }> };
type Kill = Extract<GameEvent, { k: 'kill' }>;

interface Clip {
  readonly from: number;
  readonly death: number;
  readonly kill: Kill;
  readonly killer: number | null;
  readonly frames: readonly Frame[];
  readonly shots: readonly Shot[];
}

function player(frame: Frame, id: number): Snap | null {
  const row = frame.rows.find(row => row[0] === id);
  return row ? playerSnap(frame.t, row) : null;
}

export function sampleReplay(clip: Clip, id: number, t: number): Snap | null {
  const frames = clip.frames;
  let lo = 0;
  let hi = frames.length;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = player(frames[lo], id);
  if (hi === frames.length) return a && (a.flags & RF_ALIVE) ? a : null;
  const b = player(frames[hi], id);
  // A missing row is a dead player. Use the same halfway switch as the live buffer's zero flags.
  const pose = a ?? b;
  if (!pose) return null;
  const s = interpolate(a ?? { ...pose, t: frames[lo].t, flags: 0 }, b ?? { ...pose, t: frames[hi].t, flags: 0 }, t);
  return s.flags & RF_ALIVE ? s : null;
}

export class ReplayHistory {
  private readonly frames: Frame[] = [];
  private readonly shots: Shot[] = [];

  snapshot(t: number, rows: Frame['rows']): void {
    this.frames.push({ t, rows });
    this.trim(t);
  }

  shot(t: number, event: Shot['event']): void {
    this.shots.push({ t, event });
    this.trim(t);
  }

  private trim(now: number): void {
    const cutoff = now - REPLAY_KEEP_MS;
    while (this.frames.length && this.frames[0].t < cutoff) this.frames.shift();
    while (this.shots.length && this.shots[0].t < cutoff) this.shots.shift();
  }

  cut(death: number, kill: Kill): Clip | null {
    // Keep one frame bracketing the start for interpolation, but never cross a missing life or a drop.
    let first = this.frames.length;
    let next: Snap | null = null;
    while (first > 0) {
      const s = player(this.frames[first - 1], kill.to);
      if (!s || !(s.flags & RF_ALIVE) || s.flags & RF_DROP || (next && teleported(s, next))) break;
      first--;
      next = s;
      if (s.t <= death - REPLAY_BEFORE_MS) break;
    }
    if (!next || death - next.t < MIN_LIFE_MS) return null;
    const from = Math.max(next.t, death - REPLAY_BEFORE_MS);
    const killer = kill.lava || kill.by === kill.to ? null : kill.by;
    return {
      from, death, kill, killer,
      frames: this.frames.slice(first),
      shots: this.shots.filter(s => s.t >= from && s.t <= death).sort((a, b) => a.t - b.t),
    };
  }
}

export type Replay =
  | { kind: 'off' }
  | { kind: 'armed'; clip: Clip; startsAt: number }
  | { kind: 'playing'; clip: Clip; startedAt: number; since: number; time: number };

/** `muted` is the player's "no more replays this match" choice: the death camera stays, no clip plays. */
export function armReplay(clip: Clip | null, now: number, muted = false): Replay {
  return clip && !muted ? { kind: 'armed', clip, startsAt: now + REPLAY_BEAT_MS } : { kind: 'off' };
}

/** Wall time advances the clip independently of clock corrections and render rate. */
export function replayAt(state: Replay, now: number | 'skip'): Replay {
  if (state.kind === 'off') return state;
  if (now === 'skip') return { kind: 'off' };
  const startedAt = state.kind === 'armed' ? state.startsAt : state.startedAt;
  if (now < startedAt) return state;
  const { clip } = state;
  const time = clip.from + (now - startedAt);
  if (time >= clip.death + REPLAY_AFTER_MS) return { kind: 'off' };
  // Events in (since, time] run exactly once, including shots on the first frame.
  const since = state.kind === 'playing' ? state.time : -Infinity;
  return { kind: 'playing', clip, startedAt, since, time };
}

export function showDeathVignette(view: {
  alive: boolean; diedAt: number; spectator: boolean; podium: boolean; watchingRound: boolean; chasingTeammate: boolean;
}): boolean {
  return view.diedAt > 0 && !view.alive && !view.spectator && !view.podium && !view.watchingRound && !view.chasingTeammate;
}
