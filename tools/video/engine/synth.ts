export const RATE = 48000
export const frame = (seconds: number) => Math.round(seconds * RATE)
export const hz = (n: number) => 440 * 2 ** ((n - 69) / 12)
export type Synth = ReturnType<typeof synth>

export function synth(seconds: number) {
  const R = RATE,
    mix = new Float32Array(frame(seconds) * 2)
  let limit = mix.length / 2
  const { sin, exp, PI } = Math,
    tau = 2 * PI
  let seed = 0xca11d2a
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function voice(s: number, d: number, a: number, p: number, rise: number, fn: (time: number) => number) {
    const start = Math.round(s * R),
      len = Math.round(d * R)
    if (start >= limit || len <= 0) return
    for (let i = 0; i < len && start + i < limit; i++) {
      const t = i / R,
        x = Math.min(1, t / rise, (limit - start - i) / 240, (len - i) / Math.min(0.4 * len, 0.24 * R))
      const v = a * x * x * (3 - 2 * x) * fn(t),
        j = 2 * (start + i)
      mix[j] += v * Math.sqrt(1 - p)
      mix[j + 1] += v * Math.sqrt(1 + p)
    }
  }
  function tone(s: number, d: number, f: number, a: number, p = 0, k = 3, b = 0.2, slide = 0, r = 0.004) {
    voice(s, d, a, p, r, (t: number) => {
      const q = tau * (f * t + 0.04 * slide * (1 - exp(-25 * t)))
      return exp(-k * t) * (sin(q) + b * exp(-4 * t) * (sin(2 * q) + 0.45 * sin(3 * q)))
    })
  }
  function air(s: number, d: number, a: number, p: number, l: number, h: number, r = 0.003, k = 0) {
    let u = 0,
      v = 0,
      w = 0
    const fast = 1 - exp((-tau * h) / R),
      slow = 1 - exp((-tau * l) / R)
    voice(s, d, a * Math.sqrt(0.5 / fast), p, r, (t: number) => {
      const z = 2 * rand() - 1
      u += fast * (z - u)
      v += slow * (z - v)
      w += fast * (u - v - w)
      return w * exp(-k * t)
    })
  }
  function bell(s: number, f: number, a: number, p: number, d = 1) {
    for (const [m, g] of [
      [1, 1],
      [2.01, 0.22],
      [3.96, 0.08],
      [5.39, 0.035],
    ])
      tone(s, d, f * m, a * g, p, (3 * Math.sqrt(m)) / d, 0)
  }
  function fade(end: number) {
    for (let i = 0; i < 720 && i < frame(end); i++) {
      const j = 2 * (frame(end) - 1 - i)
      mix[j] *= i / 720
      mix[j + 1] *= i / 720
    }
  }
  function clack(s: number, p: number, a: number) {
    air(s, 0.096, a, p, 440, 5600, 0.002, 36)
    tone(s, 0.115, 162 + rand() * 80, a * 0.52, p, 29, 0.59, 92)
    bell(s + 0.009, 910 + rand() * 330, a * 0.15, -p, 0.165)
  }

  return {
    mix,
    rand,
    tone,
    bell,
    air,
    voice,
    fade,
    clack,
    until(end: number) {
      limit = frame(end)
    },
  }
}
