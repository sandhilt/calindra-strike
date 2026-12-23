import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { RATE as stationRate, stations } from './stations.ts'
import { encode, probe, type Options } from './io.ts'
import type { Timeline, Sound } from './timeline.ts'
import { synth, RATE, frame } from './synth.ts'
import { library } from './effects.ts'
import { levelScore } from './level.ts'
import { score } from './score.ts'

// Load the game's actual table without pulling DOM-only Web Audio types into Node tools.
const { AMBIENT_VOICES }: { AMBIENT_VOICES: Record<Sound['kind'], {
  filters: { type: string; hz: number; q?: number }[]
  lfo?: { hz: number; depth: number }
}> } = createRequire(import.meta.url)('../../../client/src/game/audio.ts')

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
  mix.set(levelScore(mix, t))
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
  await ambience(o, t, mix)
  await save('music')
  const effects = library(audio)
  for (const { kind, time, seconds } of t.cues) {
    audio.until(Math.min(t.total, time + (seconds ?? t.total)))
    effects[kind](time, seconds ?? 1)
  }
  for (let i = 0; i < mix.length; i++) mix[i] *= 0.45
  await save('sfx')
}

export function ambientFilters(kind: Sound['kind']) {
  const { filters, lfo } = AMBIENT_VOICES[kind]
  const chain = filters.map(f => f.type + '=f=' + f.hz + (f.type === 'bandpass' ? ':width_type=q:w=' + f.q : ''))
  if (lfo) chain.push('tremolo=f=' + lfo.hz + ':d=' + lfo.depth)
  return chain.join(',')
}

async function ambience(o: Options, t: Timeline, mix: Float32Array) {
  for (const [i, s] of t.sounds.entries()) {
    const { stdout } = await probe(o.ffmpeg, [
      '-v','error','-f','lavfi','-i','anoisesrc=r=48000:c=white:a=0.5:seed=' + (7+i),
      '-t',String(s.seconds),'-af',ambientFilters(s.kind),'-f','f32le','-',
    ], { encoding: 'buffer', maxBuffer: frame(s.seconds + 1) * 4 })
    const samples = new Float32Array(stdout.buffer, stdout.byteOffset, stdout.length / 4)
    mixSound(mix, samples, s)
  }
}

export function mixSound(mix: Float32Array, samples: Float32Array, s: { time: number; label?: string }) {
  const rms = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length)
  if (!(rms > 0)) throw Error('Empty ambient sound')
  const gain = 10 ** ((s.label ? -21 : -31) / 20) / rms
  const start = frame(s.time)
  for (let j = 0; j < samples.length; j++) {
    const k = 2 * (start + j)
    const value = samples[j] * gain * Math.min(1, j / frame(0.2), (samples.length - j) / frame(0.3))
    mix[k] = (s.label ? 0 : mix[k]) + value
    mix[k + 1] = (s.label ? 0 : mix[k + 1]) + value
  }
}
