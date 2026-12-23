import { compose, type Composition } from './compose.ts'
import { cameraAt, cameraHook, type Key } from './camera.ts'
import { recording } from './recording.ts'
import type { Quality } from '../../../client/src/game/render/quality.ts'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { CLOCK, page, until } from './cdp.ts'
import { record, replay, type Match } from './scripted-players.ts'
import { client, encode, type Options } from './io.ts'
import { FPS, type Timeline } from './timeline.ts'

export type Shot = ({ viewer: string } | { match: Match } | { replay: string; transform?: 'flaglessTdm'; player?: boolean } | { compose: Composition } | { lobby: true }) & {
  setup?: string
  warmup?: number
  each?: string
  quality?: Quality
  cam?: Key[]
  slow?: number
  from?: number
  css?: string
  actions?: { at: number; js: string }[]
}

export function shotTiming({ slow: speed = 1, from = 0, cam }: Shot) {
  if (!Number.isFinite(speed) || speed <= 0 || !Number.isFinite(from) || from < 0)
    throw Error('Invalid shot timing')
  if (cam) {
    if (!cam.length) throw Error('Empty camera track')
    for (const [i, key] of cam.entries()) {
      if (!key.every(Number.isFinite) || key.length !== cam[0].length || key[0] < 0 || (i && key[0] <= cam[i-1][0]))
        throw Error('Invalid camera key ' + i)
    }
  }
  return { from, stepMs: 1000 * speed / FPS, elapsed: (frame: number) => from + frame * speed / FPS }
}

export function validateShot(shots: Record<string, Shot>, id: string, path: string[] = []) {
  if (!Object.hasOwn(shots, id)) throw Error('Missing shot ' + id)
  if (path.includes(id)) throw Error('Circular composition ' + [...path, id].join(' -> '))
  const shot = shots[id]
  if ('compose' in shot) {
    for (const key of Object.keys(shot)) {
      if (key !== 'compose') throw Error('Composite shot ' + id + ' does not support ' + key + '. Set it on a source shot.')
    }
    for (const layer of shot.compose.layers) validateShot(shots, layer.shot, [...path, id])
  } else shotTiming(shot)
}

