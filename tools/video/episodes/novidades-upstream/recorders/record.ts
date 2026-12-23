import { startServer } from './server.ts'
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
  const server = await startServer({ PORT: String(port), ALLOWED_ORIGINS: origin,
      GAME_MODES: mode, GAME_MAPS: map, WARMUP_MIN_PLAYERS: '1', MATCH_SECONDS: '300',
      BOT_FILL: String(players), IDLE_KICK: '0', READY_KICK: '0' })
  try {
    const pilot = spawn(process.execPath, ['tools/bots.ts', '1', 'ws://' + host + '/ws', origin], { env: { BOT_RECONNECT: '0' }, stdio: 'inherit' })
    process.once('exit', () => pilot.kill())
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
