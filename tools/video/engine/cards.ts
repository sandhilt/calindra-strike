import type { Timeline } from './timeline.ts'

export type Card = { at: number; seconds: number } & (
  | { kind: 'chapter'; title: string; subtitle?: string; label?: string }
  | { kind: 'steps'; title: string; rows: [string, string][] }
  | { kind: 'versus'; title: string; sides: [string, string]; rows: [string, string, string][] }
  | { kind: 'station'; title: string; style: string }
  | { kind: 'tier'; label: string }
)
export type Cards = Record<string, string | Card[]>

export function placeCards(t: Timeline, cards: Cards) {
  return Object.entries(cards).flatMap(([id, value]) => {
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
}

function escape(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export function markup(card: Card) {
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
