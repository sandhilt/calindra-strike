import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { closing } from './closing.ts'
import { probe } from './io.ts'

export async function windowsPath(file: string) {
  return (await probe('wslpath', ['-w', file])).stdout.trim()
}

async function script(name: string) {
  return ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', await windowsPath(join(import.meta.dirname, name + '.ps1'))]
}

// WSL may have a different loopback device. Forward CDP through Windows stdio.
export async function gpuPage(chrome: string, run: (port: number) => Promise<void>) {
  const tag = 'strike-film-' + randomUUID()
  const children = new Set<ChildProcess>()
  const relay = await script('relay')
  const stop = await script('win-end')
  const server = createServer()
  const start = [...(await script('win-start')), await windowsPath(chrome), tag]
  let started: Promise<unknown> | undefined
  const close = async () => {
    // Windows Chrome is detached from this process: wait for a start in flight, or it appears after the cleanup.
    await started?.catch(() => {})
    server.close()
    for (const child of children) child.kill()
    // A hung cleanup must not lose a finished shot: kill it after 15 s and ignore the failure.
    await probe('powershell.exe', [...stop, tag], { timeout: 15000, killSignal: 'SIGKILL' }).catch(() => {})
  }
  await closing(close, async () => {
    const starting = probe('powershell.exe', start)
    started = starting
    const { stdout } = await starting
    const port = stdout.trim()
    if (!/^\d+$/.test(port)) throw Error('Invalid Windows CDP port')
    server.on('connection', (socket) => {
      const child = spawn('powershell.exe', [...relay, port], { stdio: ['pipe', 'pipe', 'inherit'] })
      children.add(child)
      socket.setNoDelay().pipe(child.stdin)
      child.stdout.pipe(socket)
      child.stdin.on('error', () => socket.destroy())
      child.on('error', () => socket.destroy())
      child.on('exit', () => {
        children.delete(child)
        socket.destroy()
      })
      socket.on('error', () => socket.destroy())
      socket.on('close', () => child.kill())
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Missing relay')
    await run(address.port)
  })
}
