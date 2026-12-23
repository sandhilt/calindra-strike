import { windowsPath } from './windows.ts'
import { probe } from './io.ts'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { safeId, type resolveSpeech } from './timeline.ts'
import type { Options } from './io.ts'

type Line = ReturnType<typeof resolveSpeech>['lines'][number]
export type Voice = (lines: Line[], dir: string) => Promise<void>

export const recordings: Voice = async (lines, dir) => {
  for (const { id } of lines) copyFileSync(join(dir, '..', 'recordings', id + '.wav'), join(dir, id + '.wav'))
}

export const windows: Voice = async (lines, dir) => {
  const input = join(dir, 'speech.json')
  writeFileSync(input, JSON.stringify(lines.map((l) => [l.id, l.spoken, l.voice, l.rate, l.pitch])))
  const path = process.platform === 'win32' ? (p: string) => p : windowsPath
  await probe(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', await path(join(import.meta.dirname, 'tts.ps1')), await path(input), await path(dir)],
    { cwd: dir },
  )
}

export function speak(lines: Line[], voice: Voice, out: string) {
  const dir = join(out, 'voice')
  mkdirSync(dir, { recursive: true })
  for (const line of lines) safeId(line.id)
  return voice(lines, dir)
}

export async function lengths(o: Options, lines: Line[]) {
  const result: Record<string, number> = Object.create(null)
  for (const { id, trimEnd } of lines) {
    const { stdout } = await probe(o.ffprobe, [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'csv=p=0',
      join(o.out, 'voice', safeId(id) + '.wav'),
    ])
    result[id] = Number(stdout) - trimEnd
  }
  return result
}
