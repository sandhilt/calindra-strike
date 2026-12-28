// The closing montage and the ZupoCoin intro, staged by hand: placements were searched once and are kept here.
import { RF_AIM, RF_GOLD, RF_SHIELD, RF_SPRINT, RF_ZOOM } from '../../../../shared/src/protocol.ts'
import { STAND_EYE } from '../../../../shared/src/constants.ts'
import { WEAPON } from '../../../../shared/src/weapons.ts'
import { add, ease, localFrame, lookAt, mix, norm, sub, yawTo, type Scene, type StagedShot, type Vec } from '../../game/stage.ts'

// the topic list covers the right quarter of the picture in the closing montage
const BESIDE_LIST = { left: -0.95, right: 0.54, y: 0.9 }
const chest = (pos: (c: number) => Vec, up = 44) => (c: number) => add(pos(c), [0, up, 0])
const spread = (k: number, n: number, step: number) => ((k % n) - (n >> 1)) * step

// A sniper on the anvil platform, a runner crossing the open ground.
function sniper(at: { x: number, z: number, deg: number, dist: number, floor: number }, slow: number, peak: number) {
  const F = localFrame(at.x, at.z, at.deg)
  const hit = peak * slow
  const shooter = (c: number) => F(0, -10 + 22 * slow * c, at.floor)
  const runner = (c: number) => F(at.dist, -150 * (slow * c - hit), 0)
  const scene = {
    map: 'forja', mode: 'ffa', seconds: 3, slow,
    players: [
      { id: 1, name: 'bot Brokkr', color: 0, weapon: WEAPON.SNIPER, flags: RF_ZOOM, pos: shooter,
        aim: (c: number) => chest(runner)(Math.min(c, peak)) },
      { id: 2, name: 'bot Loki', color: 4, weapon: WEAPON.RIFLE, flags: RF_SPRINT, pos: runner, dies: peak,
        aim: (c: number) => add(runner(c), sub(runner(c + 0.3), runner(c))).map((v, i) => i === 1 ? v + STAND_EYE : v) as Vec },
    ],
    shots: [{ at: peak, by: 1, to: 2, kill: true }],
  } as const satisfies Partial<Scene>
  return { scene, F, runner }
}

const g1At = { x: 190, z: -110, deg: 0, dist: 560, floor: 96 }
const g1: Scene = (() => {
  const { scene, F, runner } = sniper(g1At, 1, 1.2)
  return { ...scene, players: [...scene.players], shots: [...scene.shots], edges: BESIDE_LIST,
    shows: (c, id) => id === 2 && c < 1.5,
    camera: c => {
      const eye = F(-68 + 6 * ease(c / 3), -10 + 22 * c + 46, g1At.floor + 96), fov = 42 - 8 * ease((c - 1.35) / 1.4)
      return { eye, fov, target: lookAt(eye, add(runner(1.2), [0, 36, 0]), 0.06, 0.12, fov) }
    } }
})()

// the same duel from the muzzle at a quarter speed, the camera flying to the body
const g2At = { x: -60, z: -150, deg: 270, dist: 560, floor: 96 }
const g2: Scene = (() => {
  const { scene, F, runner } = sniper(g2At, 0.25, 1)
  return { ...scene, players: [...scene.players], shots: [...scene.shots], edges: BESIDE_LIST,
    shows: (c, id) => id === 2 && c > 2,
    camera: c => {
      const k = ease((c - 1.05) / 1.15), fov = 42 - 16 * k
      const eye = F(-14 + 34 * ease(c / 3) + 270 * k, 118 - 14 * ease(c / 3) - 30 * k, g2At.floor + 72 - 34 * k)
      const from = sub(lookAt(eye, F(34, -10 + 34 * c * 0.25, g2At.floor + 52), -0.12, -0.08, 42), eye)
      const to = sub(lookAt(eye, add(runner(1), [0, 28, 0]), -0.12, -0.08, fov), eye)
      // turn from the muzzle to the victim by angle, so the view swings and does not slide
      const yaw = (d: Vec) => Math.atan2(d[2], d[0]), pitch = (d: Vec) => Math.atan2(d[1], Math.hypot(d[0], d[2]))
      const turn = Math.atan2(Math.sin(yaw(to) - yaw(from)), Math.cos(yaw(to) - yaw(from)))
      const a = yaw(from) + turn * k, e = pitch(from) + (pitch(to) - pitch(from)) * k
      return { eye, fov, target: add(eye, [Math.cos(e) * Math.cos(a) * 300, Math.sin(e) * 300, Math.cos(e) * Math.sin(a) * 300]) }
    } }
})()

