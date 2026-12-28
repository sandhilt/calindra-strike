import { createRequire } from 'node:module'
import type { Sound } from '../engine/timeline.ts'

// Load the game's actual table without pulling DOM-only Web Audio types into Node tools.
export const { AMBIENT_VOICES }: { AMBIENT_VOICES: Record<Sound['kind'], {
  filters: { type: string; hz: number; q?: number }[]
  lfo?: { hz: number; depth: number }
}> } = createRequire(import.meta.url)('../../../client/src/game/audio.ts')
