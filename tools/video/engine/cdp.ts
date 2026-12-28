import { closing } from './closing.ts'
import { gpuPage } from './windows.ts'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import type { Options } from './io.ts'

export async function until(test: () => Promise<unknown>) {
  for (let i = 0; i < 600; i++) {
    if (await test()) return
    await pause(100)
  }
  throw Error('Browser readiness timeout')
}

export async function page(o: Options, run: (tab: Tab) => Promise<void>) {
  if (o.gpu) return gpuPage(o.gpu, port => connect(port, run))
  const profile = mkdtempSync(join(o.out, 'chrome-'))
  const child = spawn(o.browser, browserArgs(profile), { stdio: 'inherit', cwd: o.out })
  const close = async () => {
    await stop(child)
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
  }
  await closing(close, async () => {
    await once(child, 'spawn')
    const file = join(profile, 'DevToolsActivePort')
    await until(async () => {
      if (child.exitCode !== null || child.signalCode) throw Error('Browser exited: ' + (child.signalCode ?? child.exitCode))
      return existsSync(file) && readFileSync(file, 'utf8').includes('\n')
    })
    await connect(Number(readFileSync(file, 'utf8').split('\n')[0]), run)
  })
}

// Every browser has its own profile and lets the system pick its debugging port (0). Films running side by side
// that drew ports from one small range once shared a browser and mixed their frames.
export function browserArgs(profile: string) {
  return ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--disable-background-networking', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank']
}

async function stop(child: ChildProcess) {
  if (child.pid === undefined || child.exitCode !== null || child.signalCode) return
  const closed = once(child, 'close')
  child.kill()
  const timeout = setTimeout(() => child.kill('SIGKILL'), 3000)
  try { await closed } finally { clearTimeout(timeout) }
}

async function connect(port: number, run: (tab: Tab) => Promise<void>) {
  let socket: WebSocket | undefined
  try {
    const response = await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })
    const target = await response.json()
    if (!target || typeof target !== "object" || !("webSocketDebuggerUrl" in target) || typeof target.webSocketDebuggerUrl !== "string") throw Error("Missing CDP target")
    const url = new URL(target.webSocketDebuggerUrl)
    url.host = '127.0.0.1:' + port
    socket = new WebSocket(url)
    await once(socket, 'open', { signal: AbortSignal.timeout(10000) })
    const tab = new Tab(socket)
    await tab.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
    await run(tab)
  } finally {
    socket?.close()
  }
}

export class Tab {
  socket: WebSocket
  id = 0
  constructor(socket: WebSocket) { this.socket = socket }

  // Commands run serially, unsolicited protocol events have no request id.
  send(method: string, params = {}): Promise<{ data: string, result: { value: unknown } }> {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Timeout ' + method)), 60000)
      this.socket.onmessage = event => {
        const reply = JSON.parse(String(event.data))
        if (reply.id !== id) return
        clearTimeout(timeout)
        const error = reply.error ?? reply.result?.exceptionDetails
        if (error) reject(Error(JSON.stringify(error)))
        else resolve(reply.result)
      }
      this.socket.send(JSON.stringify({ id, method, params }))
    })
  }

  async eval(expression: string) {
    const reply = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    return reply.result.value
  }

  async capture(format: 'png' | 'jpeg') {
    const reply = await this.send('Page.captureScreenshot', { format })
    return Buffer.from(reply.data, 'base64')
  }
}

// Keep startup on real time. Once the scene is ready, advance animation only
// when the previous frame has been captured, even on a slow software GPU.
export const CLOCK = `(() => {
  const now = performance.now.bind(performance)
  const request = window.requestAnimationFrame.bind(window)
  const RealDate = Date
  const epoch = RealDate.now() - now()
  let frozen = false, time = 0, id = 0
  const queue = new Map()
  performance.now = () => frozen ? time : now()
  const wall = () => epoch + performance.now()
  window.Date = class extends RealDate {
    constructor(...args) { args.length ? super(...args) : super(wall()) }
    static now() { return wall() }
  }
  window.requestAnimationFrame = callback => {
    const key = ++id
    queue.set(key, callback)
    if (!frozen) request(t => {
      if (!frozen && queue.delete(key)) callback(t)
    })
    return key
  }
  window.cancelAnimationFrame = key => queue.delete(key)
  window.__clock = {
    now: () => time,
    freeze() { time = now(); frozen = true },
    step(ms) {
      time += ms
      const callbacks = [...queue.values()]
      queue.clear()
      for (const callback of callbacks) callback(time)
      for (const animation of document.getAnimations()) {
        animation.pause()
        animation.currentTime = (animation.currentTime ?? 0) + ms
      }
    }
  }
})()`
