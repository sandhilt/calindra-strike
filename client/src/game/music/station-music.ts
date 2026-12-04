import type { StationId } from '@calindra-strike/shared';
import { compose } from './compose.ts';
import { SONGS } from './songs.ts';
import { renderSong } from './synth.ts';

/** The sample rate the station music is rendered at: the speakers are small and far, so 32 kHz is plenty (tuning value). */
export const STATION_MUSIC_RATE = 32_000;

/** The station's own song as one loop of samples at `STATION_MUSIC_RATE`. Pure, so the tests and the WAV script share it. */
export function stationMusic(station: StationId): Float32Array<ArrayBuffer> {
  const song = SONGS[station];
  return renderSong(song, compose(song), STATION_MUSIC_RATE);
}
