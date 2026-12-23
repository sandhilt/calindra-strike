import { markup, placeCards, type Cards } from './cards.ts'
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { page } from './cdp.ts'
import { client } from '../game/browser.ts'
import type { Options } from './io.ts'
import { FPS, type Timeline } from './timeline.ts'

export function splitCaption(text: string, width = 54) {
  if (!Number.isInteger(width) || width < 1) throw Error('Invalid caption width')
  const rows: string[] = []
  for (const word of text.trim().split(/\s+/u)) {
    const last = rows.at(-1)
    if (last && last.length + word.length < width) rows[rows.length - 1] += ' ' + word
    else for (let i = 0; i < word.length; i += width) rows.push(word.slice(i, i + width))
  }
  return rows
}

export function captions(t: Timeline) {
  return [...t.lines, ...t.game].flatMap((line) => {
    const text = line.role === 'radio' ? '(RÁDIO) ' + line.text : line.role ? '“' + line.text + '”' : line.text
    const rows = splitCaption(text)
    const pages = Math.ceil(rows.length / 2)
    const at = (page: number) => line.time + ((line.end - line.time) * page) / pages
    return Array.from({ length: pages }, (_, i) => ({
      time: at(i),
      end: i + 1 === pages ? line.end : at(i + 1),
      text: rows.slice(i * 2, i * 2 + 2).join('\n'),
    }))
  })
}

export async function overlay(o: Options, t: Timeline, cards: Cards) {
  const font = readFileSync(
    createRequire(join(client, 'package.json')).resolve(
      '@fontsource/fragment-mono/files/fragment-mono-latin-400-normal.woff2',
    ),
  )
  const speech = captions(t),
    placed = placeCards(t, cards)
  const times = [0, ...[...placed, ...speech].flatMap(l => [l.time, l.end]), t.total]
  for (const { card, time, end } of placed) {
    if (card.kind !== 'html') continue
    for (let i = Math.floor(time * FPS) + 1; i / FPS < end; i++) times.push(i / FPS)
  }
  const boundaries = [...new Set(times.map(t => Math.round(t * FPS)))].sort((a,b) => a-b)
  const active = (start: number, end: number, frame: number) =>
    Math.round(start * FPS) <= frame && frame < Math.round(end * FPS)
  await page(o, async (tab) => {
    await tab.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
    const css =
      `@font-face{font-family:video;src:url(data:font/woff2;base64,${font.toString('base64')})}` +
      readFileSync(join(import.meta.dirname, 'cards.css'), 'utf8')
    await tab.eval(`document.head.append(Object.assign(document.createElement('style'),{textContent:${JSON.stringify(css)}}));
      document.body.innerHTML='<main></main><footer></footer>';document.fonts.load('30px video').then(()=>true)`)
    const manifest = []
    for (const [i, frame] of boundaries.slice(0, -1).entries()) {
      const html = placed
        .filter((c) => active(c.time, c.end, frame))
        .map((c) => markup(c.card, Math.max(0, frame / FPS - c.time)))
        .join('')
      const caption = speech.find((l) => active(l.time, l.end, frame))?.text ?? ''
      await tab.eval(`document.querySelector('main').innerHTML=${JSON.stringify(html)};
        document.querySelector('footer').textContent=${JSON.stringify(caption)}`)
      const file = 'card-' + i + '.png'
      writeFileSync(join(o.out, file), await tab.capture('png'))
      manifest.push('file ' + file, 'option framerate ' + FPS, 'duration ' + ((boundaries[i + 1] - frame) / FPS).toFixed(6))
    }
    writeFileSync(join(o.out, 'cards.txt'), [...manifest, ...manifest.slice(-3, -1)].join('\n') + '\n')
  })
}
