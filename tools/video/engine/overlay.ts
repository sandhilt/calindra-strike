import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { page } from './cdp.ts'
import { client, type Options } from './io.ts'
import type { Timeline } from './timeline.ts'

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

export async function overlay(o: Options, t: Timeline, cards: Record<string, string>) {
  const font = readFileSync(createRequire(join(client, 'package.json')).resolve('@fontsource/fragment-mono/files/fragment-mono-latin-400-normal.woff2'))
  const speech = [...t.lines, ...t.game]
  const times = [...new Set([...t.blocks.map(b => b.start), ...speech.flatMap(l => [l.time, l.end]), t.total])].sort((a,b) => a-b)
  await page(o, async tab => {
    await tab.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
    const css = `@font-face{font-family:video;src:url(data:font/woff2;base64,${font.toString('base64')})}
      body{font:30px video;color:white;text-align:center}
      header,footer{position:absolute;background:#071225ee;padding:12px 22px;white-space:pre}
      header{left:45px;top:40px;border-left:7px solid #51efbd;color:#51efbd}
      footer{bottom:48px;left:50%;transform:translateX(-50%)}:empty:is(header,footer){display:none}`
    await tab.eval(`document.head.append(Object.assign(document.createElement('style'),{textContent:${JSON.stringify(css)}}));
      document.body.innerHTML='<header></header><footer></footer>';document.fonts.load('30px video').then(()=>true)`)
    const manifest = []
    for (const [i, time] of times.slice(0,-1).entries()) {
      const block = t.blocks.find(b => b.start <= time && time < b.end)
      const line = speech.find(l => l.time <= time && time < l.end)
      const caption = splitCaption(line?.text ?? '').join('\n')
      await tab.eval(`document.querySelector('header').textContent=${JSON.stringify(cards[block?.id ?? ''] ?? '')};
        document.querySelector('footer').textContent=${JSON.stringify(caption)}`)
      const file = 'card-' + i + '.png'
      writeFileSync(join(o.out, file), await tab.capture('png'))
      manifest.push('file ' + file, 'duration ' + (times[i+1] - time))
    }
    writeFileSync(join(o.out, 'cards.txt'), [...manifest, manifest.at(-2)].join('\n') + '\n')
  })
}
