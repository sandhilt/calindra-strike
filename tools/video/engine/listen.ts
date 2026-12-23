import { probe } from './io.ts'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
import { encode, type Options } from './io.ts'
import type { Timeline } from './timeline.ts'

export async function listen(o: Options, t: Timeline) {
  await encode(o, ['-i', 'video.mp4', '-vn', '-ar', '16000', '-ac', '1', 'listen.wav'])
  writeFileSync(join(o.out, 'expected.json'), JSON.stringify([...t.lines, ...t.game]))
  const result = await probe(o.uv, ['--cache-dir', join(o.out, 'uv'), 'run', '--no-project', '--no-managed-python',
    '--with', 'faster-whisper', 'python', '-B', join(import.meta.dirname, 'listen.py')],
    { cwd: o.out })
  console.log(result.stdout)
}
