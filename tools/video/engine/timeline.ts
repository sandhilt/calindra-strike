import type { Effect } from './effects.ts'
import type { Theme } from './score.ts'
import type { MusicId } from './stations.ts'

export const FPS = 30
export type Block = { id: string; seconds: number; voice?: string; breath?: boolean; theme?: Theme; progression?: string }
type Placement = { block: string; at: number }
export type Line = Placement & { id: string; text: string; voice?: string; spill?: boolean; role?: 'radio' | 'announcer' }
export type Cue = Placement & { kind: Effect; seconds?: number }
export type Music = Placement & { station: MusicId; title?: string; style?: string; seconds: number; skip?: number }
export type Cut = { shot: string; seconds: number; inPoint?: number }
export type Sound = Placement & {
  kind: 'air' | 'fan' | 'toyTrain' | 'boil' | 'water' | 'fryer' | 'griddle' | 'charcoal'
  seconds: number
  label?: string
}
export interface Script {
  SOUNDS?: Sound[]
  MIX?: { volume?: number; threshold?: number; ratio?: number; bedDb?: number; breathDb?: number; maxGainDb?: number }
  VOICES?: Record<string, { name: string; rate?: number; pitch?: number; trimEnd?: number }>
  SAY?: Record<string, string>
  MAX_GAP?: number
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
  let time = 0,
    frame = 0
  const result = cuts.map(({ shot, seconds, inPoint = 0 }) => {
    if (!Number.isFinite(inPoint) || inPoint < 0) throw Error('Invalid in-point')
    duration(seconds, safeId(shot))
    time += seconds
    const next = Math.round(time * FPS)
    const frames = next - frame
    if (!frames) throw Error('Empty shot ' + shot)
    frame = next
    return { shot, frames, first: Math.round(inPoint * FPS) }
  })
  if (round(time) !== total) throw Error('Cuts must cover ' + total + ' seconds')
  return result
}

export function timeline(script: Script, lengths: Record<string, number>, maxGap = script.MAX_GAP ?? 3) {
  if (!Number.isFinite(maxGap) || maxGap < 0) throw Error('Invalid gap')
  let total = 0
  const blocks = script.BLOCKS.map(({ id, seconds, breath, theme, progression }) => {
    const start = total
    total = round(total + duration(seconds, safeId(id)))
    return { id, ...(breath ? { breath } : {}), theme, progression, start, end: total }
  })
  const index = new Map(blocks.map((b) => [b.id, b]))
  if (!total || index.size !== blocks.length) throw Error('Missing or duplicate blocks')
  function place({ block, at }: Placement, seconds = 0, limit?: number) {
    const b = index.get(block)
    if (!b) throw Error('Unknown block ' + block)
    const time = round(b.start + at),
      end = round(time + seconds)
    if (!(at >= 0 && time < b.end && end <= (limit ?? b.end))) throw Error('Outside block ' + block + ' at ' + at)
    return { time, end }
  }
  const { lines: narration, game: dialogue } = resolveSpeech(script)
  function speech(line: Speech) {
    return { ...line, ...place(line, duration(lengths[line.id], line.id), line.role && line.spill ? total : undefined) }
  }
  const breaths = blocks.filter(b => b.breath).map(b => ({ time: b.start, end: b.end }))
  if (blocks.at(-1)?.breath || [...narration, ...dialogue].some(l => index.get(l.block)?.breath))
    throw Error('A breath needs silence and a following block')
  const sounds = (script.SOUNDS ?? []).map(s => ({ ...s, ...place(s, duration(s.seconds, s.kind)) }))
  const { volume = 1.35, threshold = 0.045, ratio = 2.6, bedDb = -23.5, breathDb = -19, maxGainDb = 14 } = script.MIX ?? {}
  if (!(Number.isFinite(volume) && volume >= 0 && threshold >= 0.000976563 && threshold <= 1 && ratio >= 1 && ratio <= 20
    && [bedDb, breathDb, maxGainDb].every(Number.isFinite) && maxGainDb >= 0))
    throw Error('Invalid music mix')
  const lines = narration.map(speech).sort((a, b) => a.time - b.time)
  const game = dialogue.map(speech)
  for (const line of game) {
    if (breaths.some(b => line.time < b.end && line.end > b.time))
      throw Error('Game line ' + line.id + ' overlaps a breath')
  }
  let previous = -1
  for (const line of lines) {
    const delay = round(previous + 0.22 - line.time)
    if (delay > 0.7) throw Error('Overlap at ' + line.id)
    if (delay > 0) {
      const shifted = place({ block: line.block, at: line.at + delay }, line.end - line.time)
      Object.assign(line, shifted)
    }
    previous = line.end
  }
  const cues = script.CUES.map((c) => {
    if (c.seconds !== undefined) duration(c.seconds, c.kind)
    return { ...c, time: place(c).time }
  })
  const music = script.MUSIC.map((m) => {
    if (!Number.isFinite(m.skip ?? 0) || (m.skip ?? 0) < 0) throw Error('Invalid station offset')
    return { ...m, ...place(m, duration(m.seconds, m.station)) }
  })
  let end = -1
  for (const line of [...lines, ...game].sort((a, b) => a.time - b.time)) {
    if (line.time < round(end + 0.08)) throw Error('Overlap at ' + line.id)
    end = line.end
  }
  end = 0
  for (const span of [...lines, ...game, ...music, ...breaths, { time: total, end: total }].sort((a, b) => a.time - b.time)) {
    if (round(span.time - end) > maxGap) throw Error('Silence from ' + end + ' to ' + span.time)
    end = Math.max(end, span.end)
  }
  return { total, blocks, lines, game, cues, music, sounds, mix: { volume, threshold, ratio, bedDb, breathDb, maxGainDb }, cuts: cutFrames(script.CUTS, total) }
}
export type Timeline = ReturnType<typeof timeline>

type Speech = Line & { voice: string; spoken: string; rate: number; pitch: number; trimEnd: number }

export function resolveSpeech(script: Script) {
  const ids = new Set<string>()
  const voices = new Map(script.BLOCKS.map((b) => [b.id, b.voice]))
  function resolve(line: Line): Speech {
    if (ids.has(safeId(line.id))) throw Error('Duplicate line ' + line.id)
    ids.add(line.id)
    const key = line.voice ?? voices.get(line.block)
    if (!key || !line.text.trim()) throw Error('Invalid line ' + line.id)
    const profile = script.VOICES && Object.hasOwn(script.VOICES, key) ? script.VOICES[key] : undefined
    const { name = key, rate = 1, pitch = 1, trimEnd = 0 } = profile ?? {}
    if (![rate, pitch].every((n) => Number.isFinite(n) && n > 0)) throw Error('Invalid voice ' + key)
    if (!Number.isFinite(trimEnd) || trimEnd < 0) throw Error('Invalid trim for ' + key)
    const spoken = Object.entries(script.SAY ?? {}).reduce(
      (text, [word, sound]) => text.replaceAll(word, () => sound),
      line.text,
    )
    return { ...line, voice: name, rate, pitch, trimEnd, spoken }
  }
  return {
    lines: script.LINES.map(resolve),
    game: script.GAME.map((l) => resolve({ ...l, role: l.role ?? 'announcer' })),
  }
}