// hora de almoçar: the escort walks backwards, shooting, with a colleague behind
const g4: Scene = (() => {
  const F = localFrame(154, -376, 225), side = -1, peak = 1.35
  const back = (c: number) => 105 * Math.min(c, peak) + 45 * Math.max(0, c - peak)
  const a1 = (c: number) => F(-30 - back(c), -56), a2 = (c: number) => F(-46 - back(c), 56)
  const colleague = (c: number) => F(-84 - back(c), 4 * Math.sin(c * 4))
  const rival = (c: number) => F(150 - 105 * c, 24 + 14 * Math.sin(c * 2.4))
  const shots: StagedShot[] = []
  for (let c = 0.1, i = 0; c < peak - 0.03; c += 0.11, i++)
    shots.push({ at: c, by: 1 + (i % 2), to: 3, miss: [spread(i * 37, 7, 0.014), spread(i * 53, 5, 0.012)] })
  for (const at of [0.3, 0.55, 0.85, 1.05]) shots.push({ at, by: 3, to: 1, miss: [0.04, 0.02] })
  shots.push({ at: peak, by: 1, to: 3, kill: true })
  for (let c = peak + 0.12, i = 0; c < 2.2; c += 0.14, i++)
    shots.push({ at: c, by: 1 + (i % 2), dir: sub(add(rival(peak), [0, 40, 0]), add(a1(c), [0, STAND_EYE, 0])) })
  return {
    map: 'shopping', mode: 'almoco', seconds: 3, shots, edges: BESIDE_LIST,
    players: [
      { id: 1, name: 'bot Freya', color: 1, team: 0, weapon: WEAPON.RIFLE, pos: a1, aim: chest(rival) },
      { id: 2, name: 'bot Thor', color: 1, team: 0, weapon: WEAPON.SMG, pos: a2, aim: chest(rival) },
      { id: 3, name: 'bot Loki', color: 4, team: 1, weapon: WEAPON.RIFLE, pos: rival, aim: chest(a1, 46), dies: peak },
    ],
    colleagues: [{ leader: 1, pos: colleague }],
    camera: c => {
      const eye = F(318 - 105 * Math.min(c, peak) + 14 * Math.max(0, c - peak), side * (108 - 16 * ease(c / 3)), 108)
      return { eye, fov: 46, target: lookAt(eye, add(colleague(c), [0, 40, 0]), -side * 0.08, 0.17 + 0.09 * ease(c - peak), 46) }
    },
  }
})()

// Carrapeta Dourada: the holder runs, two chase
const g6: Scene = (() => {
  const F = localFrame(-476, -496, 180), side = -1, slow = 0.35, speed = 250
  const holder = (c: number) => F(speed * slow * c, 8 * Math.sin(slow * c * 5))
  const h1 = (c: number) => F(speed * slow * c - 165, side * -85), h2 = (c: number) => F(speed * slow * c - 255, side * 45)
  const shots: StagedShot[] = []
  for (let c = 0.15, i = 0; c < 2.95; c += 0.27, i++) shots.push({ at: c, by: 1, miss: [spread(i * 29, 7, 0.006), spread(i * 41, 5, 0.006)] })
  for (let c = 0.3, i = 0; c < 2.9; c += 0.33, i++) shots.push({ at: c, by: 2 + (i % 2), miss: [(i % 2 ? 1 : -1) * 0.09, 0.035] })
  return {
    map: 'forja', mode: 'carrapeta', seconds: 3, slow, shots, holder: 1, edges: BESIDE_LIST,
    players: [
      { id: 1, name: 'bot Odin', color: 2, weapon: WEAPON.LMG, pos: holder, aim: c => F(speed * slow * c + 600, side * 110, 30) },
      { id: 2, name: 'bot Skadi', color: 10, weapon: WEAPON.RIFLE, pos: h1, aim: chest(holder, 40) },
      { id: 3, name: 'bot Tyr', color: 11, weapon: WEAPON.SMG, pos: h2, aim: chest(holder, 40) },
    ],
    camera: c => {
      const k = ease(c / 3), eye = F(speed * slow * c + 190 - 30 * k, side * (135 - 30 * k), 92 - 8 * k)
      return { eye, fov: 46, target: lookAt(eye, add(holder(c), [0, 46, 0]), -0.2, -0.08, 46) }
    },
  }
})()

