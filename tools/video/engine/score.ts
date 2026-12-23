import { library } from './effects.ts'
import { frame, hz, type Synth } from './synth.ts'
import type { Timeline } from './timeline.ts'

export type Theme =
  | 'keys'
  | 'drive'
  | 'toy'
  | 'snow'
  | 'tick'
  | 'heavy'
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
    const origin = s
    for (let j = 0; s < end; s += 2, j++) {
      const [root, ...keys] = chords[seq[j % seq.length]]
      const span = Math.min(2, end - s),
        build = style === 'build'
      const g = build ? 0.5 + (0.95 * (s - origin)) / (end - origin) : 1
      if (style === 'pad') {
        for (const [i, n] of [root, ...keys].entries())
          for (const p of [-0.7, 0.7])
            tone(s, span + 1.6, hz(n) * (1 + p * 0.004), i ? 0.046 : 0.09, p, 0.18, 0.14, 0, 1.1)
        bell(s + 0.45, hz(keys[j % 4] + 12), 0.068, j % 2 ? 0.5 : -0.5, 3)
        continue
      }
      const light = style === 'toy',
        chip = style === 'chip',
        heavy = style === 'heavy'
      const sparse = style === 'tick',
        drive = style === 'drive' || build
      for (let i = 0; i < 8 * span; i++) {
        const t = s + i / 8,
          n = keys[[0, 2, 1, 3, 2, 1, 3, 0][((i >> 1) + (j % 2)) % 8]]
        const p = i % 4 ? 0.48 : -0.48
        if (
          (light
            ? [0, 10]
            : heavy
              ? [0, 3, 6, 8, 12]
              : sparse
                ? [0, 10]
                : drive
                  ? [0, 4, 8, 12]
                  : [0, 6, 8, 14]
          ).includes(i)
        ) {
          kick(t, (light || sparse ? 0.23 : 0.48) * g)
          tone(t, 0.36, hz(root + (i === 6 ? 12 : 0)), 0.24 * g, 0, 2, heavy ? 0.78 : 0.32)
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
        } else if ([0, 6, 11].includes(i) && (!heavy || i === 0)) {
          keys.forEach((v, k) =>
            tone(t + k * 0.009, heavy ? 1.8 : 0.55, hz(v), 0.075 * g, (k - 1.5) * 0.35, heavy ? 0.6 : 3, 0.27),
          )
        }
        if (!light && !sparse && (heavy ? i === 8 : i % 8 === 4)) snap(t, 0.25 * g)
        if (!sparse && i % 2 === 0) air(t, 0.105, 0.1 * g, p, 4600, 10500, 0.002, 16)
        if (style === 'snow' && i % 2 === 0) bell(t, 2900 + rand() * 900, 0.029, p, 0.18)
        if (build && i % (g < 0.8 ? 4 : g < 1.1 ? 2 : 1) === 0) snap(t, 0.15 * g)
      }
      if (span === 2 && !chip && !sparse && !heavy && j % 4 < 2) hook(s, j % 4 ? answer : phrase, g)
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
    defuse: [120, 28, [0, 0, 1, -2]],
    bf: [196, 28, [0, 1]],
    fix: [96, 28, [0, 5, 7, 0]],
    telas: [112, 28, [0, 3, 5, 1]],
    carrapeta: [96, 34, [0, 5, 7, 3]],
    lms: [72, 33, [0, 0, -4, -2]],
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
        if (on(1, 4, 7, 9, 12, 15))
          tone(t, 0.24, hz(r + 24 + [4, 7, 9, 12][(i + j) % 4]), 0.16 * g, -0.21, 13, 0.8, 35)
      } else if (id === 'carrapeta') {
        if (on(0, 3, 6, 8, 14)) {
          kick(t, 0.56 * g)
          bass(0, 0.46, variant ? 1 : 0.42)
        }
        if (on(4, 12)) snap(t, 0.42 * g)
        if (on(0, 6, 12))
          for (const n of [12, 19, 24]) reed(t, r + n, 0.47, 0.102 * g, (n - 18) / 10, variant ? 7 : 1.35)
        if (!i)
          for (const a of [-0.76, 0.76])
            for (const n of [24, 28, 31])
              tone(t, 16 * step, hz(r + n) * (1 + a * 0.005), 0.047 * g, a, 0.32, 0.35, 0, 0.34)
      } else if (id === 'lms') {
        if (on(0, 8)) kick(t, 0.61 * g)
        if (i % 4 < 2) tone(t, 0.24, i % 4 ? 58 : 46, (i % 4 ? 0.28 : 0.43) * g, 0, 14, 0.2, 22)
        if (!i) bass(0, 1.7, 0.12)
        if (on(0, 6, 11)) {
          const f = hz(r + (i === 6 ? 19 : i ? 15 : 12))
          tone(t, 0.84, f, 0.21 * g, -0.3, 4, 1.08, 57)
          tone(t + 0.29, 0.88, f * 0.996, 0.08 * g, 0.76, 3, 0.6, 12)
        }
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
  function section({ theme: id = 'keys', start: s, end: e, progression = 'dbga' }: Timeline['blocks'][number]) {
    if (id === 'silent') return
    if (!/^[dbgfcax]+$/.test(progression)) throw Error('Invalid chord sequence ' + progression)
    const cue = (kind: string) => cues.find((c) => c.kind === kind && c.time >= s && c.time < e)?.time ?? e
    until(e)
    if (reveals.has(id)) impact(s)
    if (modes[id]) {
      const cut =
        id === 'almoco' ? Math.max(s, e - 4) : id === 'carrapeta' ? cue('fire') : id === 'defuse' ? cue('boom') : e
      until(cut)
      theme(id, s, cut, s)
      if (cut < e) {
        fade(cut)
        until(e)
        if (id !== 'defuse') theme(id, cut, e, s, true)
      }
    } else if (id === 'cover') {
      const { finalHit, whoosh } = library(synth)
      const unit = (e - s) / 4
      finalHit(s + 0.05 * unit)
      for (let i = 0; i < 7; i++) tone(s + (0.05 + i * 0.5) * unit, 0.41, hz(i % 2 ? 45 : 38), 0.24, 0, 6, 0.44)
      whoosh(s + 1.9 * unit)
      clack(s + 3.2 * unit, 0.12, 0.65)
      rise(s + 3.3 * unit, 0.7 * unit, 0.54)
    } else if (id === 'arsenal') {
      const beat = (e - s) / 32
      for (let j = 0; j < 32 && s + j * beat < e; j++) {
        const t = s + j * beat
        kick(t, 0.64)
        tone(t, 0.72, hz([38, 34, 31, 33][j >> 3]), 0.34, 0, 2, 0.76)
        clack(t, 0.34, 0.32)
        snap(t + beat / 2, 0.31)
        for (let k = 0; k < 4; k++) air(t + (k * beat) / 4, 0.1, 0.11, -0.42, 3200, 9000, 0.002, 17)
        if (j % 4 === 3) snap(t + beat * 0.875, 0.19)
      }
    } else if (id === 'fx') {
      for (let t = s, j = 0; t < e; t += 4, j++) {
        kick(t, 0.38)
        tone(t, 3.9, hz([38, 34, 31, 33][j % 4]), 0.28, 0, 0.57, 0.27)
        for (const p of [-0.84, 0.84]) tone(t + 1 + p * 0.28, 3, 146 + p * 0.5, 0.09, p, 0.61, 0.12, 0, 0.52)
        air(t + 2, 0.88, 0.16, 0.48, 300, 1800, 0.015, 4)
      }
    } else if (id === 'jam') {
      const t = cue('bolt')
      part(s, t, 'xd', 'tick')
      impact(t)
      part(t, e, 'xa', 'heavy')
    } else if (id === 'end') {
      impact(s)
      hook(s, [69, 72, 74, 77, 76, 74])
      for (const [i, n] of [38, 50, 57, 62, 65, 69, 76].entries())
        tone(s + i * 0.027, e - s, hz(n), i ? 0.104 : 0.28, i ? (i - 3) * 0.19 : 0, 1, 0.22)
      bell(s + 1.75, hz(74), 0.112, 0.21, 3)
    } else {
      part(s, e, progression, id === 'sky' ? 'pad' : id)
      if (id === 'sky' || id === 'build') {
        const d = Math.min(e - s, id === 'sky' ? 8 : 6)
        rise(e - d, d, id === 'sky' ? 0.2 : 0.45)
        if (id === 'build') hook(Math.max(s, e - 2), [64, 67, 69, 73, 76])
      }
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
