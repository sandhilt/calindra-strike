import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { page } from './cdp.ts'
import { encode, type Options } from './io.ts'
import { FPS } from './timeline.ts'

type Rect = [number, number, number, number]
export type Layer = {
  shot: string
  crop?: Rect
  box?: Rect
  label?: string
  at?: number
  from?: number
  speed?: number
  seconds?: number
  loop?: boolean
  /** Seconds the layer takes to fade in, from `at`. */
  fade?: number
}
export type Composition = {
  /** The colour behind the layers, where they leave part of the frame empty. */
  background?: string
  grade?: { gamma: number; contrast: number }
  layers: Layer[]
  overlay?: (time: number) => string
}

export function layerFrame(layer: Layer, time: number) {
  const { at = 0, from = 0, speed = 1, seconds, loop } = layer
  if (time < at) return -1
  const frame = Math.floor((time - at) * speed * FPS + 1e-6)
  const length = seconds === undefined ? Infinity : Math.round(seconds * FPS)
  if (!(speed > 0 && from >= 0 && length > 0)) throw Error('Invalid layer ' + layer.shot)
  return Math.round(from * FPS) + (loop ? frame % length : Math.min(frame, length - 1))
}

export function layerAlpha({ at = 0, fade = 0 }: Layer, time: number) {
  return fade > 0 ? Math.min(1, Math.max(0, (time - at) / fade)) : 1
}

export async function compose(o: Options, spec: Composition, dir: string, first: number, frames: number,
  stills: boolean, render: (shot: string, count: number) => Promise<string>) {
  const sources = new Map<string, number>()
  for (const layer of spec.layers) {
    const count = layerFrame({ ...layer, loop: false }, (first + frames - 1) / FPS) + 1
    if (count) sources.set(layer.shot, Math.max(count, sources.get(layer.shot) ?? 0))
  }
  const paths = new Map<string, string>()
  for (const [shot, count] of sources) paths.set(shot, await render(shot, count))
  await page(o, async tab => {
    await tab.eval(`document.body.style='margin:0;background:#17181c;color:white;font:bold 28px sans-serif'
      document.body.innerHTML='<canvas width="1920" height="1080"></canvas><div id="labels" style="position:absolute;inset:0"></div>'`)
    for (let i = 0; i < frames; i++) {
      if (stills && ![0, Math.floor(frames/2), frames-1].includes(i)) continue
      const time = (first+i)/FPS
      const layers = spec.layers.flatMap(layer => {
        const frame = layerFrame(layer, time)
        const path = paths.get(layer.shot)
        if (!path || frame < 0) return []
        return [{ ...layer, alpha: layerAlpha(layer, time), data: readFileSync(join(path, frame + '.jpg'), 'base64') }]
      })
      await tab.eval(`(async () => {
        const ctx = document.querySelector('canvas').getContext('2d')
        ctx.fillStyle = ${JSON.stringify(spec.background ?? '#17181c')}
        ctx.fillRect(0,0,1920,1080)
        const labels = document.querySelector('#labels')
        labels.innerHTML = ${JSON.stringify(spec.overlay?.(time) ?? '')}
        const full = [0,0,1920,1080]
        for (const {data, box=full, crop=full, label, alpha} of ${JSON.stringify(layers)}) {
          const image = new Image()
          image.src = 'data:image/jpeg;base64,' + data
          await image.decode()
          ctx.globalAlpha = alpha
          ctx.drawImage(image, ...crop, ...box)
          if (label) {
            ctx.font = 'bold 24px sans-serif'
            ctx.fillStyle = '#131313dd'
            ctx.fillRect(box[0],box[1]+box[3]-36,box[2],36)
            ctx.fillStyle = '#fff'
            ctx.fillText(label,box[0]+10,box[1]+box[3]-9,box[2]-20)
          }
          ctx.globalAlpha = 1
        }
      })()`)
      const prefix = spec.grade ? 'raw-' : ''
      writeFileSync(join(dir, prefix + i + '.jpg'), await tab.capture('jpeg'))
    }
  })
  if (spec.grade) {
    const { gamma, contrast } = spec.grade
    const starts = stills ? new Set([0, Math.floor(frames / 2), frames - 1]) : [0]
    for (const start of starts) {
      await encode(o, [
        '-start_number', String(start), '-i', join(dir, 'raw-%d.jpg'),
        '-vf', 'eq=gamma=' + gamma + ':contrast=' + contrast,
        '-frames:v', String(stills ? 1 : frames), '-q:v', '2',
        '-start_number', String(start), join(dir, '%d.jpg'),
      ])
    }
  }
}