// last one standing, in the office
const g7: Scene = (() => {
  const F = localFrame(-850, 16, 90), side = 1, peak = 1.3
  const a = (c: number) => F(-60 + 42 * c, -12 * c), b = (c: number) => F(195 - 30 * c, side * (34 - 55 * c))
  const shots: StagedShot[] = []
  for (const at of [0.35, 0.47, 0.59, 0.95, 1.07, 1.19]) shots.push({ at, by: 1, miss: [((at * 100) % 7 - 3) * 0.012, 0.015] })
  for (const at of [0.55, 0.68, 0.81, 0.94]) shots.push({ at, by: 2, miss: [-side * 0.06, 0.03] })
  shots.push({ at: peak, by: 1, to: 2, kill: true, headshot: true })
  return {
    map: 'escritorio', mode: 'lms', seconds: 3, shots, edges: BESIDE_LIST,
    players: [
      { id: 1, name: 'bot Heimdall', color: 6, weapon: WEAPON.RIFLE, flags: RF_AIM, pos: a, aim: c => chest(b, 46)(Math.min(c, peak)) },
      { id: 2, name: 'bot Baldur', color: 4, weapon: WEAPON.SMG, pos: b, aim: chest(a, 46), dies: peak },
    ],
    camera: c => {
      const k = ease(c / 3), eye = F(-10 + 75 * k, side * (215 - 30 * k), 92 - 6 * k), t = Math.min(c, peak)
      return { eye, fov: 52, target: lookAt(eye, add(mix(a(t), b(t), 0.5), [0, 38, 0]), -0.12, -0.06, 52) }
    },
  }
})()

// grenade at 0.3x
const g9: Scene = (() => {
  const F = localFrame(514, -436, 315), side = 1, slow = 0.3, peak = 1.15
  const a = (c: number) => F(-40 * slow * c, -20 + 40 * slow * c), b = (c: number) => F(235 - 90 * slow * c, side * (50 - 170 * slow * c))
  return {
    map: 'forja', mode: 'ffa', seconds: 3, slow, edges: BESIDE_LIST,
    players: [
      { id: 1, name: 'bot Sindri', color: 5, weapon: WEAPON.MGL, pos: a, aim: c => chest(b, 20)(Math.min(c, peak)) },
      { id: 2, name: 'bot Freya', color: 10, weapon: WEAPON.RIFLE, pos: b, aim: chest(a, 46), dies: peak },
    ],
    shots: [{ at: peak, by: 1, to: 2, kill: true, blast: true }],
    camera: c => {
      const k = ease(c / 3), eye = F(45 + 40 * k, side * (265 - 20 * k), 105 - 8 * k), t = Math.min(c, peak)
      return { eye, fov: 50, target: lookAt(eye, add(mix(a(t), b(t), 0.5), [0, 44, 0]), -0.1, -0.04, 50) }
    },
  }
})()

// Gincana in the snow: a shotgun kill in the middle of a team fight
const g8: Scene = (() => {
  const F = localFrame(-900, -600, 135), side = 1, peak = 1.3
  const a = (c: number) => F(-70 + 55 * c, -10 * c), mate = (c: number) => F(-120 + 45 * c, side * -70)
  const b = (c: number) => F(150 - 25 * c, side * (20 - 30 * c))
  const shots: StagedShot[] = []
  for (const at of [0.35, 0.8]) shots.push({ at, by: 1, miss: [((at * 100) % 5 - 2) * 0.03, 0.03] })
  for (const at of [0.2, 0.45, 0.7, 0.95, 1.2]) shots.push({ at, by: 3, miss: [((at * 100) % 7 - 3) * 0.012, 0.02] })
  for (const at of [0.55, 1.05]) shots.push({ at, by: 2, miss: [-side * 0.07, 0.04] })
  shots.push({ at: peak, by: 1, to: 2, kill: true })
  return {
    map: 'shopping-natal', mode: 'gincana', seconds: 3, shots, edges: BESIDE_LIST,
    // the flanker walks into the picture
    shows: (c, id) => id === 3 ? c >= 0.3 : c < (id === 2 ? peak + 0.3 : 3.1),
    players: [
      { id: 1, name: 'bot Freya', color: 1, team: 0, weapon: WEAPON.SHOTGUN, pos: a, aim: c => chest(b)(Math.min(c, peak)) },
      { id: 2, name: 'bot Loki', color: 4, team: 1, weapon: WEAPON.SMG, pos: b, aim: chest(a, 46), dies: peak },
      { id: 3, name: 'bot Thor', color: 1, team: 0, weapon: WEAPON.RIFLE, pos: mate, aim: c => chest(b)(Math.min(c, peak)) },
    ],
    camera: c => {
      const k = ease(c / 3), eye = F(-20 + 60 * k, side * (230 - 40 * k), 108 - 10 * k), t = Math.min(c, peak)
      return { eye, fov: 52, target: lookAt(eye, add(mix(a(t), b(t), 0.5), [0, 44, 0]), -0.14, -0.04, 52) }
    },
  }
})()

