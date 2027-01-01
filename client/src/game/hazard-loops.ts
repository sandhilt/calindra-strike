import type { BarrierBox, BaseHazards, HazardState } from '@calindra-strike/shared';
import { AMBIENT_VOICES, type AmbientLoop, type AmbientVoice } from './audio.ts';
import { SAME_FLOOR_UNITS } from './nearby-loops.ts';
import { boxFloorCentre } from './base/hazard-texts.ts';

/** A hazard's continuous voice: the sprinklers of a fire, the hiss of a leak, the buzz of a loose cable. */
export type HazardVoice = Extract<AmbientVoice, 'sprinkler' | 'leak' | 'hum'>;

export interface HazardSource {
  /** Stable while the hazard runs, so its loop keeps playing and stops only when the hazard ends. */
  readonly id: string;
  readonly voice: HazardVoice;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** At most this many hazard loops play at once, the nearest ones (a tuning value, so a busy base stays clear). */
export const MAX_HAZARD_LOOPS = 2;
/** The duct kinds that leak something a person hears (fire and shock ducts burn or spark instead). */
const LEAKING_DUCT_KINDS: ReadonlySet<string> = new Set(['steam', 'cold', 'rad']);
/** The sources are read this often, in seconds: a hazard starts or stops within a quarter of a second. */
const REFRESH_SECONDS = 0.25;

/** Pure: the sources that a listener hears, within each voice's reach and on its floor, nearest first, at most `limit`. */
export function nearestHazardSources(sources: readonly HazardSource[], listener: { x: number; y: number; z: number }, limit = MAX_HAZARD_LOOPS): HazardSource[] {
  return sources
    .map((source) => ({ source, distance: Math.hypot(source.x - listener.x, source.y - listener.y, source.z - listener.z) }))
    .filter(({ source, distance }) => {
      const voice = AMBIENT_VOICES[source.voice];
      if (distance > voice.audibleUnits) return false;
      return !voice.sameFloor || Math.abs(source.y - listener.y) <= SAME_FLOOR_UNITS;
    })
    .toSorted((a, b) => a.distance - b.distance)
    .slice(0, limit)
    .map(({ source }) => source);
}

/**
 * The continuous hazard sources of one hazard round: a sealed room's sprinklers, whatever leaks (a radioactive spill, a
 * nitrogen room, a steam or cold or radiation duct) and a loose cable.
 * Each source has a stable id, so a loop keeps running while its hazard does.
 */
export function hazardSourcesOf(state: HazardState, places: BaseHazards): HazardSource[] {
  const sources: HazardSource[] = [];
  const at = (id: string, voice: HazardVoice, box: BarrierBox | undefined): void => {
    if (!box) return;
    sources.push({ id, voice, ...boxFloorCentre(box) });
  };
  if (state.short.phase === 'sealed') at(`fire:${state.short.room}`, 'sprinkler', places.rooms[state.short.room]);
  if (state.spill.phase === 'sealed') at(`spill:${state.spill.room}`, 'leak', places.rooms[state.spill.room]);
  if (state.nitrogen.leak) at(`nitrogen:${state.nitrogen.leak.room}`, 'leak', places.nitrogenRooms[state.nitrogen.leak.room]);
  if (state.duct.phase === 'running' && LEAKING_DUCT_KINDS.has(state.duct.kind)) {
    const spot = places.ducts[state.duct.spot];
    if (spot) sources.push({ id: `duct:${state.duct.spot}`, voice: 'leak', x: spot.x, y: spot.y, z: spot.z });
  }
  // A cable the breaker has cut stays loose but no longer sparks, so it goes quiet.
  if (state.shock.phase === 'loose' && !state.shock.cut) {
    const cable = places.cables[state.shock.spot];
    if (cable) sources.push({ id: `cable:${state.shock.spot}`, voice: 'hum', x: cable.at.x, y: cable.at.y, z: cable.at.z });
  }
  return sources;
}

/**
 * Keeps one loop per audible hazard source, as `NearbyLoops` does for the map's sounds. A loop starts when its source
 * comes into the nearest few and stops when the hazard ends or the listener moves away.
 */
export class HazardLoops {
  private readonly loops = new Map<string, AmbientLoop>();
  private sinceRefresh = Infinity;
  private readonly start: (source: HazardSource) => AmbientLoop | undefined;

  constructor(start: (source: HazardSource) => AmbientLoop | undefined) {
    this.start = start;
  }

  update(dt: number, listener: { x: number; y: number; z: number }, sources: readonly HazardSource[]): void {
    this.sinceRefresh += dt;
    if (this.sinceRefresh < REFRESH_SECONDS) return;
    this.sinceRefresh = 0;
    const wanted = nearestHazardSources(sources, listener);
    const wantedIds = new Set(wanted.map((source) => source.id));
    for (const [id, loop] of this.loops) {
      if (wantedIds.has(id)) continue;
      loop.stop();
      this.loops.delete(id);
    }
    for (const source of wanted) {
      if (this.loops.has(source.id)) continue;
      const loop = this.start(source);
      if (loop) this.loops.set(source.id, loop);
    }
  }

  /** Stops every loop. A later `update` starts them again, so the podium uses it too. */
  dispose(): void {
    for (const loop of this.loops.values()) loop.stop();
    this.loops.clear();
  }
}
