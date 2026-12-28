// Hand staged scenes: the spectator rows of a moment that no recorded match produced, written from player paths.
// Times are clip seconds (shot time). A scene in slow motion plays `slow` seconds of the match per clip second.
import { Game } from '../../../server/src/game.ts'
import { INTERP_DELAY_MS } from '../../../shared/src/constants.ts'
import { getMaps } from '../../../shared/src/maps/index.ts'
import { lavaAt } from '../../../shared/src/maps/lava.ts'
import { CollisionWorld } from '../../../shared/src/physics.ts'
import { RF_ALIVE, RF_GROUND, type GameEvent, type MatchInfo, type ServerMsg } from '../../../shared/src/protocol.ts'
import { STAND_EYE } from '../../../shared/src/constants.ts'
import type { Shot } from '../engine/film.ts'
import type { Key } from '../engine/camera.ts'
import { FPS } from '../engine/timeline.ts'
import { CSS, H } from './actions.ts'

export type Vec = [x: number, y: number, z: number]
export type StagedPlayer = {
  id: number
  name: string
  color: number
  team?: number
  weapon: number | ((c: number) => number)
  flags?: number | ((c: number) => number)
  /** Feet. Also asked for negative times, before the clip starts. */
  pos: (c: number) => Vec
  /** What the player looks at, unless `yaw` turns them without aiming. */
  aim?: (c: number) => Vec
  yaw?: (c: number) => number
  dies?: number
}
export type StagedShot = {
  at: number
  by: number
  /** The player hit. Without one the bullet ends on the map. */
  to?: number
  kill?: boolean
  headshot?: boolean
  blast?: boolean
  /** Aim error as [sideways, up], in units per unit of distance. */
  miss?: [number, number]
  dir?: Vec
}
export type Camera = { eye: Vec, target: Vec, fov: number }
export type Scene = {
  map: string
  mode: MatchInfo['mode']
  seconds: number
  slow?: number
  players: StagedPlayer[]
  shots?: StagedShot[]
  /** Hora de almoçar: colleagues following a player. */
  colleagues?: { leader: number, pos: (c: number) => Vec }[]
  /** Carrapeta Dourada: who holds it. */
  holder?: number
  camera: (c: number) => Camera
  /** Which players the picture must show whole at a time. Without it, everyone until they fall. */
  shows?: (c: number, id: number) => boolean
  /** Screen edges the shown players stay inside, -1 to 1. A narrower right edge leaves room for the topic list. */
  edges?: { left: number, right: number, y: number }
}

export const ease = (x: number) => {
  const t = Math.max(0, Math.min(1, x))
  return t * t * (3 - 2 * t)
}
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mix = (a: Vec, b: Vec, k: number): Vec => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
export const norm = (a: Vec): Vec => {
  const length = Math.hypot(...a) || 1
  return [a[0] / length, a[1] / length, a[2] / length]
}
/** A scene's own axes: u forward, w to the right of a viewer facing forward, y over the floor. */
export function localFrame(x: number, z: number, degrees: number, floor = 0) {
  const a = degrees * Math.PI / 180, fx = Math.cos(a), fz = Math.sin(a)
  return (u: number, w: number, y = 0): Vec => [x + fx * u - fz * w, floor + y, z + fz * u + fx * w]
}
export const yawTo = (a: Vec, b: Vec) => Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]))
const pitchTo = (a: Vec, b: Vec) => Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2]))

/** The look point that puts a world point at screen position (nx, ny), both -1 to 1. */
export function lookAt(eye: Vec, point: Vec, nx: number, ny: number, fov: number): Vec {
  const th = Math.tan(fov * Math.PI / 360), d = sub(point, eye), length = Math.hypot(...d)
  const yaw = Math.atan2(d[2], d[0]) - Math.atan(nx * th * 16 / 9)
  const pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])) - Math.atan(ny * th)
  return [eye[0] + Math.cos(pitch) * Math.cos(yaw) * length, eye[1] + Math.sin(pitch) * length,
    eye[2] + Math.cos(pitch) * Math.sin(yaw) * length]
}

/** Screen position of a world point, both axes -1 to 1, and its depth along the view. */
export function project({ eye, target, fov }: Camera, point: Vec) {
  const f = norm(sub(target, eye)), r = norm([-f[2], 0, f[0]])
  const u: Vec = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
  const v = sub(point, eye), dot = (a: Vec) => v[0] * a[0] + v[1] * a[1] + v[2] * a[2]
  const depth = dot(f), th = Math.tan(fov * Math.PI / 360)
  return { depth, x: dot(r) / (depth * th * 16 / 9), y: dot(u) / (depth * th) }
}