// Forja: Vulcão, across a lava pool in the corner of the platform
const g10: Scene = (() => {
  const floor = 96, peak = 1.4
  const at = (x: number, z: number, y = 0): Vec => [-x, floor + y, -z]
  const right = (c: number) => at(215 - 4 * c, 90 + 22 * c), left = (c: number) => at(100 + 25 * Math.min(c, peak), 214 - 3 * c)
  const shots: StagedShot[] = []
  for (const t of [0.3, 0.42, 0.75, 0.87, 0.99]) shots.push({ at: t, by: 1, miss: [((t * 100) % 5 - 2) * 0.03, 0.03] })
  for (const t of [0.52, 0.64, 1.1, 1.22]) shots.push({ at: t, by: 2, miss: [((t * 100) % 3 - 1) * 0.07 + 0.05, 0.05] })
  shots.push({ at: peak, by: 1, to: 2, kill: true })
  return {
    map: 'forja-vulcao', mode: 'ffa', seconds: 3, shots, edges: BESIDE_LIST,
    players: [
      { id: 1, name: 'bot Thor', color: 3, weapon: WEAPON.RIFLE, pos: right, aim: c => chest(left)(Math.min(c, peak)) },
      { id: 2, name: 'bot Frigg', color: 9, weapon: WEAPON.SMG, pos: left, aim: chest(right), dies: peak },
    ],
    camera: c => {
      const k = ease(c / 3), eye = at(322 - 22 * k + 8 * k, 322 - 22 * k - 8 * k, 100 - 12 * k)
      return { eye, fov: 48, target: lookAt(eye, at(178, 178, 26), -0.04, -0.14, 48) }
    },
  }
})()

// The ZupoCoin intro: the team buys in the yard. u points away from the camera and w to its right.
type Held = [weapon: number, flags?: number]
type Purchase = [time: number, who: number, held: Held]
const NAMES = ['Ana', 'Bruno', 'Caio', 'Duda', 'Edu'], COLORS = [0, 4, 2, 8, 6]
function buyers(x: number, z: number, deg: number, o: {
  camU: number, spots: number[], start: Held[], changes: Purchase[], runAt?: number, lanes?: number[],
}) {
  const F = localFrame(x, z, deg), turn = 12 * Math.PI / 180
  // the arc is concave to the camera, so the ends stand a little nearer
  const arc = (w: number) => Math.sqrt(400 * 400 - w * w) - 400
  const players = o.spots.map((w, i) => {
    const holds = (c: number) => o.changes.reduce((held, [t, who, next]) => who === i && t <= c ? next : held, o.start[i]!)
    const run = o.runAt === undefined ? 1e9 : o.runAt + 0.13 * [2, 0, 3, 1, 4][i]!
    const stand = (c: number) => F(arc(w) + 9 * Math.sin(3.3 * c + i * 1.7), w + 8 * Math.sin(2.6 * c + i * 2.9))
    // past the camera: each lane leaves the middle so that the eye is never run through
    const goal = F(-420, o.lanes?.[i] ?? w)
    const pos = (c: number) => {
      if (c <= run) return stand(c)
      const a = stand(run), dir = norm(sub(goal, a)), t = c - run, far = 140 * (t < 0.25 ? t * t * 2 : t - 0.125)
      return add(a, [dir[0] * far, dir[1] * far, dir[2] * far])
    }
    const lens = F(o.camU, 0)
    const yaw = (c: number) => {
      // a three quarter turn keeps the gun side to the lens, and the shield bearer faces it more
      const shield = [0, 0.1, 0.2].reduce((n, d) => n + (holds(c - d)[0] === WEAPON.SHIELD ? 1 / 3 : 0), 0)
      const idle = yawTo(stand(c), lens) + (55 - 62 * shield) * Math.PI / 180 + turn * Math.sin(1.9 * c + i * 2.2)
      if (c <= run) return idle
      const d = yawTo(stand(run), goal) - idle
      return idle + Math.atan2(Math.sin(d), Math.cos(d)) * ease((c - run) / 0.22)
    }
    return { id: i + 1, name: NAMES[i]!, color: COLORS[i]!, pos, yaw, weapon: (c: number) => holds(c)[0],
      flags: (c: number) => (holds(c)[1] ?? 0) | (c > run ? RF_SPRINT : 0) }
  })
  return { players, F }
}

