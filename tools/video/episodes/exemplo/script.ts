import type { Block, Line, Music } from '../../engine/timeline.ts'

export const VOICES = {
  host: { name: 'Maria', rate: 1.16, trimEnd: 0.5 },
  guest: { name: 'Daniel', rate: 1.12, trimEnd: 0.5 },
  radio: { name: 'Maria', rate: 1.05, pitch: 1.1, trimEnd: 0.5 },
}
export const SAY = { Forja: 'Fórja' }
export const BLOCKS: Block[] = [
  { id: 'scope', voice: 'host', theme: 'keys', seconds: 5 },
  { id: 'carrier', voice: 'guest', theme: 'ctf', seconds: 5 },
  { id: 'arena', theme: 'heavy', seconds: 5 },
]
export const LINES: Line[] = [
  { id: 'intro', block: 'scope', at: 0.4, text: 'Veja de perto a mira do rifle de precisão.' },
  { id: 'bag', block: 'carrier', at: 0.4, text: 'A mochila agora acompanha cada passo do jogador.' },
]
export const GAME: Line[] = [
  {
    id: 'call',
    block: 'arena',
    at: 0.4,
    voice: 'radio',
    role: 'radio',
    text: 'Estamos na Forja. Bora!',
  },
]
export const MUSIC: Music[] = [{ block: 'arena', at: 3, seconds: 2, station: 'menu' }]
