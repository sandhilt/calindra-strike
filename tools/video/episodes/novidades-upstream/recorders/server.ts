import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createWriteStream } from 'node:fs'
import { createServer } from 'node:net'

export async function startServer(env: NodeJS.ProcessEnv & { PORT: string }, log?: string) {
  const host = '127.0.0.1'
  const probe = createServer()
  probe.listen(Number(env.PORT), host)
  await once(probe, 'listening')
  await new Promise<void>(resolve => probe.close(() => resolve()))

  const child = spawn(process.execPath, ['server/src/index.ts'], {
    env: { ...env, HOST: host }, stdio: ['ignore', 'pipe', 'inherit'],
  })
  if (log) child.stdout.pipe(createWriteStream(log))
  process.once('exit', () => child.kill())
  // Only the child's listen callback proves ownership if another process wins the bind race.
  child.once('exit', (code, signal) => {
    if (!child.killed) {
      console.error('Recording server exited early', signal ?? code)
      process.exit(1)
    }
  })
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Recording server startup timeout')), 15000)
      let output = ''
      child.once('error', error => {
        clearTimeout(timeout)
        reject(error)
      })
      child.stdout.setEncoding('utf8').on('data', function check(chunk: string) {
        output += chunk
        if (!serverListening(output, env.PORT)) return
        child.stdout.off('data', check)
        clearTimeout(timeout)
        resolve()
      })
    })
    return child
  } catch (error) {
    child.kill()
    throw error
  }
}

export function serverListening(output: string, port: string) {
  return output.includes('calindra-strike server on 127.0.0.1:' + port + ' ')
}
