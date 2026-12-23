import type { Timeline } from './timeline.ts'

export type Card = { at: number; seconds: number } & (
  | { kind: 'chapter'; title: string; subtitle?: string; label?: string }
  | { kind: 'steps'; title: string; rows: [string, string][] }
  | { kind: 'versus'; title: string; sides: [string, string]; rows: [string, string, string][] }
  | { kind: 'station'; title: string; style: string }
  | { kind: 'html'; render: (seconds: number) => string }
  | { kind: 'tier'; label: string }
)
export type Cards = Record<string, string | Card[]>

export function placeCards(t: Timeline, cards: Cards) {
  const placed = Object.entries(cards).flatMap(([id, value]) => {
    const block = t.blocks.find((b) => b.id === id)
    if (!block) throw Error('Unknown card block ' + id)
    const list: Card[] =
      typeof value === 'string'
        ? [{ kind: 'chapter', title: value, at: 0, seconds: block.end - block.start }]
        : value
    return list.map((card) => {
      const time = block.start + card.at,
        end = time + card.seconds
      if (!(card.at >= 0 && card.seconds > 0 && end <= block.end + 1e-6)) throw Error('Outside card block ' + id)
      return { card, time, end: Math.min(end, block.end) }
    })
  })
  for (const { time, end, at, seconds, label } of t.sounds) {
    if (label) placed.push({ time, end, card: {
      kind: 'html', at, seconds, render: t => soundCard(label, t),
    } })
  }
  return placed
}

function escape(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

function soundCard(label: string, time: number) {
  const bars = Array.from({ length: 5 }, (_, i) => {
    const height = 18 + 44 * Math.abs(Math.sin(time * (5 + i * 1.3) + i))
    return '<i style="width:12px;background:#a5fa00;height:' + height + 'px"></i>'
  })
  const alpha = 1 - (1 - Math.min(1, time / 0.25)) ** 3
  return '<div style="position:absolute;left:64px;bottom:190px;display:flex;gap:28px;align-items:center;' +
    'background:#131313e6;border-radius:20px;padding:22px 38px;font:bold 50px sans-serif;opacity:' + alpha +
    '"><div style="display:flex;gap:7px;align-items:center;height:64px">' + bars.join('') + '</div>' +
    escape(label) + '</div>'
}

export function markup(card: Card, time = 0) {
  if (card.kind === 'html') return card.render(time)
  if (card.kind === 'tier') return '<aside>' + escape(card.label) + '</aside>'
  const title = '<strong>' + escape(card.title) + '</strong>'
  if (card.kind === 'chapter')
    return '<header><b>' + escape(card.label ?? '') + '</b>' + title + escape(card.subtitle ?? '') + '</header>'
  if (card.kind === 'station') return '<article><b>♫  NO AR</b>' + title + escape(card.style) + '</article>'
  const sides =
    card.kind === 'versus'
      ? '<tr><th>VS</th>' + card.sides.map((s) => '<th>' + escape(s) + '</th>').join('') + '</tr>'
      : ''
  const rows = card.rows.map((row, i) => {
    const prefix = card.kind === 'steps' ? i + 1 + '. ' : ''
    return (
      '<tr><th>' +
      prefix +
      escape(row[0]) +
      '</th>' +
      row
        .slice(1)
        .map((s) => '<td>' + escape(s) + '</td>')
        .join('') +
      '</tr>'
    )
  })
  return '<section>' + title + '<table>' + sides + rows.join('') + '</table></section>'
}
