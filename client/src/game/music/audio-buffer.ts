import { generateMusic } from './generate.ts';
import { STATION_MUSIC_RATE, type MusicId } from './station-music.ts';

/** A piece's generated song as an AudioBuffer of the given context. */
export async function stationMusicBuffer(ctx: BaseAudioContext, id: MusicId): Promise<AudioBuffer> {
  const samples = await generateMusic(id);
  const buffer = ctx.createBuffer(1, samples.length, STATION_MUSIC_RATE);
  buffer.copyToChannel(samples, 0);
  return buffer;
}
