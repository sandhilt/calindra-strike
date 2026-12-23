import type { Block, Line, Music } from '../../engine/timeline.ts'

export const BLOCKS: Block[] = [
  { id: 'scope', seconds: 5 },
  { id: 'carrier', seconds: 5 },
  { id: 'arena', seconds: 5 },
]
export const LINES: Line[] = [
  { id: 'intro', block: 'scope', at: .4, voice: 'Maria', text: 'Veja de perto a mira do rifle de precisão.' },
  { id: 'bag', block: 'carrier', at: .4, voice: 'Daniel', text: 'A mochila agora acompanha cada passo do jogador.' },
]
export const GAME: Line[] = [
  { id: 'call', block: 'arena', at: .4, voice: 'Maria', text: 'Já estamos na Forja. Vamos para a partida!' },
]
export const MUSIC: Music[] = [
  { block: 'arena', at: 3, seconds: 2, station: 'menu' },
]
