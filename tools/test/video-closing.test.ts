import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import test from 'node:test'
import { closing } from '../video/engine/closing.ts'

const listeners = () => ['SIGINT', 'SIGTERM', 'SIGHUP', 'uncaughtException'].map(e => process.listenerCount(e))

test('a browser is closed once after success and after failure, leaving no listeners', async () => {
  const before = listeners()
  let closes = 0
  const close = async () => { closes++ }
  await closing(close, async () => {})
  assert.equal(closes, 1)
  await assert.rejects(closing(close, async () => { throw Error('shot failed') }), /shot failed/)
  assert.equal(closes, 2)
  assert.deepEqual(listeners(), before)
})

const url = new URL('../video/engine/closing.ts', import.meta.url).href
// A film that never finishes on its own, with a browser that takes a moment to close.
const film = (then: string) => spawn(process.execPath, ['--input-type=module', '-e', `
  import { closing } from '${url}'
  const close = () => new Promise(r => setTimeout(() => { console.log('closed'); r() }, 50))
  await closing(close, () => new Promise(() => { setInterval(() => {}, 1000); console.log('open'); ${then} }))
`], { stdio: ['ignore', 'pipe', 'ignore'] })

test('a browser is closed when the film is interrupted or crashes', async () => {
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', undefined] as const) {
    const child = film(signal ? '' : "setTimeout(() => { throw Error('crash') })")
    let out = ''
    child.stdout.on('data', data => {
      out += data
      if (signal && String(data).includes('open')) child.kill(signal)
    })
    const [code, killed] = await once(child, 'close')
    assert.match(out, /closed/, signal ?? 'crash')
    assert.deepEqual([code, killed], signal ? [null, signal] : [1, null])
  }
})
