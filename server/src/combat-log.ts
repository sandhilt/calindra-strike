/**
 * Structured combat log (COMBAT_LOG=1): one `combat {json}` line per spawn, landing, shot, protection end, hit and kill,
 * to find out how long spawn protection really lasts and who ends it. Pure: `Game` feeds it plain data and a sink,
 * and it never reads the clock, so it changes nothing about the match.
 */

export type ProtectEndReason = 'expired' | 'shot';

export interface CombatWho {
  id: number;
  name: string;
  bot: boolean;
}

export interface CombatContext {
  tick: number;
  mode: string;
  map: string;
}

type Pos = [number, number, number];

/** The part of a player's state the log compares around one command. */
export interface CommandView {
  dropping: boolean;
  protect: number;
}

export interface CommandOutcome {
  landed: boolean;
  /** Set when the command took a protection of more than zero down to zero. */
  protectEnd: ProtectEndReason | null;
  /** The shot zeroed a protection that was running (or armed by this very command's landing). */
  cancelledProtect: boolean;
}

/**
 * Landing and protection end from the state before and after one applyCmd. A landing arms protect (90) and a shot in
 * the same command zeroes it at once, so before is 0 and after is 0 yet protection did end, by the shot.
 */
export function classifyCommand(before: CommandView, after: CommandView, shot: boolean): CommandOutcome {
  const landed = before.dropping && !after.dropping;
  const ran = before.protect > 0 || landed;
  const ended = ran && after.protect === 0;
  return {
    landed,
    protectEnd: ended ? (shot ? 'shot' : 'expired') : null,
    cancelledProtect: shot && ended,
  };
}

/** The player a bot was aiming at when it pulled the trigger, as the server saw it at that moment. */
export interface ShotTarget {
  id: number;
  protect: number;
  inCab: boolean;
}

/** What the victim looked like when it was hit, read by `Game` at the moment of the hit. */
export interface VictimView {
  protect: number;
  inCab: boolean;
}

/** Deaths with no killer: the world did it, so the kill line has `by: null` (and `dmg` 0, there is no damage event). */
export const ENVIRONMENT_CAUSES = ['lava', 'bounds', 'base'] as const;

export interface HitFacts {
  by: CombatWho;
  to: CombatWho;
  dmg: number;
  hp: number;
  weapon: string;
  victim: VictimView;
}

interface Track {
  spawnTick: number;
  landTick: number | null;
  protectEndTick: number | null;
  protectEndReason: ProtectEndReason | null;
  /** RF_PROTECT (spawn protection or lift cab) and the cab part of the last snapshot sent about this player. */
  snapProtect: boolean | null;
  snapInCab: boolean | null;
}

export type KillFacts = Omit<HitFacts, 'by'> & { by: CombatWho | null; headshot: boolean; cause: string };

const round1 = (n: number): number => Math.round(n * 10) / 10;

export class CombatLog {
  private readonly tracks = new Map<number, Track>();
  private readonly sink: (line: string) => void;
  private readonly context: () => CombatContext;

  constructor(sink: (line: string) => void, context: () => CombatContext) {
    this.sink = sink;
    this.context = context;
  }

  private write(event: string, body: Record<string, unknown>): void {
    const { tick, mode, map } = this.context();
    this.sink(`combat ${JSON.stringify({ ev: event, t: tick, mode, map, ...body })}`);
  }

  private since(from: number | null): number | null {
    return from === null ? null : this.context().tick - from;
  }

  private ident(who: CombatWho): { id: number; name: string; bot: boolean } {
    return { id: who.id, name: who.name, bot: who.bot };
  }

  /** A (re)spawn. It also stands for respawns: every life starts with one of these lines. */
  spawn(who: CombatWho, pos: Pos): void {
    this.tracks.set(who.id, {
      spawnTick: this.context().tick,
      landTick: null,
      protectEndTick: null,
      protectEndReason: null,
      snapProtect: null,
      snapInCab: null,
    });
    this.write('spawn', { ...this.ident(who), pos: pos.map(round1) });
  }

  /** One applied command, with the state around it and the weapon tag when it shot. */
  command(who: CombatWho, before: CommandView, after: CommandView, pos: Pos, shotWeapon: string | null, target: ShotTarget | null = null): void {
    const track = this.tracks.get(who.id);
    if (!track) return;
    const out = classifyCommand(before, after, shotWeapon !== null);
    const tick = this.context().tick;
    if (out.landed) {
      track.landTick = tick;
      track.protectEndTick = null;
      track.protectEndReason = null;
      this.write('land', {
        ...this.ident(who), pos: pos.map(round1), sinceSpawn: tick - track.spawnTick, protect: after.protect,
      });
    }
    if (shotWeapon !== null) {
      this.write('shot', {
        ...this.ident(who), weapon: shotWeapon, protectBefore: before.protect,
        sinceLand: this.since(track.landTick), cancelledProtect: out.cancelledProtect, target,
      });
    }
    if (out.protectEnd) {
      track.protectEndTick = tick;
      track.protectEndReason = out.protectEnd;
      this.write('protectEnd', { ...this.ident(who), reason: out.protectEnd, sinceLand: this.since(track.landTick) });
    }
  }

  /** Drops what the log remembers of a player who left, so a long match with churn does not grow it. */
  forget(id: number): void {
    this.tracks.delete(id);
  }

  /** Players the log is tracking (for tests). */
  get tracked(): number {
    return this.tracks.size;
  }

  /** The protection flag and cab state a snapshot carried for this player, the value other clients drew. */
  snapshotSent(id: number, protectFlag: boolean, inCab: boolean): void {
    const track = this.tracks.get(id);
    if (!track) return;
    track.snapProtect = protectFlag;
    track.snapInCab = inCab;
  }

  private victimFields(to: CombatWho, v: VictimView): Record<string, unknown> {
    const track = this.tracks.get(to.id);
    return {
      victimProtect: v.protect,
      victimInCab: v.inCab,
      victimSnapProtect: track?.snapProtect ?? null,
      victimSnapInCab: track?.snapInCab ?? null,
      victimTicksSinceLand: this.since(track?.landTick ?? null),
      victimTicksSinceProtectEnd: this.since(track?.protectEndTick ?? null),
      victimProtectEndReason: track?.protectEndReason ?? null,
    };
  }

  hit(f: HitFacts): void {
    this.write('hit', {
      by: this.ident(f.by), to: this.ident(f.to), dmg: f.dmg, hp: f.hp, weapon: f.weapon,
      ...this.victimFields(f.to, f.victim),
    });
  }

  kill(f: KillFacts): void {
    this.write('kill', {
      by: f.by && this.ident(f.by), to: this.ident(f.to), dmg: f.dmg, hp: f.hp, weapon: f.weapon,
      headshot: f.headshot, cause: f.cause, ...this.victimFields(f.to, f.victim),
    });
  }
}
