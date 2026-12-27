// Records a scripted pick-up on a throwaway LMS server: node tools/video/episodes/novidades-upstream/recorders/act-pick7.ts. Output tools/video/out/novidades-upstream/match-xpick7.json, rows [ms, message] like act.ts.
// The scripted player A hunts a stationary dummy B (no bots: they shoot back and would kill A), B dies and leaves a bag,
// A walks to it, stands and takes it with one press of USE. C is a second stationary dummy so the round outlives B.
import { mkdirSync } from 'node:fs'
import { startServer } from './server.ts'
import type { Message } from './types.ts'
import { saveTake } from '../../../engine/recording.ts'
import { PROTOCOL_VERSION, getMaps, CollisionWorld } from '../../../../../shared/src/index.ts'
import { GameSession } from '../../../../../tools/mcp/session.ts'

mkdirSync('tools/video/out/novidades-upstream', { recursive: true })

const ORIGIN = 'http://127.0.0.1:5273', PORT = 7461, OUT = 'tools/video/out/novidades-upstream/match-xpick7.json', LOG = 'tools/video/out/novidades-upstream/server-pick7.log'
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), kids: import('node:child_process').ChildProcess[] = []
const env = { PORT: '' + PORT, ALLOWED_ORIGINS: ORIGIN, GAME_MODES: 'lms', GAME_MAPS: 'escritorio', WARMUP_MIN_PLAYERS: '1', MATCH_SECONDS: '300', PODIUM_SECONDS: '5', BOT_FILL: '0', IDLE_KICK: '0', READY_KICK: '0', ZPC_ENABLED: '0' }
kids.push(await startServer(env, LOG))
const url = 'ws://127.0.0.1:' + PORT + '/ws'
const rows: [number, Message][] = [], marks: Record<string, unknown> = {}
let t0 = 0
const now = () => performance.now()
const keep = (m: Message) => {
  const n = now(); t0 ||= n
  if (m.t !== 'pong') rows.push([Math.round((n - t0) * 10) / 10, m])
}
const T = () => Math.round(now() - t0) / 1000
function stop(msg: string): never {
  if (msg === 'ok') saveTake(OUT, rows)
  const kinds: Record<string, number> = {}
  for (const [, m] of rows) kinds[m.t] = (kinds[m.t] ?? 0) + 1
  const lbs = rows.filter(([, m]) => m.t === 'snap').map(([t, m]) => [t, (m.lb ?? []).map(b => b[0])] as const)
  console.log(msg, 'rows', rows.length, JSON.stringify(kinds), 'marks', JSON.stringify(marks), 'bagSeen', lbs.find(([, ids]) => ids.length)?.[0], 'bagLast', lbs.findLast(([, ids]) => ids.length)?.[0])
  for (const k of kids) k.kill()
  process.exit(msg === 'ok' ? 0 : 1)
}
const ws = new WebSocket(url, { headers: { Origin: ORIGIN } })
ws.onclose = () => stop('disconnected')
ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'camera', color: 0, primary: 2, code: '', token: '', spectate: true }))
ws.onmessage = e => {
  const m = JSON.parse(String(e.data))
  keep(m)
  if (m.t === 'welcome' && m.spectator?.kind === 'choosing') ws.send(JSON.stringify({ t: 'watch', team: 0 }))
}
setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ t: 'ping', c: performance.now() })), 2000)
const mk = (skill = 0.7) => new GameSession({ url, origin: ORIGIN, skill, random: Math.random, clock: { now: () => Date.now(), setInterval, clearInterval }, connect: (u, o) => new WebSocket(u, { headers: { Origin: o } }) })
const A = mk(), B = mk(0), C = mk()
const view = (s: GameSession) => s.requirePlaying().view
const me = (s: GameSession) => {
  const self = view(s).self
  if (!self) throw new Error('no body in the world')
  return self
}
const alive = (s: GameSession) => (view(s).self?.health ?? 0) > 0
async function until<T>(fn: () => T, ms: number, label: string) {
  for (let t = 0; t < ms; t += 50) {
    const v = fn()
    if (v) return v
    await sleep(50)
  }
  throw new Error('timeout ' + label)
}
setTimeout(() => stop('time'), 170_000)
try {
  await B.join({ name: 'Alvo', color: 3, primary: 4, code: '' })
  await C.join({ name: 'Parado', color: 7, primary: 2, code: '' })
  await A.join({ name: 'Estagiário', color: 5, primary: 3, code: '' })
  setInterval(() => { for (const s of [A, B, C]) try { s.markPresent() } catch {} }, 3000)
  await until(() => view(A).elimination?.kind === 'playing' && alive(A), 90_000, 'round')
  marks.round = T()
  for (const s of [A, B, C]) s.setIntent({ kind: 'idle' })
  const bid = view(B).id
  // The victim stands still where it spawned (an idle bot never fires). The winner walks to a clear spot 300 units from it
  // and its walk bot shoots the victim at first sight, so the bag lands 300 units from the winner.
  const map = getMaps().find(m => m.id === 'escritorio')
  if (!map) throw new Error('no escritorio map')
  const world = new CollisionWorld(map)
  const a0 = me(A), b0 = me(B)
  const freeSpot = (x: number, z: number) => [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]].every(([dx, dz]) => !world.trace(x, 40, z, dx, 0, dz, 60))
  const base = Math.atan2(a0.z - b0.z, a0.x - b0.x) * 180 / Math.PI
  let W: { x: number; z: number } | null = null
  for (const off of [0, 15, -15, 30, -30, 45, -45, 60, -60, 90, -90, 120, -120, 180]) {
    const r = (base + off) * Math.PI / 180, x = b0.x + 300 * Math.cos(r), z = b0.z + 300 * Math.sin(r)
    if (freeSpot(x, z)) { W = { x, z }; break }
  }
  if (!W) throw new Error('no clear spot 300 units from the victim')
  marks.aAt = [Math.round(a0.x), Math.round(a0.z)]; marks.bAt = [Math.round(b0.x), Math.round(b0.z)]; marks.wAt = [Math.round(W.x), Math.round(W.z)]
  const pre = new Set(view(A).loot.map(b => b.id))
  marks.attack = T()
  const hasBag = () => view(A).loot.find(b => !pre.has(b.id) && Math.hypot(b.x - b0.x, b.z - b0.z) < 120)
  await A.setIntentWhenReady({ kind: 'moveTo', x: W.x, z: W.z })
  await until(() => { if (!alive(A)) throw new Error('player A died'); const v = view(A).self; return hasBag() || (v && Math.hypot(v.x - W.x, v.z - W.z) < 40) }, 30_000, 'walk').catch(() => null)
  A.setIntent({ kind: 'idle' })
  let bag = hasBag() ?? null
  for (let k = 0; k < 8 && !bag; k++) {
    const tgt = me(B)
    A.aim({ x: tgt.x, y: 40, z: tgt.z })
    A.fire(1000)
    bag = await until(() => { if (!alive(A)) throw new Error('player A died'); return hasBag() }, 1100, 'bag').catch(() => null)
  }
  if (!bag) throw new Error('no bag')
  marks.bagAppears = T(); marks.bagAt = [Math.round(bag.x), Math.round(bag.z)]
  const aKill = me(A); marks.aKill = [Math.round(aKill.x), Math.round(aKill.z)]
  A.setIntent({ kind: 'idle' })
  await A.setIntentWhenReady({ kind: 'moveTo', x: bag.x, z: bag.z })
  await until(() => { if (!alive(A)) throw new Error('player A died on the way'); const s = view(A).self; return s && Math.hypot(s.x - bag.x, s.z - bag.z) < 30 }, 60_000, 'arrive')
  marks.arrive = T()
  const res = await A.use(1000)
  marks.take = T()
  console.log('use', JSON.stringify(res), 'round', view(A).elimination?.number, 'alive', view(A).elimination?.alive)
  await sleep(800)
  stop('outcome' in res ? String(res.outcome) : 'no outcome')
} catch (e) {
  console.log(e)
  stop('error')
}
