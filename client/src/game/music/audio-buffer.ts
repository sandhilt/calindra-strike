import type { StationId } from '@calindra-strike/shared';
import { generateStationMusic } from './generate.ts';
import { STATION_MUSIC_RATE } from './station-music.ts';

/** The station's generated song as an AudioBuffer of the given context. */
export async function stationMusicBuffer(ctx: BaseAudioContext, station: StationId): Promise<AudioBuffer> {
  const samples = await generateStationMusic(station);
  const buffer = ctx.createBuffer(1, samples.length, STATION_MUSIC_RATE);
  buffer.copyToChannel(samples, 0);
  return buffer;
}