const gold = (weapon: number): Held => [weapon, RF_GOLD]
const shield: Held = [WEAPON.SHIELD, RF_SHIELD]
// 21 purchases, one every 0.4 s: who, and what appears in the hands
const BUYS: [who: number, held: Held][] = [[2, [WEAPON.SHOTGUN]], [3, [WEAPON.SMG]], [4, [WEAPON.RIFLE]], [1, [WEAPON.SNIPER]],
  [2, [WEAPON.LMG]], [3, [WEAPON.MGL]], [4, shield], [1, gold(WEAPON.HAMMER)], [0, [WEAPON.PISTOL]], [2, [18]], [3, [10]],
  [1, [WEAPON.SHOTGUN]], [4, gold(WEAPON.RIFLE)], [0, [WEAPON.LMG]], [2, shield], [3, [WEAPON.SNIPER]], [1, [WEAPON.MGL]],
  [4, [WEAPON.SMG]], [0, [WEAPON.SNIPER]], [2, gold(WEAPON.HAMMER)], [3, [WEAPON.RIFLE]]]

const buy: Scene = (() => {
  const runAt = 7
  const { players, F } = buyers(320, 900, 20, { camU: -152, runAt, spots: [-122, -61, 0, 61, 122], lanes: [-340, -290, -250, 300, 390],
    start: Array.from({ length: 5 }, (): Held => [WEAPON.PISTOL]),
    changes: BUYS.map(([who, held], k): Purchase => [0.25 + 0.4 * k, who, held]) })
  return {
    map: 'forja', mode: 'ffa', seconds: 9.5, players,
    // under the text card only the three on the right have to be whole, and nobody once they run
    shows: (c, id) => c <= runAt && (c >= 3.4 || id >= 3),
    camera: c => {
      const k = ease((c - 2.4) / 1.4), drift = ease((c - 3.6) / 3.6)
      const eye = F(-170 + 8 * k + 8 * drift, -20 * (1 - k) - 10 * k + 20 * drift, 54)
      // the look point starts left of the team, which puts it on the right of the picture, then comes to its middle
      return { eye, fov: 67, target: F(0, -14 * (1 - k) + (-4 + 8 * drift) * k, 56) }
    },
  }
})()

const buyAgain: Scene = (() => {
  const long: [number, Held][] = [[1, [WEAPON.RIFLE]], [0, [WEAPON.LMG]], [2, [WEAPON.SNIPER]], [1, [WEAPON.MGL]], [0, [10]],
    [2, [18]], [1, [WEAPON.SHOTGUN]], [0, [WEAPON.SNIPER]], [2, [WEAPON.LMG]]]
  const { players, F } = buyers(240, 900, 45, { camU: -118, spots: [-62, 0, 62],
    start: [[WEAPON.SNIPER], [WEAPON.SHOTGUN], [WEAPON.RIFLE]],
    changes: long.map(([who, held], k): Purchase => [0.2 + 0.33 * k, who, held]) })
  return {
    map: 'forja', mode: 'ffa', seconds: 3, players,
    camera: c => {
      const e = 0.5 * (c / 3) + 0.5 * ease(c / 3)
      return { eye: F(-124 + 8 * e, -30 + 60 * e, 52), fov: 60, target: F(0, -12 + 24 * e, 40) }
    },
  }
})()

export const SCENES = { v8g1: g1, v8g2: g2, v8g4: g4, v8g6: g6, v8g7: g7, v8g8: g8, v8g9: g9, v8g10: g10, v8buy: buy, v8buyb: buyAgain }
