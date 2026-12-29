// The Forja: Vulcão station as the game plays it in an eruption: the song at tempoRateOf(tension) with the riser on its beat.
// node tension.mjs <dir> writes rest.wav and full.wav (20 s each) to compare.
import { writeFileSync } from 'node:fs'
import { renderMusic, songOf, STATION_MUSIC_RATE } from '../../../../client/src/game/music/station-music.ts'
import { renderRiser, riserGainOf, tempoRateOf } from '../../../../client/src/game/music/eruption-music.ts'

export function station(seconds, rate, tensionAt) {
  const song = renderMusic('forja-vulcao'), bpm = songOf('forja-vulcao').bpm
  const riser = renderRiser({ sampleRate: STATION_MUSIC_RATE, lengthSamples: song.length, bpm, seed: 1971 })
  const out = new Float32Array(Math.round(seconds * rate))
  const at = (x, p) => { const i = Math.floor(p) % x.length, f = p - Math.floor(p); return x[i] * (1 - f) + x[(i + 1) % x.length] * f }
  for (let i = 0, p = 0; i < out.length; i++) {
    const k = tensionAt(i / rate)
    out[i] = at(song, p) + at(riser, p) * riserGainOf(k)
    p += tempoRateOf(k) * STATION_MUSIC_RATE / rate
  }
  return out
}

export function wavOf(mono, rate) {
  const wav = Buffer.alloc(44 + 2 * mono.length)
  wav.write('RIFF'); wav.write('WAVEfmt ', 8); wav.write('data', 36)
  for (const [i, v] of [[4, wav.length - 8], [16, 16], [24, rate], [28, 2 * rate], [40, 2 * mono.length]]) wav.writeUInt32LE(v, i)
  for (const [i, v] of [[20, 1], [22, 1], [32, 2], [34, 16]]) wav.writeUInt16LE(v, i)
  for (let i = 0; i < mono.length; i++) wav.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(mono[i] * 32767))), 44 + 2 * i)
  return wav
}

if (import.meta.main) {
  const dir = process.argv[2], rate = 48000, bpm = songOf('forja-vulcao').bpm
  writeFileSync(dir + '/rest.wav', wavOf(station(20, rate, () => 0), rate))
  writeFileSync(dir + '/full.wav', wavOf(station(20, rate, () => 1), rate))
  console.log({ bpm, full: bpm * tempoRateOf(1), songRate: STATION_MUSIC_RATE, riser: riserGainOf(1) })
}
