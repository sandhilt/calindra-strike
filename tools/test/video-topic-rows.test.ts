import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const { visibleRows, arrivalProgress } = createRequire(import.meta.url)('../video/episodes/novidades-upstream/topic-rows.mjs')

test('the side list draws the rows told so far and no later one', () => {
  const rows = ['a', 'b', 'c']
  assert.deepEqual(visibleRows(rows, 0), ['a'])
  assert.deepEqual(visibleRows(rows, 1), ['a', 'b'])
  assert.deepEqual(visibleRows(rows, 2), rows, 'the closing recap passes the last index and gets them all')
})

test('a row slides in after its delay: 0.4 s for a chapter first topic, 0.1 s after', () => {
  const hidden = (t: number, index: number) => assert.ok(arrivalProgress(t, 10, index) < 1e-9, `t=${t} index=${index}`)
  hidden(9.9, 0)
  hidden(10.4, 0)
  hidden(10.05, 1)
  hidden(10.1, 1)
  assert.ok(Math.abs(arrivalProgress(10.4 + 0.45, 10, 0) - 1) < 1e-9)
  assert.ok(Math.abs(arrivalProgress(10.1 + 0.45 + 1, 10, 1) - 1) < 1e-9)
  const half = arrivalProgress(10.4 + 0.225, 10, 0)
  assert.ok(half > 0.8 && half < 0.9, 'ease-out cubic, so most of the slide is done by the midpoint: ' + half)
})
