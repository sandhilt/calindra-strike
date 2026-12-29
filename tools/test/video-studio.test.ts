import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { mediaRoot } from '../video/studio/paths.ts'

test('studio media defaults to ignored video output', () => {
  assert.equal(mediaRoot(), resolve(import.meta.dirname, '../video/out/studio'))
  assert.equal(mediaRoot(''), mediaRoot())
})

test('relative media overrides follow the module and absolute paths stay fixed', () => {
  const dir = resolve(import.meta.dirname, '../video/out/copy')
  assert.equal(mediaRoot('../out/copy'), dir)
  assert.equal(mediaRoot(dir), dir)
})
