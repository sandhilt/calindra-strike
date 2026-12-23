import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { RATE, stations } from './stations.ts'
import { encode, type Options } from './io.ts'
import type { Timeline } from './timeline.ts'

export async function music(o: Options, timeline: Timeline) {
  const mix = new Float32Array(Math.round(timeline.total * RATE))
  function note(at: number, seconds: number, hz: number, gain: number, sweep = 0) {
    const start = Math.round(at * RATE)
    for (let i = 0; i < RATE * seconds && i + start < mix.length; i++) {
      const t = i / RATE
      const envelope = Math.min(1, t * 200) * (1 - t / seconds) ** 3
      mix[start+i] += gain * envelope * Math.sin(2 * Math.PI * t * (hz + sweep * t))
    }
  }
  for (const [i, block] of timeline.blocks.entries()) {
    const root = [110, 130.81, 98, 82.41][i % 4]
    for (let beat = 0; block.start + beat / 2 < block.end; beat++) {
      const at = block.start + beat / 2
      note(at, .48, root * [1, 2, 3, 2][beat % 4], .055)
      if (beat % 2 === 0) note(at, .22, 105, .09, -200)
    }
  }
  stations(timeline, mix)
  for (const cue of timeline.cues) {
    if (cue.kind === 'hit') note(cue.time, .32, 220, .18, -350)
    else {
      note(cue.time, .45, 880, .09)
      note(cue.time + .08, .48, 1320, .06)
    }
  }
  writeFileSync(join(o.out, 'score.f32'), mix)
  await encode(o, ['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', 'score.f32', 'music.wav'])
}
