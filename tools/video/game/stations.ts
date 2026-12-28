import { renderMusic, STATION_MUSIC_RATE } from '../../../client/src/game/music/station-music.ts'
import type { Timeline } from '../engine/timeline.ts'
export type { MusicId } from '../../../client/src/game/music/station-music.ts'

export const RATE = STATION_MUSIC_RATE

export function stations(t: Timeline, mix: Float32Array) {
  for (const { station, time, seconds, skip = 0 } of t.music) {
    const song = renderMusic(station)
    const start = Math.round(time * RATE), count = Math.round(seconds * RATE)
    for (let i = 0; i < count; i++) {
      const fade = Math.min(1, i / (.2 * RATE), (count - i) / (.3 * RATE))
      mix[start+i] = fade * .24 * song[(i + Math.round(skip * RATE)) % song.length]
    }
  }
}
