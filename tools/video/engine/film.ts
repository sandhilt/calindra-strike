import { createRequire } from 'node:module'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { CLOCK, page, until } from './cdp.ts'
import { record, replay, type Match } from './scripted-players.ts'
import { client, encode, type Options } from './io.ts'
import { FPS, type Timeline } from './timeline.ts'

export type Shot = ({ viewer: string } | { match: Match }) & {
  css?: string
  actions?: { at: number, js: string }[]
}

export async function film(o: Options, timeline: Timeline, shots: Record<string, Shot>, stills: boolean) {
  const { createServer } = createRequire(join(client, 'package.json'))('vite')
  const server = await createServer({
    root: client, configFile: false, envFile: false, cacheDir: join(o.out, 'vite'),
    define: { __BUILD_COMMIT__: JSON.stringify('video'), 'import.meta.env.VITE_GAME_SERVER': JSON.stringify('ws://localhost/ws') },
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
      await page(o, async tab => {
        let source = CLOCK + `;
          const fetchResource = window.fetch.bind(window)
          window.fetch = (url, options) => String(url).endsWith("/status")
            ? Promise.resolve(new Response("", {status: 503}))
            : fetchResource(url, options)
        `
        if ('match' in shot) {
          const rows = record(shot.match, cut.frames / FPS)
          writeFileSync(join(o.out, i + '.json'), JSON.stringify(rows))
          source += replay(rows)
        }
        await tab.send('Page.addScriptToEvaluateOnNewDocument', { source })
        await tab.send('Page.navigate', { url: url + ('viewer' in shot ? '?viewer&' + shot.viewer : '') })
        if ('match' in shot) {
          await until(() => tab.eval('!!document.querySelector("#nick")'))
          await tab.eval(`document.querySelector("#nick").value="Camera";
            [...document.querySelectorAll("button")].find(b=>b.textContent==="só assistir").click()`)
          await until(() => tab.eval('!!document.querySelector(".game canvas")'))
        } else {
          await until(() => tab.eval('document.title==="viewer:ready"'))
        }
        await tab.eval(`document.head.append(Object.assign(document.createElement("style"),{textContent:${JSON.stringify(shot.css ?? '')}}));__clock.freeze()`)
        const actions = (shot.actions ?? []).toSorted((a,b) => a.at - b.at)
        for (let frame = 0; frame < cut.frames; frame++) {
          while (actions.length && actions[0].at <= frame / FPS) {
            const action = actions.shift()
            if (action) await tab.eval(action.js)
          }
          await tab.eval(`window.elapsed=${frame * 1000 / FPS};window.pump?.(elapsed);__clock.step(${1000 / FPS})`)
          if (!stills || [0, Math.floor(cut.frames / 2), cut.frames - 1].includes(frame)) {
            writeFileSync(join(dir, frame + '.jpg'), await tab.capture('jpeg'))
          }
        }
      })
      if (!stills) await encode(o, ['-framerate', String(FPS), '-i', join(dir, '%d.jpg'), '-frames:v', String(cut.frames),
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', i + '.mp4'])
    }
  } finally {
    await server.close()
  }
}
