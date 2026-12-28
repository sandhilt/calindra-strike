import { compose, type Composition } from './compose.ts'
import { cameraAt, cameraHook, flowAt, type Key } from './camera.ts'
import { recording } from '../game/recording.ts'
import { createGameServer, gameSetup, navigate, readyPlayer, weatherHook, type Quality } from '../game/browser.ts'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { CLOCK, page } from './cdp.ts'
import { record, replay, type Match } from '../game/scripted-players.ts'
import { encode, type Options } from './io.ts'
import { FPS, type Timeline } from './timeline.ts'

/** Spectator rows written by hand for a given length in seconds, as [milliseconds, message]. */
export type Staged = (seconds: number) => [number, string][]

export type Shot = ({ viewer: string } | { match: Match } | { replay: string; transform?: 'flaglessTdm'; player?: boolean } | { stage: Staged } | { compose: Composition } | { lobby: true }) & {
  /** Film the older checkout of the game given with --before. */
  before?: boolean
  setup?: string
  warmup?: number
  each?: string
  quality?: Quality
  cam?: Key[]
  /** One smooth path through every key, instead of easing to a stop at each. */
  flow?: boolean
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

export function needsBefore(shots: Record<string, Shot>, ids: string[]): boolean {
  return ids.some(id => {
    const shot = shots[id]
    return 'compose' in shot ? needsBefore(shots, shot.compose.layers.map(l => l.shot)) : !!shot.before
  })
}

export async function film(o: Options, timeline: Timeline, shots: Record<string, Shot>, stills: boolean) {
  const older = needsBefore(shots, timeline.cuts.map(c => c.shot))
  if (older && !o.before) throw Error('This episode films the game as it was: pass --before <checkout of the older game>')
  const server = await createGameServer(o.out)
  const past = older && o.before ? await createGameServer(o.out, o.before) : undefined
  try {
    await server.listen()
    await past?.listen()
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
let source = CLOCK + gameSetup(shot.quality)
        const played = 'match' in shot || 'replay' in shot || 'stage' in shot
        if (played) {
          const duration = elapsed(cut.first + cut.frames)
          const rows = 'match' in shot ? record(shot.match, duration)
            : 'stage' in shot ? shot.stage(duration) : recording(o.out, shot.replay, shot.transform)
          if (rows[rows.length - 1][0] < duration * 1000 - 200) throw Error('Short recording for ' + cut.shot)
          if ('match' in shot) writeFileSync(join(o.out, i + '.json'), JSON.stringify(rows))
          source += replay(rows)
        }
        await tab.send('Page.enable') // without it Chrome ignores the script below
        await tab.send('Page.addScriptToEvaluateOnNewDocument', { source })
        const host = shot.before && past ? past : server
        await navigate(tab, host.httpServer.address().port, shot)
        await tab.eval(
          `document.head.append(Object.assign(document.createElement("style"),{textContent:${JSON.stringify(shot.css ?? '')}}));__clock.freeze()`,
        )
        if (shot.cam || shot.setup || shot.each) {
          if (!('lobby' in shot)) {
            await tab.eval(cameraHook)
            await tab.eval(weatherHook)
          }
          await tab.eval('__clock.step(33)')
        }
        if (played) await tab.eval('window.__sync(0)')
        for (let ms = 0; ms < from * 1000; ms += 100) {
          await tab.eval(
            `window.elapsed=${ms};window.pump?.(elapsed);__clock.step(${Math.min(100, from * 1000 - ms)})`,
          )
        }
if ('player' in shot && shot.player) await tab.eval(readyPlayer)
        if (shot.setup) await tab.eval(shot.setup)
        for (let i = 0; i < Math.round((shot.warmup ?? 0) * FPS); i++) await tab.eval('__clock.step(1000/30)')
        // setup and warmup step the page clock while the replay stands still
        if (played) await tab.eval(`window.__sync(${from * 1000 - stepMs})`)
        const actions = (shot.actions ?? []).toSorted((a, b) => a.at - b.at)
        for (let frame = -cut.first; frame < cut.frames; frame++) {
          const time = (frame + cut.first) / FPS
          while (actions.length && actions[0].at <= time) {
            const action = actions.shift()
            if (action) await tab.eval(action.js)
          }
          const camera = shot.cam ? JSON.stringify((shot.flow ? flowAt : cameraAt)(shot.cam, time)) : 'window.__cam'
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
    await past?.close()
  }
}
