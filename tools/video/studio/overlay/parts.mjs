import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { promisify } from 'node:util'
import { work } from '../work.mjs'

work()
mkdirSync('ov', { recursive: true })
const { blocks, total } = JSON.parse(readFileSync('timeline.json'))
const boundaries = ['b_ctf', 'b_carrapeta', 'detail', 'move', 'b_sky']
const starts = [0, ...boundaries.map(id => blocks.find(b => b.id === id).start)]
const run = promisify(execFile)
await Promise.all(starts.map(async (start, i) => {
  if (i < Number(process.env.FROM ?? 0)) return
  const end = starts[i + 1] ?? total
  const { stdout } = await run(process.execPath, [
    import.meta.dirname + '/overlay.mjs', 'film', String(start), String(end), 'ov/' + i + '.mov',
  ], { env: { ...process.env, GPU: '0' } })
  console.log(i, stdout)
}))
writeFileSync('ov/list.txt', starts.map((_, i) => "file '" + i + ".mov'\n").join(''))
