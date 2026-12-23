import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

export const client = fileURLToPath(new URL('../../../client/', import.meta.url))
export interface Options {
  out: string
  gpu?: string
  browser: string
  ffmpeg: string
  ffprobe: string
  uv: string
}

export const probe = promisify(execFile)

export async function encode(o: Options, args: string[]) {
  await probe(o.ffmpeg, ['-nostdin', '-y', '-loglevel', 'error', ...args], { cwd: o.out })
}
