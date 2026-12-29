import { work } from '../work.mjs'
import { media } from '../paths.ts'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { station } from './tension.mjs'
work('daniel/music')
// The v13 score: the generator's bed for the v13 timeline (music.v12a.mjs, then level.mjs) with the v12 closing music copied
// sample for sample over the new b_close and close blocks. ARCHIVE is the v12 production folder, read only.
const ARCHIVE = process.env.VIDEO_ARCHIVE ?? join(media, '..'), RATE = 48000
const span = url => { const t = JSON.parse(readFileSync(url, 'utf8')), at = id => t.blocks.find(b => b.id === id)
  return [Math.round(at('b_close').start * RATE), Math.round(at('close').end * RATE)] }
const [from, to] = span('../timeline.json'), [oldFrom, oldTo] = span(join(ARCHIVE, 'timeline.json'))
if (to - from !== oldTo - oldFrom) throw Error('closing blocks changed length')
const wav = readFileSync('music.v12a.wav'), old = readFileSync(join(ARCHIVE, 'music/music.wav'))
if (!wav.subarray(20, 36).equals(old.subarray(20, 36))) throw Error('format differs')
const out = Buffer.from(wav), edge = Math.round(.01 * RATE)
for (let i = 0; i < to - from; i++) {
  const w = Math.min(1, i / edge, (to - from - 1 - i) / edge)
  for (const c of [0, 2]) {
    const j = 44 + 4 * (from + i) + c, k = 44 + 4 * (oldFrom + i) + c
    out.writeInt16LE(Math.round(out.readInt16LE(j) * (1 - w) + old.readInt16LE(k) * w), j)
  }
}
let diff = 0
for (let i = edge; i < to - from - edge; i++) if (out.readUInt32LE(44 + 4 * (from + i)) !== old.readUInt32LE(44 + 4 * (oldFrom + i))) diff++
if (diff) throw Error(diff + ' closing samples differ from v12')
// The eruption opens on the game's own volcano song, speeding up through the warning, in place of the score ("a música acelera").
const block = JSON.parse(readFileSync('../timeline.json', 'utf8')).blocks.find(b => b.id === 'erupcao'), SWELL_S = 12.5, FADE_S = .6
const song = station(SWELL_S, RATE, t => Math.min(1, t / 10) ** 2 * (3 - 2 * Math.min(1, t / 10))), first = Math.round(block.start * RATE)
let bed = 0, own = 0
for (let i = 0; i < song.length; i++) { const l = out.readInt16LE(44 + 4 * (first + i)) / 32768; bed += l * l; own += song[i] * song[i] }
const gain = Math.sqrt(bed / own)
for (let i = 0; i < song.length; i++) {
  const w = Math.min(1, i / (FADE_S * RATE), (song.length - 1 - i) / (FADE_S * RATE))
  for (const c of [0, 2]) {
    const j = 44 + 4 * (first + i) + c
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(out.readInt16LE(j) * (1 - w) + song[i] * gain * w * 32767))), j)
  }
}
writeFileSync('music.wav', out)
console.log('closing copied', (to - from) / RATE, 's at', from / RATE)
