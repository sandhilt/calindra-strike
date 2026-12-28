import { library } from './effects.ts'
import { frame, hz, RATE, type Synth } from './synth.ts'
import type { Timeline } from './timeline.ts'

export type Theme =
  | 'keys'
  | 'drive'
  | 'toy'
  | 'snow'
  | 'tick'
  | 'heavy'
  | 'heavyRush'
  | 'heavyMetal'
  | 'heavySurge'
  | 'heavyLow'
  | 'chip'
  | 'pad'
  | 'build'
  | 'sky'
  | 'ctf'
  | 'almoco'
  | 'defuse'
  | 'bf'
  | 'fix'
  | 'telas'
  | 'carrapeta'
  | 'lms'
  | 'gincana'
  | 'cover'
  | 'reveal'
  | 'anthem'
  | 'anthemBed'
  | 'arsenal'
  | 'fx'
  | 'jam'
  | 'end'
  | 'silent'

export function score({ blocks: script, cues }: Timeline, synth: Synth) {
  const blocks: Timeline['blocks'] = []
  for (const b of script) {
    if (!b.breath) blocks.push({ ...b, start: blocks.at(-1)?.end ?? 0 })
  }
  const { mix, voice, tone, air, rand, bell, clack, fade, until } = synth
  const { sin, exp, PI } = Math,
    tau = 2 * PI
  const chords: Record<string, number[]> = {
    d: [38, 53, 57, 60, 64],
    b: [34, 53, 57, 62, 65],
    g: [31, 53, 58, 62, 69],
    a: [33, 52, 55, 57, 61],
    f: [29, 52, 57, 60, 65],
    c: [36, 52, 55, 58, 62],
    x: [38, 50, 57, 62, 65],
  }
  const phrase = [69, 72, 74, 77, 76, 72],
    answer = [69, 67, 65, 64, 62]
  function hook(s: number, notes: number[], g = 1) {
    notes.forEach((n, i) => {
      const t = s + [0, 0.375, 0.5, 0.875, 1.25, 1.75][i]
      tone(t, 0.52, hz(n), 0.14 * g, -0.18, 4)
      tone(t + 0.375, 0.45, hz(n) * 1.003, 0.047 * g, 0.56, 5)
    })
  }
  function kick(t: number, a: number) {
    tone(t, 0.39, 51, a, 0, 9, 0.24, 113)
  }
  function snap(t: number, a: number) {
    tone(t, 0.16, 181, a * 0.53, -0.09, 21, 0.32, 49)
    air(t, 0.21, a, 0.13, 650, 4700, 0.003, 14)
  }
  function part(s: number, end: number, seq: string, style: string) {
    for (let j = 0; s < end; s += 2, j++) {
      const [root, ...keys] = chords[seq[j % seq.length]]
      const span = Math.min(2, end - s)
      if (style === 'pad') {
        for (const [i, n] of [root, ...keys].entries())
          for (const p of [-0.7, 0.7])
            tone(s, span + 1.6, hz(n) * (1 + p * 0.004), i ? 0.046 : 0.09, p, 0.18, 0.14, 0, 1.1)
        bell(s + 0.45, hz(keys[j % 4] + 12), 0.068, j % 2 ? 0.5 : -0.5, 3)
        continue
      }
      const light = style === 'toy',
        chip = style === 'chip',
        sparse = style === 'tick'
      const kicks = light || sparse ? [0, 10] : style === 'drive' ? [0, 4, 8, 12] : [0, 6, 8, 14]
      for (let i = 0; i < 8 * span; i++) {
        const t = s + i / 8,
          n = keys[[0, 2, 1, 3, 2, 1, 3, 0][((i >> 1) + (j % 2)) % 8]]
        const p = i % 4 ? 0.48 : -0.48
        if (kicks.includes(i)) {
          kick(t, light || sparse ? 0.23 : 0.48)
          tone(t, 0.36, hz(root + (i === 6 ? 12 : 0)), 0.24, 0, 2, 0.32)
        }
        if (chip) {
          if (i % 8 !== 7)
            voice(
              t,
              0.105,
              0.107,
              p,
              0.002,
              (u) => Math.tanh(3 * sin(tau * hz(n + (i % 2 ? 12 : 0)) * u)) * exp(-11 * u),
            )
        } else if (light || sparse) {
          if (i % 2 === 0)
            tone(
              t + (light && i % 4 ? 0.04 : 0),
              0.21,
              hz(n + (light ? 12 : 0)),
              light ? 0.13 : 0.072,
              p,
              10,
              0.45,
              light ? 65 : 0,
            )
        } else if ([0, 6, 11].includes(i)) {
          keys.forEach((v, k) => tone(t + k * 0.009, 0.55, hz(v), 0.075, (k - 1.5) * 0.35, 3, 0.27))
        }
        if (!light && !sparse && i % 8 === 4) snap(t, 0.25)
        if (!sparse && i % 2 === 0) air(t, 0.105, 0.1, p, 4600, 10500, 0.002, 16)
        if (style === 'snow' && i % 2 === 0) bell(t, 2900 + rand() * 900, 0.029, p, 0.18)
      }
      if (span === 2 && !chip && !sparse && j % 4 < 2) hook(s, j % 4 ? answer : phrase)
    }
  }
  function rise(t: number, d: number, a: number) {
    if (d <= 0) return
    for (const p of [-0.68, 0.68]) air(t, d, a, p, 380, 6400, d * 0.84)
    voice(t, d, a * 0.35, 0, d * 0.85, (u) => sin(tau * (100 * u + (310 * u * u) / d)))
  }
  function impact(t: number) {
    kick(t, 0.58)
    air(t, 0.84, 0.31, 0.18, 2600, 11200, 0.002, 4)
    tone(t, 0.78, 79, 0.21, 0, 5, 0.45, 150)
  }
  function clap(t: number, g: number) {
    for (const p of [-0.6, 0, 0.6]) air(t + 0.016 * (p + 1), 0.2, 0.24 * g, p, 730, 4400, 0.002, 19)
  }
  function reed(t: number, n: number, d: number, a: number, p: number, drive: number) {
    voice(t, d, a, p, 0.024, (u) => {
      const q = tau * hz(n) * u + 0.12 * sin(32 * u)
      return Math.tanh(drive * (sin(q) + 0.46 * sin(2 * q) + 0.26 * sin(3 * q))) * exp(-1.7 * u)
    })
  }
  // Sixteenth-note grids. Each variation can restart on a cue between bars.
  const modes: Record<string, [number, number, number[]]> = {
    ctf: [152, 41, [0, -2, -5, -7]],
    almoco: [108, 36, [0, 5, 2, -5]],
    bf: [196, 28, [0, 1]],
    fix: [96, 28, [0, 5, 7, 0]],
    telas: [112, 28, [0, 3, 5, 1]],
    gincana: [128, 31, [0, 5, 7, 0]],
  }
  const reveals = new Set(['ctf', 'almoco', 'defuse', 'carrapeta', 'lms', 'gincana'])
  function theme(id: string, start: number, end: number, origin: number, variant = false) {
    const [bpm, key, changes] = modes[id],
      step = 15 / bpm / (variant ? 2 : 1)
    for (let k = 0; start + k * step < end; k++) {
      const t = start + k * step,
        i = k % 16,
        j = k >> 4,
        r = key + changes[j % changes.length]
      const g = t - origin < 6 || id === 'bf' ? 1 : variant ? 0.88 : 0.59
      const p = i % 4 ? 0.54 : -0.54,
        on = (...beats: number[]) => beats.includes(i)
      const bass = (n = 0, d = 0.31, b = 0.28) => tone(t, d, hz(r + n), 0.29 * g, 0, 2, b)
      const hat = () => air(t, 0.085, 0.12 * g, p, 4500, 11200, 0.001, 21)
      if (id === 'ctf') {
        if (on(0, 3, 6, 10, 12)) kick(t, 0.49 * g)
        if (on(0, 3, 7, 10, 13, 15)) bass(on(7, 15) ? 12 : 0, step * 1.65, 0.7)
        if (on(4, 12)) snap(t, 0.33 * g)
        if (i % 2 || on(6, 14)) hat()
        if (on(0, 2, 5, 9, 11, 14)) {
          const f = hz(r + 36 + [0, 7, 3, 10][(i + j) % 4])
          voice(t, 0.115, 0.115 * g, p, 0.003, (u) => Math.tanh(4 * sin(tau * f * u)) * exp(-13 * u))
        }
      } else if (id === 'almoco') {
        if (i % 4 === 0) {
          tone(t, 0.38, i % 8 ? 66 : 91, (i % 8 ? 0.52 : 0.34) * g, 0, 8, 0.31, 47)
          bass(i % 8 ? 0 : 7, 3 * step)
        }
        if (on(0, 2, 3, 5, 7, 8, 10, 13, 14)) {
          air(t, 0.07, 0.22 * g, -0.38, 1500, 8200, 0.002, 40)
          tone(t, 0.085, 382, 0.16 * g, -0.38, 34, 0.5, 140)
        }
        if (on(0, 3, 6, 10, 12)) bell(t, on(3, 10) ? 810 : 540, 0.14 * g, 0.63, 0.18)
        if (on(1, 4, 7, 9, 12, 15)) tone(t, 0.24, hz(r + 24 + [4, 7, 9, 12][(i + j) % 4]), 0.16 * g, -0.21, 13, 0.8, 35)
      } else if (id === 'gincana') {
        if (on(0, 2, 8, 10)) {
          kick(t, 0.53 * g)
          bass(i % 8 ? 7 : 0, 0.23, 0.52)
          air(t, 0.29, 0.44 * g, 0, 80, 560, 0.005, 11)
        }
        if (on(4, 12, 15)) clap(t, g)
        if (on(0, 3, 8, 10, 12))
          for (const det of [-0.09, 0, 0.09])
            reed(
              t,
              r + 24 + (i < 8 ? (i ? 7 : 0) : i === 12 ? 0 : 5) + det,
              0.26,
              0.063 * g,
              (i < 8 ? -0.52 : 0.52) + det,
              1.7,
            )
      } else {
        const calm = id === 'fix',
          clicks = id === 'telas'
        if (i % (calm ? 4 : 2) === 0 || id === 'bf') {
          hat()
          tone(t, 0.118, hz(r + 24 + (i % 4 ? 7 : 0)), 0.145 * g, p, 19, 0.38)
          if (clicks) clack(t, p, 0.14)
        }
        if (on(0, 6, 8, 14)) {
          kick(t, (calm || clicks ? 0.28 : 0.49) * g)
          bass(0, 0.65, 0.09)
        }
        if (on(0, 2, 10, 12)) {
          const f = hz(r + 36 + (i % 4 ? (calm ? 4 : 1) : 0))
          if (calm || clicks) bell(t, f * 2, 0.13 * g, p, calm ? 0.8 : 0.21)
          else tone(t, 0.22, f, 0.135 * g, p, 5, 0.72, -22)
        }
        if (id === 'bf' && i % 4 === 2) snap(t, 0.36)
      }
    }
  }
  // BPM, pedal, extra drum strokes, point where the pulse doubles.
  type Pattern = [bpm: number, key: number] | [bpm: number, key: number, fills: number[], double: number]
  const patterns: Partial<Record<Theme, Pattern>> = {
    defuse: [96, 28, [], 0.62],
    lms: [112, 33, [3, 11, 14], 0.26],
    arsenal: [60, 30, [], 0.66],
    heavy: [92, 31, [6, 14], 0.55],
    heavyRush: [116, 34, [3, 10], 0.4],
    heavyMetal: [100, 29, [6, 7, 14], 0.48],
    heavySurge: [108, 28, [3, 6, 11, 15], 0.2],
    heavyLow: [88, 33, [], 0.8],
    jam: [120, 32, [3, 7, 10], 0.32],
    carrapeta: [123, 34],
    fx: [120, 30],
    sky: [92, 31],
    build: [120, 33],
  }

  function pulse(t: number, n: number, d: number, a: number) {
    const f = hz(n)
    voice(t, d, a, 0, 0.012, (u) => {
      const q = tau * f * u + 0.12 * sin(32 * u)
      const grit = Math.tanh(2.6 * (sin(5 * q) + 0.48 * sin(8 * q) + 0.28 * sin(11 * q)))
      return (0.54 * sin(q) + 0.63 * grit) * exp(-1.7 * u)
    })
  }
  function skin(t: number, a: number, p: number) {
    tone(t, 0.31, 222, a * 0.67, p, 9, 0.35, 74, 0.002)
    air(t, 0.082, a * 2, p, 1900, 4300, 0.001, 38)
  }
  function strike(t: number, a: number) {
    kick(t, a * 0.54)
    skin(t + 0.006, a, 0)
  }
  function brass(t: number, d: number, f: number, a: number, p: number) {
    const h = Math.ceil(320 / f)
    voice(t, d, a, p, 0.045, (u) => {
      const q = tau * f * u + 0.35 * sin(18 * u)
      const buzz = sin(h * q) + 0.58 * sin((h + 1) * q) + 0.34 * sin((2 * h + 1) * q)
      return (0.55 * sin(q) + Math.tanh(1.6 * buzz)) * exp(-0.44 * u)
    })
  }
  function pressure(id: Theme, pattern: Pattern, s: number, e: number, hunt = false) {
    const [bpm, key, fills, double] = pattern
    const step = 15 / bpm,
      guns = id === 'arsenal',
      timer = id === 'defuse'
    for (let k = 0; s + k * step < e; k++) {
      const t = s + k * step,
        i = k % 16,
        bar = k >> 4,
        x = (t - s) / (e - s),
        p = k % 4 < 2 ? -0.6 : 0.6
      const tick = (level: number) => {
        const a = level * 1.85
        air(t, 0.064, a, p, 5200, 13500, 0.001, 30)
        tone(t, 0.048, i % 4 ? 6890 : 4830, a * 0.29, -p, 52, 0)
      }
      if (hunt) {
        if (e - t < 0.45) break
        if (!i) {
          for (const side of [-0.82, 0.82]) {
            tone(t, Math.min(3.5, e - t - 0.4), hz(key + 19) * (0.998 + side * 0.006), 0.065, side, 0.28, 0.1, 0, 0.88)
            tone(t, Math.min(2, e - t - 0.4), 4620 + side * 5, 0.008, side, 0.55, 0, -60, 0.65)
          }
          strike(t, 0.42)
          pulse(t, key, 0.42, 0.32)
          brass(t, 1.8, hz(key + 19), 0.14, 0.3)
          tone(t + 0.39, 0.45, 85, 0.09, 0.7, 7, 0.1, 30)
        }
        if (x > 0.38 && i % (x > 0.83 ? 2 : 4) === 0) pulse(t, key, 0.17, 0.21 * x)
        if (i === 10) tick(0.12)
        continue
      }
      if (fills && double !== undefined) {
        const g = (id === 'heavyLow' ? 0.68 : 1) * (timer ? 0.45 + 0.7 * x : 0.86 + 0.24 * x)
        const stomp = i % 4 === 0 && (!timer || x > 0.29 || !i)
        if (stomp) {
          strike(t, 0.54 * g)
          tone(t + 0.018, 0.5, guns ? 96 : 77, 0.19 * g, 0, 7, 0.32, 67)
          if (guns) clack(t, 0.34, 0.36)
        }
        if (fills.includes(i) && x > 0.18) {
          tone(t, 0.32, i % 2 ? 114 : 89, 0.19 * g, p, 10, 0.45, 52)
          skin(t, 0.34 * g, p)
        }
        if (i % 2 === 0 || x > double) {
          const a = i % 2 ? 0.14 : i % 4 ? 0.29 : 0.23
          pulse(t + (stomp ? 0.048 : 0), key, step * (i % 2 || x > double ? 0.81 : 1.38), a * g)
        }
        if (i % (x > double ? 1 : 2) === 0) tick((i % 4 ? 0.16 : 0.3) * g)
        if ((id === 'heavyMetal' && fills.includes(i)) || (id === 'heavyRush' && i === 15)) tick(0.48)
        if ((i === 8 || (!i && id === 'heavySurge')) && (x > 0.2 || id === 'jam')) {
          for (const side of [-0.7, 0.7])
            brass(t, step * 8, hz(key + (side < 0 ? 12 : bar % 2 ? 15 : 19)) * (1 + side * 0.005), 0.135 * g, side)
        }
        continue
      }
      // Leave the last two subdivisions empty before alternate downbeats.
      const lift = x > (id === 'build' ? 0.33 : 0.7),
        stop = bar % 2 === 1 || id === 'fx'
      if (stop && i >= 14) continue
      const g = (id === 'sky' ? 0.72 : id === 'fx' ? 0.84 : 1) * (lift ? 1.12 : 0.92)
      const root = key + (lift ? [3, 5, 7, 7][bar % 4] : 0)
      if (!i) {
        for (const side of [-0.74, 0.74]) {
          const n = root + (side < 0 ? 12 : lift ? 19 : 7)
          brass(t, step * 12, hz(n) * (1 + side * 0.006), 0.19 * g, side)
          if (lift) tone(t, step * 12, hz(root + 16), 0.065 * g, side, 0.42, 0.16, 0, 0.43)
          else air(t, step * 10, 0.064, side, 4900, 11500, step * 5)
        }
      }
      if ([0, 6, 8].includes(i) || (!stop && i === 14)) {
        strike(t, 0.61 * g)
        pulse(t + 0.048, root, step * (i === 0 ? 3.35 : 1.48), 0.37 * g)
      }
      if (i === 4 || i === 12) {
        tone(t, 0.34, 220, 0.34 * g, 0, 11, 0.28, 75)
        for (const side of [-0.65, 0.65]) air(t + 0.009 * (1 + side), 0.23, 0.54 * g, side, 4100, 13200, 0.002, 15)
      }
      if ((lift && i % 2) || i === 10) tick(0.22 * g)
      if (id === 'fx' && i === 11) tick(0.36)
    }
  }
  function finishPressure(s: number, e: number, gain: number) {
    // Second-order Butterworth high-pass, reset at each cut.
    const k = Math.tan((PI * 66) / RATE),
      a = 1 / (1 + Math.SQRT2 * k + k * k)
    for (let c = 0; c < 2; c++) {
      let z1 = 0,
        z2 = 0
      for (let j = 2 * frame(s) + c; j < 2 * frame(e); j += 2) {
        const v = mix[j] * a,
          y = v + z1
        z1 = z2 - 2 * v + 2 * (1 - k * k) * a * y
        z2 = v - (1 - Math.SQRT2 * k + k * k) * a * y
        mix[j] = 2 * Math.tanh((gain * y) / 2)
      }
    }
    fade(e)
  }
  // The opening theme: electro rock in A minor at 150 BPM. 'anthem' plays Am F C G in eight step chords with the
  // full lead and a fill on E. 'anthemBed' sits under a voice: a chord lasts a bar and the lead only answers.
  const lead = [[[0, 69, 3], [3, 72, 2], [6, 74, 2], [8, 77, 3], [11, 76, 2], [14, 72, 2]],
    [[0, 72, 3], [3, 76, 2], [6, 79, 2], [8, 74, 3], [11, 71, 2], [14, 74, 2]]]
  const opening: [root: number, chord: number[]][] = [[33, [12, 15, 19]], [29, [16, 19, 24]], [36, [12, 16, 19]], [31, [16, 19, 24]]]
  function bass(t: number, n: number, d: number, a: number) {
    voice(t, d, a, 0, 0.004, (u) => {
      const q = tau * hz(n) * u
      return Math.tanh(1.5 * (sin(q) + 0.45 * sin(2 * q) + 0.22 * sin(3 * q))) * exp((-2.5 * u) / d)
    })
  }
  function saw(t: number, d: number, n: number, a: number, p: number, drive: number, soft: number) {
    voice(t, d, a, p, 0.005, (u) => {
      let x = 0
      for (const detune of [0.997, 1.003])
        for (let h = 1; h <= 4; h++) x += sin(tau * hz(n) * detune * h * u) / h ** soft
      return Math.tanh(drive * x * 0.6) * exp((-1.9 * u) / d)
    })
  }
  function anthem(s: number, e: number, voiced: boolean) {
    const step = 0.1,
      per = voiced ? 16 : 8
    for (let k = 0; s + k * step < e - 0.01; k++) {
      const t = s + k * step,
        i = k % 16,
        bar = k >> 4,
        turn = !voiced && k >= 32 && k < 40
      const [r, chord] = turn ? [28, [16, 19, 24]] as const : opening[Math.floor(k / per) % 4]
      const fill = turn ? k - 32 : voiced && bar % 4 === 3 && i >= 12 ? i - 8 : -1
      if ((bar % 4 === 3 ? [0, 6, 8, 12, 14, 15] : [0, 6, 8, 14]).includes(i) && fill < 4) {
        kick(t, 0.68)
        tone(t, 0.1, 1400, 0.022, 0, 90, 0)
      }
      if ((i === 4 || i === 12) && fill < 0) {
        snap(t, 0.42)
        clap(t, 0.38)
      }
      if (bar % 2 && i === 15 && fill < 0) snap(t, 0.16)
      if (fill >= 4) {
        tone(t, 0.2, [180, 150, 120, 95][fill - 4] ?? 95, 0.34, (fill - 5.5) * 0.3, 12, 0.35, 50)
        snap(t, 0.16 + 0.07 * (fill - 4))
      }
      if (i % 4 === 2 && fill < 4) air(t, 0.12, 0.14, 0.3, 4500, 9500, 0.001, 16)
      if (i % 2 && fill < 4) air(t, 0.05, 0.075, -0.35, 5000, 9000, 0.001, 40)
      if ([0, 2, 3, 6, 8, 10, 12, 14].includes(i) && fill < 4) {
        const d = [0, 6, 8, 12].includes(i) ? 0.2 : 0.11
        bass(t, r + (i === 6 || i === 14 ? 12 : 0), d, 0.4)
        if (r < 33 && i !== 6 && i !== 14) bass(t, r + 12, d, 0.13)
      }
      if (([0, 6, 12].includes(i) || (per === 8 && i === 8)) && fill < 4)
        for (const [j, n] of chord.entries())
          saw(t, turn ? 0.32 : i === 12 ? 0.42 : 0.34, r + n, voiced ? 0.045 : 0.085, (j - 1) * 0.7, 1.3, 1.4)
      if (!voiced && fill < 0)
        for (const [at, n, length] of lead[bar % 2])
          if (at === i) saw(t, length * step + 0.08, n, 0.16, at % 4 ? -0.18 : 0.18, 1.6, 1.3)
      if (!voiced && fill === 0) saw(t, 0.36, 76, 0.16, 0, 1.6, 1.3)
      if (voiced && bar % 4 > 1 && fill < 0 && [0, 6, 8].includes(i))
        saw(t, 0.28, r + (i === 6 ? 43 : 36), 0.045, i % 4 ? 0.18 : -0.18, 1.4, 1.4)
    }
  }
  // A thin pulse while the old picture waits, a hit at the middle of the block and the anthem after it.
  function reveal(s: number, e: number) {
    const u = (e - s) / 8
    for (const [j, at] of [0.1, 0.9, 1.7, 2.5, 2.9, 3.3, 3.5, 3.7].entries()) {
      tone(s + at * u, Math.min(0.45, (3.83 - at) * u), hz(28), 0.27 + j * 0.024, 0, 7, 0.3, 40)
      if (j < 4) tone(s + (at + 0.2) * u, 0.28, hz(28), 0.17, 0, 9, 0.3, 30)
    }
    for (const [n, a, p, from] of [[57, 0.07, -0.5, 0.1], [60, 0.05, 0.5, 0.1], [64, 0.06, 0, 0.1], [68, 0.07, 0.2, 2.1]])
      tone(s + from * u, (3.85 - from) * u, hz(n), a, p, 0.1, 0.3, 0, (3.85 - from) * u * 0.8)
    for (const p of [-0.6, 0.6]) air(s + 1.9 * u, 1.93 * u, 0.3, p, 350, 5200, 1.7 * u, 1)
    for (let i = 0; i < 14; i++) snap(s + (3.72 - 1.35 * (1 - i / 14) ** 1.4) * u, 0.06 + i * 0.02)
    const hit = s + 4 * u
    tone(hit, 1.6, hz(33), 0.36, 0, 2.4, 0.3, 85)
    for (const p of [-0.45, 0.45]) air(hit, 1.1, 0.26, p, 2200, 9500, 0.002, 3.8)
    bell(hit + 0.02, hz(81), 0.08, 0.25, 1.5)
    anthem(hit, e, false)
  }
  function section({ theme: id = 'keys', start: s, end: e, progression = 'dbga' }: Timeline['blocks'][number]) {
    if (id === 'silent') return
    if (!/^[dbgfcax]+$/.test(progression)) throw Error('Invalid chord sequence ' + progression)
    const cue = (kind: string) => cues.find((c) => c.kind === kind && c.time >= s && c.time < e)?.time ?? e
    until(e)
    const pattern = patterns[id]
    if (pattern) {
      const start = id === 'jam' ? cue('bolt') : s
      const end = id === 'defuse' ? cue('boom') : e
      if (id === 'jam') {
        part(s, start, 'xd', 'tick')
        impact(start)
      }
      const drop = id === 'carrapeta' ? cue('fire') : start
      if (drop > start) {
        until(drop)
        pressure(id, pattern, start, drop, true)
      }
      until(end)
      pressure(id, pattern, drop, end)
      const gain = id === 'sky' ? 1.95 : id === 'build' ? 1.1 : id === 'arsenal' ? 1.8 : 1.5
      finishPressure(start, end, gain)
      return
    }
    if (reveals.has(id)) impact(s)
    if (modes[id]) {
      const cut = id === 'almoco' ? Math.max(s, e - 4) : e
      until(cut)
      theme(id, s, cut, s)
      if (cut < e) {
        fade(cut)
        until(e)
        theme(id, cut, e, s, true)
      }
    } else if (id === 'cover') {
      const { finalHit, whoosh } = library(synth)
      const unit = (e - s) / 4
      finalHit(s + 0.05 * unit)
      for (let i = 0; i < 7; i++) tone(s + (0.05 + i * 0.5) * unit, 0.41, hz(i % 2 ? 45 : 38), 0.24, 0, 6, 0.44)
      whoosh(s + 1.9 * unit)
      clack(s + 3.2 * unit, 0.12, 0.65)
      rise(s + 3.3 * unit, 0.7 * unit, 0.54)
    } else if (id === 'reveal') {
      reveal(s, e)
    } else if (id === 'anthem' || id === 'anthemBed') {
      anthem(s, e, id === 'anthemBed')
    } else if (id === 'end') {
      impact(s)
      hook(s, [69, 72, 74, 77, 76, 74])
      for (const [i, n] of [38, 50, 57, 62, 65, 69, 76].entries())
        tone(s + i * 0.027, e - s, hz(n), i ? 0.104 : 0.28, i ? (i - 3) * 0.19 : 0, 1, 0.22)
      bell(s + 1.75, hz(74), 0.112, 0.21, 3)
    } else {
      part(s, e, progression, id)
    }
    fade(e)
  }
  for (const [i, b] of blocks.entries()) {
    section(b)
    if (b.theme !== 'silent' && reveals.has(blocks[i + 1]?.theme ?? '')) {
      const t = Math.max(b.start, b.end - 0.22),
        d = Math.min(1.64, t - b.start)
      until(t)
      rise(t - d, d, 0.32)
      for (let k = 0; k < 12; k++) snap(t - d * (1 - k / 12) ** 1.5, 0.09 + k * 0.019)
      fade(t)
      mix.fill(0, 2 * frame(t), 2 * frame(b.end))
    }
  }
}
