import { frame, RATE } from './synth.ts'
import type { Timeline } from './timeline.ts'

const RAMP_SECONDS = 0.35
// Three time constants reach about 95% of the new gain.
const slew = 1 - Math.exp(-3 / (RAMP_SECONDS * RATE))

function softLimit(x: number) {
  const a = Math.abs(x)
  return a < 0.6 ? x : Math.sign(x) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35))
}

export function levelScore(samples: Float32Array, t: Timeline) {
  const out = samples.slice()
  const { bedDb, breathDb, maxGainDb } = t.mix
  // These intervals are replaced later and must not influence the surrounding bed.
  for (const span of [...t.music, ...t.sounds.filter(s => s.label)])
    out.fill(0, frame(span.time) * 2, frame(span.end) * 2)

  let gain: number | undefined
  for (const block of t.blocks) {
    const start = frame(block.start) * 2
    const end = Math.min(out.length, frame(block.end) * 2)
    let power = 0, count = 0
    for (let i = start; i < end; i += 2) {
      const left = out[i], right = out[i + 1]
      if (!left && !right) continue
      power += (left * left + right * right) / 2
      count++
    }
    const targetDb = block.breath ? breathDb : bedDb
    const target = count < RATE / 4 ? 1 : 10 ** (Math.min(maxGainDb, targetDb - 10 * Math.log10(power / count)) / 20)
    gain ??= target
    for (let i = start; i < end; i += 2) {
      gain += (target - gain) * slew
      out[i] = softLimit(out[i] * gain)
      out[i + 1] = softLimit(out[i + 1] * gain)
    }
  }
  return out
}
