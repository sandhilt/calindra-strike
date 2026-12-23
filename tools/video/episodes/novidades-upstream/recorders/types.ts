export type Point = { x: number; y: number; z: number }
// Fields read from the local server's spectator and player feeds.
export type Message = {
  t: string
  ps: number[][]
  lb?: number[][]
  lu?: unknown[]
  match: { phase: string; mode: string; map: string }
  e: { k: string; what?: string; on?: number; to: number; by: number; at: Point }[]
}

export function present<T>(value: T | null | undefined): T {
  if (value == null) throw Error('Missing scene state')
  return value
}
