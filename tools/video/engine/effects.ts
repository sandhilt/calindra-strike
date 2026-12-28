import type { Synth } from './synth.ts'

export type Effect = keyof ReturnType<typeof library>
export function library({ tone, air, bell, rand, clack }: Synth) {
  function whoosh(t: number) {
    air(t, 0.52, 0.42, -0.55, 100, 780, 0.13)
    air(t + 0.08, 0.49, 0.29, 0.57, 280, 1600, 0.14)
  }
  function typing(s: number, d: number, a = 0.33) {
    for (let t = s; t < s + d; t += 0.057 + rand() * 0.105) {
      const p = rand() - 0.5
      tone(t, 0.07, 250 + rand() * 160, a * 0.4, p, 47, 0.5)
      air(t, 0.049, a, p, 950, 4600, 0.001, 72)
    }
  }
  function shot(t: number, a = 1) {
    tone(t, 0.42, 78, 0.39 * a, 0, 12, 0.52, 180)
    air(t, 0.38, 0.91 * a, 0.1, 110, 7200, 0.001, 19)
    air(t + 0.06, 0.65, 0.32 * a, -0.5, 150, 1300, 0.01, 6)
  }
  function chime(t: number, notes: number[]) {
    notes.forEach((f, i) => bell(t + i * 0.105, f, 0.24, i * 0.22 - 0.33, 1.24))
  }
  const effects = {
    hit: (t: number) => tone(t, 0.32, 220, 0.18, 0, 8, 0, -110),
    chime: (t: number) => chime(t, [880, 1320]),
    whoosh,
    bell(t: number) {
      bell(t, 660, 0.29, -0.18)
      bell(t + 0.125, 880, 0.24, 0.19)
    },
    trainToot(t: number) {
      for (const f of [392, 494, 587])
        for (const o of [0, 0.37]) tone(t + o, o ? 0.63 : 0.28, f, 0.14, 0.24, 1, 0.27, -63, 0.046)
    },
    cameraBeep(t: number) {
      for (const o of [0, 0.15]) tone(t + o, 0.09, 1568, 0.19, 0, 4, 0)
    },
    supplyChime: (t: number) => chime(t, [880, 1175, 1760]),
    typing,
    keys: (t: number, d: number) => typing(t, d, 0.16),
    boom(t: number) {
      tone(t, 2.4, 55, 0.61, 0, 1.6, 0.55, 96)
      air(t, 2, 0.83, 0, 54, 2600, 0.004, 2.8)
      for (const p of [-0.44, 0.44]) tone(t, 1.75, 146 + p * 5, 0.218, p, 1.36, 0.43, -39)
    },
    shopBell: (t: number) => bell(t, 1175, 0.31, 0.25, 1.3),
    clack: (t: number) => clack(t, 0.3, 0.49),
    success: (t: number) => chime(t, [587, 740, 880, 1175]),
    alarm(t: number) {
      for (let i = 0; i < 5; i++) tone(t + i * 0.28, 0.21, i % 2 ? 698 : 932, 0.2, 0, 3, 0.52)
    },
    fire(t: number) {
      air(t, 2, 0.63, -0.28, 70, 1400, 0.12, 1.1)
      for (let i = 0; i < 33; i++) air(t + rand() * 1.82, 0.064, 0.24, rand() - 0.5, 700, 6200, 0.001, 48)
    },
    coin(t: number) {
      bell(t, 1568, 0.2, -0.23, 0.43)
      bell(t + 0.076, 2093, 0.16, 0.27, 0.55)
    },
    register(t: number) {
      clack(t, -0.32, 0.64)
      for (let i = 0; i < 6; i++) bell(t + 0.06 + i * 0.047, 1250 + rand() * 980, 0.088, rand() - 0.5, 0.34)
      bell(t + 0.22, 1175, 0.31, 0.25, 1.5)
      clack(t + 0.58, 0.3, 0.36)
    },
    ratchet(t: number) {
      for (let i = 0; i < 5; i++) clack(t + i * 0.044, 0.18, 0.28 + i * 0.041)
    },
    reload(t: number) {
      for (const [o, a] of [
        [0.12, 0.61],
        [0.24, 0.36],
        [1.07, 0.38],
        [2.51, 0.71],
        [2.59, 0.46],
        [3.86, 0.57],
        [4.16, 0.78],
      ])
        clack(t + o, o > 2 ? 0.24 : -0.24, a)
      for (const o of [0.27, 2.28, 3.77]) air(t + o, 0.34, 0.44, 0.21, 520, 3400, 0.14)
    },
    slowShot(t: number) {
      tone(t, 1.48, 46, 0.45, 0, 3, 0.4, 208)
      air(t, 1.3, 0.68, -0.24, 62, 1400, 0.022, 3)
      bell(t + 0.49, 1850, 0.095, 0.56, 0.48)
    },
    slowBurst(t: number, d: number) {
      for (let u = 0; u < d; u += 0.43) shot(t + u, 0.7)
    },
    ricochet(t: number) {
      clack(t, -0.35, 0.45)
      tone(t, 0.57, 880, 0.22, 0.49, 6, 0.29, 2180)
    },
    woodHit(t: number) {
      effects.rap(t)
      air(t, 0.26, 0.53, 0.33, 440, 3600, 0.002, 18)
    },
    sniper(t: number) {
      shot(t)
      air(t, 2.6, 0.91, 0, 55, 470, 0.08, 1.28)
      tone(t + 0.06, 0.84, 344, 0.19, 0.62, 5, 0.2, 1390)
    },
    dryClick(t: number) {
      air(t, 0.04, 0.55, 0, 1300, 6700, 0.001, 85)
      tone(t, 0.04, 650, 0.14, 0, 85)
    },
    rap(t: number) {
      tone(t, 0.19, 134 + rand() * 12, 0.36, 0.1, 21, 0.55, 66)
      air(t, 0.14, 0.4, -0.1, 120, 860, 0.002, 24)
    },
    bolt(t: number) {
      clack(t, -0.2, 0.79)
      clack(t + 0.09, 0.2, 0.56)
    },
    burst(t: number) {
      for (let i = 0; i < 5; i++) shot(t + i * 0.105)
    },
    steps(s: number, d: number) {
      for (let i = 0; i * 0.25 < d; i++) {
        const t = s + i * 0.25,
          p = i % 2 ? 0.28 : -0.28
        tone(t, 0.19, 83, 0.23, p, 18, 0.4, 45)
        air(t, 0.21, 0.42, p, 90, 1150, 0.012, 12)
      }
    },
    slide: (t: number) => air(t, 0.8, 0.54, -0.21, 100, 3200, 0.09),
    breath(t: number, d: number) {
      for (const u of [0, d / 2]) air(t + u, d / 2, 0.32, 0, 480, 1800, d * 0.16)
    },
    cloth(t: number) {
      for (let i = 0; i < 3; i++) air(t + i * 0.13, 0.32, 0.25, i * 0.3 - 0.3, 300, 2600, 0.09)
    },
    scope: (t: number) => clack(t, 0.1, 0.54),
    spray: (t: number) => air(t, 1.2, 0.39, 0.22, 2700, 13000, 0.02),
    squelch(t: number) {
      air(t, 0.17, 0.56, 0, 550, 3700)
      tone(t, 0.09, 1020, 0.1, 0, 12, 0, -320)
    },
    join(t: number) {
      const f = rand() < 0.5 ? 587 : 740
      tone(t, 0.11, f, 0.17, -0.25)
      tone(t + 0.095, 0.24, f * 1.5, 0.15, 0.25, 8)
    },
    crickets(t: number, d: number) {
      for (let i = 0; i * 0.5 < d; i++)
        for (let j = 0; j < 4; j++)
          tone(t + i * 0.5 + j * 0.052, 0.037, 4100 + i * 31, 0.058, i % 2 ? 0.68 : -0.68, 16, 0, -170)
    },
    rain(t: number, d: number) {
      for (const p of [-0.74, 0.74]) air(t, d, 0.18, p, 480, 7500, 0.42)
      for (let i = 0; i < d * 35; i++) air(t + rand() * d, 0.047, 0.14, rand() * 1.6 - 0.8, 900, 6200, 0.001, 58)
    },
    thunder(t: number) {
      for (const p of [-0.74, 0.74]) {
        air(t, 4.3, 0.65, p, 48, 620, 0.74)
        air(t, 3.7, 0.78, p, 24, 114, 0.032, 0.65)
      }
      air(t, 0.68, 0.67, 0, 180, 3100, 0.004, 5)
      tone(t, 2, 47, 0.46, 0, 2, 0.39, 98)
    },
    lava(t: number, d: number) {
      for (const p of [-0.74, 0.74]) {
        air(t, d, 0.54, p, 26, 103, 0.39)
        for (let i = 0; i < d; i++) air(t + i + rand() * 0.36, 1.12, 0.35, p, 35, 198, 0.13)
      }
    },
    finalHit(t: number) {
      tone(t, 3.9, 49, 0.77, 0, 1.7, 0.44, 138)
      air(t, 2, 0.74, 0.06, 65, 850, 0.01, 2)
      bell(t + 0.04, 587, 0.18, 0.34, 2.8)
    },
  }
  return effects
}
