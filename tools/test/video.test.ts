import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { timeline, cutFrames, type Script } from '../video/engine/timeline.ts'
import { splitCaption } from '../video/engine/overlay.ts'
import { record } from '../video/engine/scripted-players.ts'
import * as script from '../video/episodes/exemplo/script.ts'
import { CUES } from '../video/episodes/exemplo/cues.ts'
import { CUTS } from '../video/episodes/exemplo/cuts.ts'
import { SHOTS } from '../video/episodes/exemplo/shots.ts'

const example: Script = { ...script, CUES, CUTS }
const lengths = { intro: 2.5, bag: 2.5, call: 2.5 }

test('places cues, dialogue and station music relative to their blocks', () => {
  const t = timeline(example, lengths)
  assert.equal(t.total, 15)
  assert.equal(t.cues[1].time, 5)
  assert.equal(t.game[0].time, 10.4)
  assert.equal(t.music[0].time, 13)
  assert.throws(() => timeline({ ...example, CUES: [{ ...CUES[0], at: 5 }] }, lengths), /Outside/)
})

test('speech respects block edges, other voices and missing audio', () => {
  assert.throws(() => timeline(example, { ...lengths, call: 5 }), /Outside/)
  assert.throws(() => timeline(example, {}), /duration/)
  const GAME = [{ ...script.GAME[0], block: 'scope' }]
  assert.throws(() => timeline({ ...example, GAME }, lengths), /Overlap/)
})

test('silence includes leading and trailing gaps and only actual station coverage counts', () => {
  assert.throws(() => timeline({ ...example, LINES: script.LINES.slice(1) }, lengths), /Silence/)
  assert.throws(() => timeline({ ...example, GAME: [] }, lengths), /Silence/)
  assert.throws(() => timeline({ ...example, GAME: [], MUSIC: [] }, lengths), /Silence/)
  assert.doesNotThrow(() => timeline(example, { ...lengths, intro: 2 }))
})

test('cuts round absolute frame boundaries and must cover the film', () => {
  const cuts = [.15, .15, .7].map(seconds => ({ shot: 'a', seconds }))
  assert.deepEqual(cutFrames(cuts, 1).map(c => c.frames), [5, 4, 21])
  assert.throws(() => cutFrames(cuts, 2), /cover/)
})

test('captions retain accents, wrap words and bound long tokens', () => {
  assert.deepEqual(splitCaption('  A  mira do rifle!', 6), ['A mira', 'do', 'rifle!'])
  assert.deepEqual(splitCaption('precisão', 4), ['prec', 'isão'])
  assert.deepEqual(splitCaption(''), [])
})

test('scripted server sends a spectator welcome and snapshots without a socket', () => {
  const shot = SHOTS.duel
  assert.ok('match' in shot)
  const rows = record(shot.match, .2)
  assert.equal(JSON.parse(rows[0][1]).t, 'welcome')
  assert.ok(rows.some(([ms, data]) => ms > 0 && JSON.parse(data).t === 'snap'))
})

test('tracked video files and new sources fit the 200 kB limit', async () => {
  const cwd = join(import.meta.dirname, '../..')
  const { stdout } = await promisify(execFile)('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'tools/video'], { cwd })
  const files = stdout.split('\0').filter(Boolean)
  assert.ok(files.includes('tools/video/cli.ts'))
  for (const file of files) assert.ok(statSync(join(cwd, file)).size <= 200_000, file)
})
