import { once } from 'node:events'
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { PROTOCOL_VERSION } from '../../../shared/src/constants.ts'
import type { ServerMsg } from '../../../shared/src/protocol.ts'
import { safeId } from '../engine/timeline.ts'

const file = (out: string, id: string) => join(out, 'match-' + safeId(id) + '.json')

export function recording(out: string, id: string, transform?: 'flaglessTdm'): [number, string][] {
  const rows: [number, unknown][] = JSON.parse(readFileSync(file(out, id), 'utf8'))
  const messages: [number, string][] = rows.map(([ms, data]) => [
    ms,
    typeof data === 'string' ? data : JSON.stringify(data),
  ])
  if (!messages.length || JSON.parse(messages[0][1]).t !== 'welcome') throw Error('Missing spectator welcome')
  if (transform === 'flaglessTdm') {
    for (const row of messages) {
      const message: ServerMsg = JSON.parse(row[1])
      if (message.t === 'welcome' || message.t === 'match') message.match.mode = 'tdm'
      else if (message.t === 'snap') message.fl = []
      else continue
      row[1] = JSON.stringify(message)
    }
  }
  return messages
}

export async function capture(out: string, id: string, port: number, seconds: number, origin: string) {
  const path = file(out, id)
  if (!(seconds > 0 && Number.isFinite(seconds))) throw Error('Invalid recording duration')
  const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws', { headers: { Origin: origin } })
  const rows: [number, string][] = []
  let start = 0
  const ping = setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'ping', c: performance.now() }))
  }, 2000)
  try {
    await once(ws, 'open', { signal: AbortSignal.timeout(10000) })
    ws.onmessage = (event) => {
      const data = String(event.data)
      if (JSON.parse(data).t === 'pong') return
      start ||= performance.now()
      rows.push([performance.now() - start, data])
    }
    ws.send(
      JSON.stringify({
        t: 'hello',
        v: PROTOCOL_VERSION,
        name: 'Camera',
        color: 0,
        primary: 2,
        code: '',
        token: '',
        spectate: true,
      }),
    )
    const abort = new AbortController()
    ws.onclose = () => abort.abort()
    await wait(seconds * 1000, undefined, { signal: abort.signal })
    if (!rows.length || JSON.parse(rows[0][1]).t !== 'welcome') throw Error('Spectator rejected')
    saveTake(path, rows)
  } finally {
    clearInterval(ping)
    ws.close()
  }
}

export function saveTake(path: string, rows: [number, string | { t: string }][]) {
  const first = rows[0]?.[1]
  if ((typeof first === 'string' ? JSON.parse(first) : first)?.t !== 'welcome' ||
      !rows.some(([, data]) => (typeof data === 'string' ? JSON.parse(data) : data).t === 'snap'))
    throw Error('Incomplete recording')
  const temp = path + '.' + crypto.randomUUID() + '.tmp'
  try {
    writeFileSync(temp, JSON.stringify(rows), { flag: 'wx' })
    renameSync(temp, path)
  } finally {
    rmSync(temp, { force: true })
  }
}
