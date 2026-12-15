import type { StationId } from '@calindra-strike/shared';
import { compose } from './compose.ts';
import { MENU_SONG, SONGS } from './songs.ts';
import { renderSong } from './synth.ts';

/** The sample rate the station music is rendered at: the speakers are small and far, so 32 kHz is plenty (tuning value). */
export const STATION_MUSIC_RATE = 32_000;

/** A generated piece: a station's song, or the main menu's. */
export type MusicId = StationId | 'menu';

/** The song a piece is written from. */
export function songOf(id: MusicId) {
  return id === 'menu' ? MENU_SONG : SONGS[id];
}

/** A piece as one loop of samples at `STATION_MUSIC_RATE`. Pure, so the tests and the WAV script share it. */
export function renderMusic(id: MusicId): Float32Array<ArrayBuffer> {
  const song = songOf(id);
  return renderSong(song, compose(song), STATION_MUSIC_RATE);
}
