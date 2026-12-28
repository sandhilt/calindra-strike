import type { Cards } from '../../engine/cards.ts'
import { BLOCKS, LINES, MUSIC } from './script.ts'
import { createRequire } from 'node:module'
const { agenda }: typeof import('./agenda-types.ts') = createRequire(import.meta.url)('./agenda.mjs')

let cursor = 0
const blocks = BLOCKS.filter(b => b.id !== 'cover').map(({ id, seconds }) => {
  const start = cursor
  cursor = Math.round((cursor + seconds) * 1000) / 1000
  return { id, start, end: cursor }
})
const render = agenda(blocks, MUSIC.map(m => {
  const from = (blocks.find(b => b.id === m.block)?.start ?? 0) + m.at
  return { from, to: from + m.seconds, file: m.station, station: m.title, style: m.style }
}), LINES)
export const CARDS: Cards = {}
for (const { id, start, end } of blocks) {
  CARDS[id] = [{ kind: 'html', at: 0, seconds: end - start, render: t => render(start + t) }]
}
