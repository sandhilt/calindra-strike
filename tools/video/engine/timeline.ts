import type { MusicId } from './stations.ts'

export const FPS = 30
export type Block = { id: string, seconds: number }
type Placement = { block: string, at: number }
export type Line = Placement & { id: string, text: string, voice: string }
export type Cue = Placement & { kind: 'hit' | 'chime' }
export type Music = Placement & { station: MusicId, seconds: number, skip?: number }
export type Cut = { shot: string, seconds: number }
export interface Script {
  BLOCKS: Block[]
  LINES: Line[]
  GAME: Line[]
  MUSIC: Music[]
  CUES: Cue[]
  CUTS: Cut[]
}

export function safeId(id: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw Error('Invalid id ' + id)
  return id
}

const round = (seconds: number) => Math.round(seconds * 1000) / 1000
function duration(seconds: number, id: string) {
  if (!Number.isFinite(seconds) || !(round(seconds) > 0)) throw Error('Invalid duration for ' + id)
  return round(seconds)
}

// Round boundaries once. Independently rounding short cuts accumulates drift.
export function cutFrames(cuts: Cut[], total: number) {
  let time = 0, frame = 0
  const result = cuts.map(({ shot, seconds }) => {
    time += duration(seconds, safeId(shot))
    const next = Math.round(time * FPS)
    const frames = next - frame
    if (!frames) throw Error('Empty shot ' + shot)
    frame = next
    return { shot, frames }
  })
  if (round(time) !== total) throw Error('Cuts must cover ' + total + ' seconds')
  return result
}

export function timeline(script: Script, lengths: Record<string, number>, maxGap = 3) {
  let total = 0
  const blocks = script.BLOCKS.map(({ id, seconds }) => {
    const start = total
    total = round(total + duration(seconds, safeId(id)))
    return { id, start, end: total }
  })
  const index = new Map(blocks.map(b => [b.id, b]))
  if (!total || index.size !== blocks.length) throw Error('Missing or duplicate blocks')
  function place({ block, at }: Placement, seconds = 0) {
    const b = index.get(block)
    if (!b) throw Error('Unknown block ' + block)
    const time = round(b.start + at), end = round(time + seconds)
    if (!(at >= 0 && time < b.end && end <= b.end)) throw Error('Outside block ' + block + ' at ' + at)
    return { time, end }
  }
  const ids = new Set<string>()
  function speech(line: Line) {
    if (ids.has(safeId(line.id)) || !line.text.trim()) throw Error('Invalid line ' + line.id)
    ids.add(line.id)
    return { ...line, ...place(line, duration(lengths[line.id], line.id)) }
  }
  const lines = script.LINES.map(speech), game = script.GAME.map(speech)
  const cues = script.CUES.map(c => ({ ...c, time: place(c).time }))
  const music = script.MUSIC.map(m => {
    if (!Number.isFinite(m.skip ?? 0) || (m.skip ?? 0) < 0) throw Error('Invalid station offset')
    return { ...m, ...place(m, duration(m.seconds, m.station)) }
  })
  let end = 0
  for (const line of [...lines, ...game].sort((a,b) => a.time - b.time)) {
    if (line.time < end) throw Error('Overlap at ' + line.id)
    end = line.end
  }
  end = 0
  for (const span of [...lines, ...game, ...music, { time: total, end: total }].sort((a,b) => a.time - b.time)) {
    if (round(span.time - end) > maxGap) throw Error('Silence from ' + end + ' to ' + span.time)
    end = Math.max(end, span.end)
  }
  return { total, blocks, lines, game, cues, music, cuts: cutFrames(script.CUTS, total) }
}
export type Timeline = ReturnType<typeof timeline>
