import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { RATE as stationRate, stations } from './stations.ts'
import { encode, type Options } from './io.ts'
import type { Timeline } from './timeline.ts'
import { synth, RATE, frame } from './synth.ts'
import { library } from './effects.ts'
import { score } from './score.ts'

export async function music(o: Options, t: Timeline) {
  const audio = synth(t.total)
  const { mix } = audio
  async function save(name: string) {
    const file = name + '.f32'
    writeFileSync(join(o.out, file), mix)
    await encode(o, ['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', file, name + '.wav'])
    mix.fill(0)
  }
  score(t, audio)
  for (let i = 0; i < mix.length; i++) mix[i] *= 0.23
  if (t.music.length) {
    const songs = new Float32Array(Math.ceil(t.total * stationRate))
    stations(t, songs)
    for (const { time, end } of t.music) {
      audio.fade(time)
      for (let i = frame(time); i < frame(end); i++) {
        mix[2 * i] = mix[2 * i + 1] = songs[Math.floor((i * stationRate) / RATE)]
      }
    }
  }
  await save('music')
  const effects = library(audio)
  for (const { kind, time, seconds } of t.cues) {
    audio.until(Math.min(t.total, time + (seconds ?? t.total)))
    effects[kind](time, seconds ?? 1)
  }
  for (let i = 0; i < mix.length; i++) mix[i] *= 0.45
  await save('sfx')
}
