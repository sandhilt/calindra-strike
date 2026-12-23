import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { capture } from '../../../engine/recording.ts'

export const out = 'tools/video/out/novidades-upstream'
const origin = 'http://127.0.0.1:5273'

// Recreate the live rooms used by the prototype's record.mjs spectator.
export async function bots(mode: string, map: string, players: number) {
  mkdirSync(out, { recursive: true })
  const port = 7469
  const host = '127.0.0.1:' + port
  const server = spawn(process.execPath, ['server/src/index.ts'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), ALLOWED_ORIGINS: origin,
      GAME_MODES: mode, GAME_MAPS: map, WARMUP_MIN_PLAYERS: '1', MATCH_SECONDS: '300',
      BOT_FILL: String(players), IDLE_KICK: '0', READY_KICK: '0' },
    stdio: 'inherit',
  })
  try {
    for (let i = 0; i < 100; i++) {
      await sleep(100)
      if (server.exitCode !== null) throw Error('Recording server failed')
      if (await fetch('http://' + host + '/health').then(r => r.ok, () => false)) break
    }
    const pilot = spawn(process.execPath, ['tools/bots.ts', '1', 'ws://' + host + '/ws', origin], { stdio: 'inherit' })
    try {
      await sleep(5000)
      await capture(out, mode, port, 118, origin)
    } finally {
      pilot.kill()
    }
  } finally {
    server.kill()
  }
}
