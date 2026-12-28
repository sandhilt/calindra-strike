import { Game } from '../../../server/src/game.ts'
import { TICK_MS } from '../../../shared/src/constants.ts'

export type Actor = { name: string, input: (seconds: number) => { buttons: number, yaw: number, pitch?: number } }
export type Match = { map: string, actors: Actor[] }

// Run the authoritative server in process. No listener, operator config or external match.
export function record(match: Match, seconds: number) {
  let seed = 42
  const game = new Game({ maxPlayers: match.actors.length, matchMs: 60000 + seconds * 1000,
    podiumMs: 5000, warmupMinPlayers: match.actors.length + 1, maps: [match.map], modes: 'ffa',
    random: () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32 })
  const actors = match.actors.map(({ name, input }, i) => {
    const player = game.join(name, i, 2, () => {})
    if (typeof player === 'string') throw Error(player)
    return { player, input }
  })
  game.startMatch()
  const rows: [number, string][] = []
  const camera = game.spectate('Camera', data => rows.push([game.now(), data]))
  if (typeof camera === 'string') throw Error(camera)
  for (let seq = 1; seq <= Math.ceil(seconds * 1000 / TICK_MS); seq++) {
    for (const { player, input } of actors) {
      game.input(player, [{ seq, pitch: 0, weapon: 0, interp: game.now(), ...input(game.now() / 1000) }])
    }
    game.update()
  }
  return rows
}

export function replay(rows: ReturnType<typeof record>) {
  return `
    const rows = ${JSON.stringify(rows)}
    const epoch = JSON.parse(rows[0][1]).time
    window.__pump = () => window.pump(window.elapsed ?? 0)
    let next = 0, live
    window.pump = ms => {
      while (live && next < rows.length && rows[next][0] <= ms) live.emit(rows[next++][1])
    }
    // The client smooths each pong into its server clock, so a burst sets it: the page clock runs while the
    // page loads and warms up, and the replay does not. ms is the replay time the next drawn frame should show.
    window.__sync = ms => {
      for (let i = 0; i < 80; i++) live?.emit(JSON.stringify({ t: 'pong', c: performance.now(), s: epoch + ms }))
    }
    window.WebSocket = class extends EventTarget {
      static OPEN = 1
      readyState = 0
      constructor() {
        super()
        setTimeout(() => { this.readyState = 1; this.dispatchEvent(new Event('open')) }, 5)
      }
      emit(data) { this.dispatchEvent(new MessageEvent('message', { data })) }
      send(data) {
        const m = JSON.parse(data)
        if (m.t === 'hello') setTimeout(() => { live = this; this.emit(rows[next++][1]) }, 5)
        if (m.t === 'watch') this.emit(JSON.stringify({t:'spectate',state:{kind:'watching', team:m.team}}))
        if (m.t === 'radio') this.emit(JSON.stringify({t:'radio',id:JSON.parse(rows[0][1]).id,line:m.line}))
        if (m.t === 'ping') this.emit(JSON.stringify({ t: 'pong', c: m.c, s: epoch + (window.elapsed ?? 0) }))
      }
      close() { this.readyState = 3 }
    }
  `
}