function mapOf(id: string) {
  const map = getMaps().find(m => m.id === id)
  if (!map) throw Error('Unknown map ' + id)
  return map
}
const value = (v: number | ((c: number) => number), c: number) => typeof v === 'function' ? v(c) : v
const round = (n: number) => Math.round(n * 1000) / 1000

function welcome(scene: Scene) {
  const game = new Game({ maxPlayers: 16, matchMs: 600000, podiumMs: 5000, warmupMinPlayers: 1,
    maps: [scene.map], modes: [scene.mode] })
  const sent: ServerMsg[] = []
  const camera = game.spectate('Camera', data => sent.push(JSON.parse(data)))
  if (typeof camera === 'string') throw Error(camera)
  const hello = sent.find(m => m.t === 'welcome'), spectators = sent.find(m => m.t === 'spectators')
  if (!hello || !spectators) throw Error('No spectator welcome')
  return { hello, spectators }
}

/**
 * The rows for a shot that starts `from` seconds into the replay and reads `seconds` of it. Frame j of the film is
 * drawn at `from + j * slow / 30`, after every row stamped up to then.
 */
export function stageRows(scene: Scene, from: number, seconds: number): [number, string][] {
  const { hello, spectators } = welcome(scene)
  const slow = scene.slow ?? 1, start = from * 1000, epoch = hello.time
  const clip = (ms: number) => (ms - start) / 1000 / slow
  const drawn = (c: number) => start + Math.round(c * FPS) * slow * 1000 / FPS
  // A fall is seen only if the victim is standing in the frame before the kill event, so the event goes out just
  // ahead of its frame and the dead rows reach the interpolated clock in that same frame.
  const early = 16 * slow
  const deathMs = (p: StagedPlayer) => p.dies === undefined ? Infinity : drawn(p.dies) - INTERP_DELAY_MS - early
  const match: MatchInfo = { ...hello.match, phase: 'live', endsAt: epoch + 600000, weatherSeed: 0, teams: [0, 0], limit: 0 }
  delete match.economy
  const rows: [number, ServerMsg][] = [
    // the client does not draw the player with its own id, so the camera takes one no staged player has
    [0, { ...hello, id: Math.max(...scene.players.map(p => p.id)) + 1, roster: scene.players.map(p => [p.id, p.name, p.color, p.team ?? -1, 1]), match,
      spectator: { kind: 'watching', team: -1 } }],
    [1, spectators],
  ]
  const stamps = new Set<number>()
  for (let ms = 2; ms <= seconds * 1000 + 100; ms += 50) stamps.add(ms)
  for (const p of scene.players) if (p.dies !== undefined) stamps.add(deathMs(p) - 1).add(deathMs(p))
  for (const ms of [...stamps].toSorted((a, b) => a - b)) {
    const c = clip(ms)
    const ps = scene.players.map(p => {
      const dead = ms >= deathMs(p), t = dead ? clip(deathMs(p) - 1) : c
      const at = p.pos(t), eye = add(at, [0, STAND_EYE, 0]), target = p.aim?.(t)
      return [p.id, ...at.map(round), round(p.yaw ? p.yaw(t) : target ? yawTo(eye, target) : 0),
        round(!p.yaw && target ? pitchTo(eye, target) : 0),
        dead ? 0 : RF_ALIVE | RF_GROUND | value(p.flags ?? 0, t), value(p.weapon, t), 0]
    })
    // Colleagues are drawn from the newest row and not the interpolated clock, so they get the delayed position.
    const lc = (scene.colleagues ?? []).map(({ leader, pos }) => {
      const t = clip(ms - INTERP_DELAY_MS), at = pos(t)
      return [1, leader, ...at.map(round), round(yawTo(at, pos(t + 0.1)))]
    })
    rows.push([ms, { t: 'snap', time: epoch + ms, ack: -1, me: null, ps, ad: [], fl: [], bm: [],
      lu: scene.mode === 'almoco' ? [0, epoch + 600000] : [], lc, su: [], lb: [],
      ...(scene.holder ? { ca: { kind: 'held', holder: scene.holder, sinceMs: epoch, frenzyUntilMs: 0 } } : {}) }])
  }
  const world = new CollisionWorld(mapOf(scene.map))
  const player = (id: number) => {
    const found = scene.players.find(p => p.id === id)
    if (!found) throw Error('No staged player ' + id)
    return found
  }
  for (const shot of scene.shots ?? []) {
    const by = player(shot.by), victim = shot.to === undefined ? undefined : player(shot.to)
    const hit = shot.kill ? victim : undefined
    const ms = hit ? drawn(shot.at) - early : start + shot.at * slow * 1000
    const seen = clip(hit ? deathMs(hit) - 1 : ms - INTERP_DELAY_MS)
    const eye = add(by.pos(seen), [0, STAND_EYE, 0])
    let dir = norm(shot.dir ?? sub(by.aim?.(seen) ?? add(eye, [1, 0, 0]), eye))
    if (shot.miss) {
      const [side, up] = shot.miss, r = norm([-dir[2], 0, dir[0]])
      dir = norm([dir[0] + r[0] * side, dir[1] + up, dir[2] + r[2] * side])
    }
    const reach = world.trace(...eye, ...dir, 2600)?.t ?? 2600
    const end = hit ? add(hit.pos(seen), [0, shot.blast ? 20 : shot.headshot ? 64 : 42, 0])
      : add(eye, [dir[0] * reach, dir[1] * reach, dir[2] * reach])
    const weapon = value(by.weapon, seen) as Extract<GameEvent, { k: 'blast' }>['w']
    const events: GameEvent[] = []
    if (shot.blast) events.push({ k: 'blast', by: by.id, w: weapon, at: { x: round(end[0]), y: round(end[1]), z: round(end[2]) } })
    events.push({ k: 'shot', id: by.id, w: weapon, o: eye.map(round), e: end.map(round), h: 0 })
    if (hit) events.push({ k: 'kill', by: by.id, to: hit.id, w: weapon, hs: shot.headshot ? 1 : 0, streak: 1 })
    rows.push([ms, { t: 'ev', e: events }])
  }
  return rows.toSorted((a, b) => a[0] - b[0]).map(([ms, message]) => [ms, JSON.stringify(message)])
}

