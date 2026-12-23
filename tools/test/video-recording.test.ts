import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { page } from '../video/engine/cdp.ts'
import { saveTake } from '../video/engine/recording.ts'
import { serverListening } from '../video/episodes/novidades-upstream/recorders/server.ts'

test('only the child listen message for the exact loopback port signals readiness', () => {
  const output = '2026-12-23 calindra-strike server on 127.0.0.1:7461 origins=http://localhost'
  assert.ok(serverListening(output, '7461'))
  assert.ok(!serverListening(output, '746'))
  assert.ok(!serverListening('fatal listen EADDRINUSE 127.0.0.1:7461', '7461'))
})

function folder() {
  mkdirSync('tools/video/out', { recursive: true })
  return mkdtempSync('tools/video/out/test-')
}

test('an incomplete or unserializable take leaves the previous replay intact', t => {
  const dir = folder()
  t.after(() => rmSync(dir, { recursive: true }))
  const path = join(dir, 'match.json')
  saveTake(path, [[0, { t: 'welcome' }], [10, { t: 'snap' }]])
  const good = readFileSync(path, 'utf8')
  assert.throws(() => saveTake(path, [[0, { t: 'welcome' }]]), /Incomplete/)
  const broken = { t: 'snap', invalid: 1n }
  assert.throws(() => saveTake(path, [[0, { t: 'welcome' }], [10, broken]]), /BigInt/)
  assert.equal(readFileSync(path, 'utf8'), good)
  saveTake(path, [[0, '{"t":"welcome"}'], [20, '{"t":"snap"}']])
  assert.notEqual(readFileSync(path, 'utf8'), good)
  assert.deepEqual(readdirSync(dir), ['match.json'])
})

test('a failed Chromium launch removes its temporary profile', async t => {
  const out = folder()
  t.after(() => rmSync(out, { recursive: true }))
  await assert.rejects(page({ out, browser: './missing-browser', ffmpeg: '', ffprobe: '', uv: '' },
    async () => assert.fail('unexpected browser')), /ENOENT|EPERM/)
  assert.deepEqual(readdirSync(out), [])
})
