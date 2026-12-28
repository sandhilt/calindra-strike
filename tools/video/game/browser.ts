import type { Quality } from '../../../client/src/game/render/quality.ts'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { until, type Tab } from '../engine/cdp.ts'
import type { Shot } from '../engine/film.ts'
import { fileURLToPath } from 'node:url'

export const client = fileURLToPath(new URL('../../../client/', import.meta.url))
export type { Quality }
export const defaultOrigin = 'http://127.0.0.1:5273'

/** `tree` serves the client of another checkout, with its own installed packages. */
export function createGameServer(out: string, tree?: string) {
  const { createServer } = createRequire(join(client, 'package.json'))('vite')
  const root = tree ? join(resolve(tree), 'client') : client
  return createServer({
    root,
    plugins: [{
      name: 'video-day-cycle',
      transform(code: string, id: string) {
        if (id.endsWith('/day-cycle.ts')) return code.replace(/function dayCycleAt\([^)]*\)\s*\{/, '$& serverMs = globalThis.__tod ?? serverMs;')
      },
    }],
    configFile: false,
    envDir: false,
    cacheDir: join(out, tree ? 'vite-before' : 'vite'),
    define: {
      __BUILD_COMMIT__: JSON.stringify('video'),
      'import.meta.env.VITE_GAME_SERVER': JSON.stringify('ws://localhost/ws'),
    },
    server: { host: '127.0.0.1', port: 0, hmr: false, fs: { allow: [join(root, '..')] } },
  })
}

export function gameSetup(quality?: Quality) {
  return `;
    performance.setResourceTimingBufferSize(3000)
    localStorage.setItem('calindra-strike:settings:v1',JSON.stringify({name:'Camera',color:4,quality:${JSON.stringify(quality ?? 'high')}}));
    const fetchResource = window.fetch.bind(window)
    window.fetch = (url, options) => String(url).endsWith("/status")
      ? Promise.resolve(new Response("", {status: 503}))
      : fetchResource(url, options)
  `
}

// Rain, dust and snow gather around the camera the game passes in, so a filming camera elsewhere would see them as a distant cube.
export const weatherHook = `(async () => {
  const names = performance.getEntriesByType('resource').map(r => r.name)
  for (const [file, view] of [['/render/weather-view.ts','WeatherView'],['/render/snow.ts','SnowView']]) {
    const url = names.find(n => n.includes(file))
    if (!url) continue
    const proto = (await import(url))[view].prototype, update = proto.update
    proto.update = function(dt, camera, ...rest) {
      const c = window.__cam
      return update.call(this, dt, c ? {x:c[0],y:c[1],z:c[2]} : camera, ...rest)
    }
  }
})()`

export async function navigate(tab: Tab, port: number, shot: Exclude<Shot, { compose: unknown }>) {
  const url = 'http://127.0.0.1:' + port + '/'
  await tab.send('Page.navigate', { url: url + ('viewer' in shot ? '?viewer&' + shot.viewer : '') })
  if ('match' in shot || 'replay' in shot || 'stage' in shot) {
    await until(() => tab.eval('!!document.querySelector("#nick")'))
    await tab.eval(`document.querySelector("#nick").value="Camera";
      [...document.querySelectorAll("button")].find(b=>b.textContent==="${"player" in shot && shot.player ? "jogar agora" : "só assistir"}").click()`)
    await until(() => tab.eval('!!document.querySelector(".game canvas")'))
  } else if ('lobby' in shot) {
    await until(() => tab.eval('!!document.querySelector("#nick")'))
  } else {
    await until(() => tab.eval('document.title==="viewer:ready"'))
  }
}

export const readyPlayer = `
  Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>document.querySelector('.game canvas')})
  document.dispatchEvent(new Event('pointerlockchange'))
  for(let i=0;i<6;i++){document.querySelector('.cs-ready')?.click();__pump();__clock.step(16)}
  document.dispatchEvent(new Event('pointerlockchange'))`
