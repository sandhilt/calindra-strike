import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

export interface Options {
  out: string
  gpu?: string
  /** A checkout of the older game, for shots that show how it was. */
  before?: string
  browser: string
  ffmpeg: string
  ffprobe: string
  uv: string
}

export const probe = promisify(execFile)

export async function encode(o: Options, args: string[]) {
  await probe(o.ffmpeg, ['-nostdin', '-y', '-loglevel', 'error', ...args], { cwd: o.out })
}
