import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { media } from './paths.ts'

// Keep the original relative layout so an existing media copy works unchanged.
export function work(folder = 'daniel') {
  const dir = join(media, folder)
  mkdirSync(dir, { recursive: true })
  process.chdir(dir)
}