/** What would spoil the picture: a camera or player inside the map, a player in lava, hidden or cut off. */
export function stageProblems(scene: Scene) {
  const map = mapOf(scene.map), world = new CollisionWorld(map), found: string[] = []
  const edges = scene.edges ?? { left: -0.95, right: 0.95, y: 0.95 }
  const shows = scene.shows ?? ((c, id) => c < (scene.players.find(p => p.id === id)?.dies ?? Infinity) + 0.3)
  const clear = (from: Vec, to: Vec) => {
    const d = sub(to, from), length = Math.hypot(...d)
    return !world.trace(...from, ...norm(d), length - 6)
  }
  for (let c = 0; c <= scene.seconds + 0.001; c += 0.1) {
    const camera = scene.camera(c), { eye } = camera, at = c.toFixed(1)
    if (world.hullOverlaps(eye[0], eye[1] - 8, eye[2], 16)) found.push('camera inside the map at ' + at)
    const walkers = [...scene.players.map(p => ({ id: p.id, feet: p.pos(c) })),
      ...(scene.colleagues ?? []).map(q => ({ id: 0, feet: q.pos(c) }))]
    for (const { id, feet } of walkers) {
      const [x, y, z] = feet, who = (id || 'colleague') + ' at ' + at
      if (!id || shows(c, id)) {
        if (Math.abs(world.groundBelow(x, y + 24, z, 10) - y) > 6) found.push('off the floor: ' + who)
        if (world.hullOverlaps(x, y + 2, z, 70)) found.push('inside the map: ' + who)
        if (lavaAt(map, x, y, z)) found.push('in lava: ' + who)
      }
      if (!id || !shows(c, id)) continue
      if ([14, 44, 64].some(h => !clear(eye, add(feet, [0, h, 0])))) found.push('hidden: ' + who)
      const view = project(camera, add(feet, [0, 44, 0]))
      if (view.depth < 0 || view.x < edges.left || view.x > edges.right || Math.abs(view.y) > edges.y) found.push('out of frame: ' + who)
    }
  }
  return found
}

/** The staged scene as a shot: the overview camera follows `camera` frame by frame. */
export function stagedShot(scene: Scene): Shot {
  const from = 1.5
  const cam = Array.from({ length: Math.round(scene.seconds * FPS) + 1 }, (_, i): Key => {
    const { eye, target, fov } = scene.camera(i / FPS)
    return [i / FPS, round(eye[0]), round(eye[1]), round(eye[2]), round(target[0]), round(target[1]), round(target[2]), round(fov)]
  })
  return { stage: seconds => stageRows(scene, from, seconds), from, slow: scene.slow, cam, css: CSS, setup: H.over, warmup: 0.2 }
}
