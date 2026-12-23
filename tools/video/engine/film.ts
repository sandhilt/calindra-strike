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

export type Shot = ({ viewer: string } | { match: Match } | { replay: string }) & {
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

export async function film(o: Options, timeline: Timeline, shots: Record<string, Shot>, stills: boolean) {
  const { createServer } = createRequire(join(client, 'package.json'))('vite')
  const server = await createServer({
    root: client,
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
    for (const [i, cut] of timeline.cuts.entries()) {
      const shot = shots[cut.shot]
      console.log(cut.shot, cut.frames, 'frames')
      const dir = join(o.out, 'frames-' + i)
      mkdirSync(dir, { recursive: true })
      await page(o, async (tab) => {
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
        if (!('viewer' in shot)) {
          const duration = elapsed(cut.first + cut.frames)
          const rows = 'match' in shot ? record(shot.match, duration) : recording(o.out, shot.replay)
          if (rows[rows.length - 1][0] < duration * 1000 - 200) throw Error('Short recording for ' + cut.shot)
          if ('match' in shot) writeFileSync(join(o.out, i + '.json'), JSON.stringify(rows))
          source += replay(rows)
        }
        await tab.send('Page.addScriptToEvaluateOnNewDocument', { source })
        await tab.send('Page.navigate', { url: url + ('viewer' in shot ? '?viewer&' + shot.viewer : '') })
        if (!('viewer' in shot)) {
          await until(() => tab.eval('!!document.querySelector("#nick")'))
          await tab.eval(`document.querySelector("#nick").value="Camera";
            [...document.querySelectorAll("button")].find(b=>b.textContent==="só assistir").click()`)
          await until(() => tab.eval('!!document.querySelector(".game canvas")'))
        } else {
          await until(() => tab.eval('document.title==="viewer:ready"'))
        }
        await tab.eval(
          `document.head.append(Object.assign(document.createElement("style"),{textContent:${JSON.stringify(shot.css ?? '')}}));__clock.freeze()`,
        )
        if (shot.cam) await tab.eval(cameraHook)
        for (let ms = 0; ms < from * 1000; ms += 100) {
          await tab.eval(
            `window.elapsed=${ms};window.pump?.(elapsed);__clock.step(${Math.min(100, from * 1000 - ms)})`,
          )
        }
        const actions = (shot.actions ?? []).toSorted((a, b) => a.at - b.at)
        for (let frame = -cut.first; frame < cut.frames; frame++) {
          const time = (frame + cut.first) / FPS
          while (actions.length && actions[0].at <= time) {
            const action = actions.shift()
            if (action) await tab.eval(action.js)
          }
          const camera = shot.cam ? cameraAt(shot.cam, time) : null
          await tab.eval(
            `window.__cam=${JSON.stringify(camera)};window.elapsed=${elapsed(frame + cut.first) * 1000};window.pump?.(elapsed);__clock.step(${stepMs})`,
          )
          if (frame < 0) continue
          if (!stills || [0, Math.floor(cut.frames / 2), cut.frames - 1].includes(frame)) {
            writeFileSync(join(dir, frame + '.jpg'), await tab.capture('jpeg'))
          }
        }
      })
      if (!stills)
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
    }
  } finally {
    await server.close()
  }
}
