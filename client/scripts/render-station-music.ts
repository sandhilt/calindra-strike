// Renders every station's song and the main menu's to WAV files, to listen to them outside the game:
//   node client/scripts/render-station-music.ts [outDir]
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { compose } from '../src/game/music/compose.ts';
import { renderSong } from '../src/game/music/synth.ts';
import { MENU_SONG, SONGS } from '../src/game/music/songs.ts';
import { STATION_MUSIC_RATE } from '../src/game/music/station-music.ts';

function wav(samples: Float32Array, rate: number): Buffer {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

const out = process.argv[2] ?? 'station-music';
mkdirSync(out, { recursive: true });
for (const [station, song] of [...Object.entries(SONGS), ['menu', MENU_SONG] as const]) {
  const started = performance.now();
  const samples = renderSong(song, compose(song), STATION_MUSIC_RATE);
  writeFileSync(join(out, `${station}.wav`), wav(samples, STATION_MUSIC_RATE));
  console.log(`${station}: ${(samples.length / STATION_MUSIC_RATE).toFixed(1)} s rendered in ${Math.round(performance.now() - started)} ms`);
}
