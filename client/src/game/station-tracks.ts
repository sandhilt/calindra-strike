import type { StationId } from '@calindra-strike/shared';
import { SONGS } from './music/songs.ts';

export const STATION_TRACKS: Record<StationId, { src: string }> = {
  base: { src: '/music/base.ogg' },
  servidores: { src: '/music/servidores.ogg' },
  forja: { src: '/music/forja.ogg' },
  escritorio: { src: '/music/escritorio.ogg' },
  shopping: { src: '/music/shopping.ogg' },
  'shopping-natal': { src: '/music/shopping-natal.ogg' },
  'forja-vulcao': { src: '/music/forja-vulcao.ogg' },
};

export const SPEAKER_AUDIBLE_UNITS = 420;

export function trackOffsetSeconds(nowMs: number, durationSeconds: number): number {
  const offset = (nowMs / 1000) % durationSeconds;
  return offset < 0 ? offset + durationSeconds : offset;
}

type TrackState<Buffer> =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; buffer: Buffer }
  | { kind: 'silent' };

/**
 * Each station's music for the page session: the operator's track when `client/public/music/<station>.ogg` exists, else the
 * station's own generated song (`SONGS`), else silence. Loaded once per station.
 */
export class StationTracks<Buffer> {
  private readonly states = new Map<StationId, TrackState<Buffer>>();
  /** The stations whose track is their generated song, so their tempo is known (`bpmOf`). */
  private readonly generated = new Set<StationId>();
  private readonly fetchTrack: (src: string) => Promise<Pick<Response, 'ok' | 'arrayBuffer'>>;

  constructor(fetchTrack: StationTracks<Buffer>['fetchTrack']) {
    this.fetchTrack = fetchTrack;
  }

  get(station: StationId): TrackState<Buffer> {
    return this.states.get(station) ?? { kind: 'idle' };
  }

  /** The tempo of the station's song when it plays its generated song, or null for an operator's track (its tempo is unknown). */
  bpmOf(station: StationId): number | null {
    return this.generated.has(station) ? SONGS[station].bpm : null;
  }

  async load(station: StationId, decode: (data: ArrayBuffer) => Promise<Buffer>, generate?: (station: StationId) => Promise<Buffer>): Promise<void> {
    if (this.get(station).kind !== 'idle') return;
    this.states.set(station, { kind: 'loading' });
    try {
      const response = await this.fetchTrack(STATION_TRACKS[station].src);
      if (response.ok) {
        const buffer = await decode(await response.arrayBuffer());
        this.states.set(station, { kind: 'ready', buffer });
        return;
      }
    } catch {
      // A missing or unreadable optional asset falls back to the generated song.
    }
    if (generate) {
      try {
        this.states.set(station, { kind: 'ready', buffer: await generate(station) });
        this.generated.add(station);
        return;
      } catch {
        // No worker or no audio: the station stays silent for this page session.
      }
    }
    this.states.set(station, { kind: 'silent' });
  }
}
