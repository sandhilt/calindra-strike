import { probe } from './io.ts'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { safeId, type Line } from './timeline.ts'
import type { Options } from './io.ts'

export type Voice = (lines: Line[], dir: string) => Promise<void>

export const recordings: Voice = async (lines, dir) => {
  for (const { id } of lines) copyFileSync(join(dir, '..', 'recordings', id + '.wav'), join(dir, id + '.wav'))
}

export const windows: Voice = async (lines, dir) => {
  const input = join(dir, 'speech.json')
  writeFileSync(input, JSON.stringify(lines.map(l => [l.id, l.text, l.voice, 1, 1])))
  const path = async (p: string) => process.platform === 'win32' ? p : (await probe('wslpath', ['-w', p])).stdout.trim()
  await probe('powershell.exe', ['-NoProfile', '-File', await path(join(import.meta.dirname, 'tts.ps1')), await path(input), await path(dir)], { cwd: dir })
}

export function speak(lines: Line[], voice: Voice, out: string) {
  const dir = join(out, 'voice')
  mkdirSync(dir, { recursive: true })
  for (const line of lines) safeId(line.id)
  return voice(lines, dir)
}

export async function lengths(o: Options, lines: Line[]) {
  const result: Record<string, number> = {}
  for (const { id } of lines) {
    const { stdout } = await probe(o.ffprobe, ['-v', 'error', '-show_entries', 'format=duration',
      '-of', 'csv=p=0', join(o.out, 'voice', safeId(id) + '.wav')])
    result[id] = Number(stdout)
  }
  return result
}