export async function film(o: Options, timeline: Timeline, shots: Record<string, Shot>, stills: boolean) {
  const { createServer } = createRequire(join(client, 'package.json'))('vite')
  const server = await createServer({
    root: client,
    plugins: [{
      name: 'video-day-cycle',
      transform(code: string, id: string) {
        if (id.endsWith('/day-cycle.ts')) return code.replace(/function dayCycleAt\([^)]*\)\s*\{/, '$& serverMs = globalThis.__tod ?? serverMs;')
      },
    }],
    configFile: false,
    envDir: false,
    cacheDir: join(o.out, 'vite'),
    define: {
      __BUILD_COMMIT__: JSON.stringify('video'),
      'import.meta.env.VITE_GAME_SERVER': JSON.stringify('ws://localhost/ws'),
    },
    server: { host: '127.0.0.1', port: 0, hmr: false, fs: { allow: [join(client, '..')] } },
  })
  try {
    await server.listen()
    const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
    async function render(i: string, cut: Timeline['cuts'][number], parents: string[]): Promise<string> {
      if (!Object.hasOwn(shots, cut.shot) || parents.includes(cut.shot)) throw Error('Invalid shot ' + cut.shot)
      const preview = stills && !parents.length
      const shot = shots[cut.shot]
      console.log(cut.shot, cut.frames, 'frames')
      const dir = join(o.out, 'frames-' + i)
      mkdirSync(dir, { recursive: true })
      if ('compose' in shot) {
        let index = 0
        await compose(o, shot.compose, dir, cut.first, cut.frames, preview,
          (shot, frames) => render(i + '-' + index++, { shot, frames, first: 0 }, [...parents, cut.shot]))
      } else await page(o, async (tab) => {
        const { from, stepMs, elapsed } = shotTiming(shot)
        let source =
          CLOCK +
          `;
          performance.setResourceTimingBufferSize(3000)
          localStorage.setItem('calindra-strike:settings:v1',JSON.stringify({name:'Camera',color:4,quality:${JSON.stringify(shot.quality ?? 'high')}}));
          const fetchResource = window.fetch.bind(window)
          window.fetch = (url, options) => String(url).endsWith("/status")
            ? Promise.resolve(new Response("", {status: 503}))
            : fetchResource(url, options)
        `
        if ('match' in shot || 'replay' in shot) {
          const duration = elapsed(cut.first + cut.frames)
          const rows = 'match' in shot ? record(shot.match, duration) : recording(o.out, shot.replay, shot.transform)
          if (rows[rows.length - 1][0] < duration * 1000 - 200) throw Error('Short recording for ' + cut.shot)
          if ('match' in shot) writeFileSync(join(o.out, i + '.json'), JSON.stringify(rows))
          source += replay(rows)
        }
        await tab.send('Page.enable') // without it Chrome ignores the script below
        await tab.send('Page.addScriptToEvaluateOnNewDocument', { source })
        await tab.send('Page.navigate', { url: url + ('viewer' in shot ? '?viewer&' + shot.viewer : '') })
        if ('match' in shot || 'replay' in shot) {
          await until(() => tab.eval('!!document.querySelector("#nick")'))
          await tab.eval(`document.querySelector("#nick").value="Camera";
            [...document.querySelectorAll("button")].find(b=>b.textContent==="${"player" in shot && shot.player ? "jogar agora" : "só assistir"}").click()`)
          await until(() => tab.eval('!!document.querySelector(".game canvas")'))
        } else if ('lobby' in shot) {
          await until(() => tab.eval('!!document.querySelector("#nick")'))
        } else {
          await until(() => tab.eval('document.title==="viewer:ready"'))
        }
        await tab.eval(
          `document.head.append(Object.assign(document.createElement("style"),{textContent:${JSON.stringify(shot.css ?? '')}}));__clock.freeze()`,
        )
        if (shot.cam || shot.setup || shot.each) {
          if (!('lobby' in shot)) await tab.eval(cameraHook)
          await tab.eval('__clock.step(33)')
        }
        for (let ms = 0; ms < from * 1000; ms += 100) {
          await tab.eval(
            `window.elapsed=${ms};window.pump?.(elapsed);__clock.step(${Math.min(100, from * 1000 - ms)})`,
          )
        }
        if ('player' in shot && shot.player) await tab.eval(`
          Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>document.querySelector('.game canvas')})
          document.dispatchEvent(new Event('pointerlockchange'))
          for(let i=0;i<6;i++){document.querySelector('.cs-ready')?.click();__pump();__clock.step(16)}
          document.dispatchEvent(new Event('pointerlockchange'))`)
        if (shot.setup) await tab.eval(shot.setup)
        for (let i = 0; i < Math.round((shot.warmup ?? 0) * FPS); i++) await tab.eval('__clock.step(1000/30)')
        const actions = (shot.actions ?? []).toSorted((a, b) => a.at - b.at)
        for (let frame = -cut.first; frame < cut.frames; frame++) {
          const time = (frame + cut.first) / FPS
          while (actions.length && actions[0].at <= time) {
            const action = actions.shift()
            if (action) await tab.eval(action.js)
          }
          const camera = shot.cam ? JSON.stringify(cameraAt(shot.cam, time)) : 'window.__cam'
          await tab.eval(
            `window.__cam=${camera};window.shotTime=${time};window.elapsed=${elapsed(frame + cut.first) * 1000};window.pump?.(elapsed);__clock.step(${stepMs})`,
          )
          if (shot.each) await tab.eval(shot.each)
          if (frame < 0) continue
          if (!preview || [0, Math.floor(cut.frames / 2), cut.frames - 1].includes(frame)) {
            writeFileSync(join(dir, frame + '.jpg'), await tab.capture('jpeg'))
          }
        }
      })
      if (!stills && !parents.length)
        await encode(o, [
          '-framerate',
          String(FPS),
          '-i',
          join(dir, '%d.jpg'),
          '-frames:v',
          String(cut.frames),
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-crf',
          '16',
          i + '.mp4',
        ])
      return dir
    }
    for (const [i, cut] of timeline.cuts.entries()) await render(String(i), cut, [])
  } finally {
    await server.close()
  }
}
