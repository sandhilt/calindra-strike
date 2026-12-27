import { shotTiming } from '../video/engine/film.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { cameraAt, flowAt, type Key } from '../video/engine/camera.ts'
import { cutFrames, timeline } from '../video/engine/timeline.ts'
import { markup, placeCards } from '../video/engine/cards.ts'
import { captions } from '../video/engine/overlay.ts'
import { synth } from '../video/engine/synth.ts'
import { library } from '../video/engine/effects.ts'
import { score } from '../video/engine/score.ts'
import { replay } from '../video/engine/scripted-players.ts'
import * as script from '../video/episodes/exemplo/script.ts'
import { CUES } from '../video/episodes/exemplo/cues.ts'
import { CUTS } from '../video/episodes/exemplo/cuts.ts'

const t = timeline({ ...script, CUES, CUTS }, { intro: 2.5, bag: 2.5, call: 2.5 })

test('a flowing camera passes every key without stopping at the middle one', () => {
  const keys: Key[] = [[0, 0, 0, 0, 0, 0, 0], [1, 10, 0, 0, 0, 0, 0], [2, 20, 0, 0, 0, 0, 0]]
  const speed = (at: typeof cameraAt) => (at(keys, 1.05)[0]! - at(keys, 0.95)[0]!) / 0.1
  assert.ok(Math.abs(flowAt(keys, 1)[0]! - 10) < 1e-9)
  assert.ok(speed(flowAt) > 9)
  assert.ok(speed(cameraAt) < 3)
  assert.deepEqual(flowAt(keys, 5), [20, 0, 0, 0, 0, 0])
})

test('camera eases position, target and field of view and holds the last key', () => {
  const keys: Key[] = [
    [0, 0, 0, 0, 1, 2, 3, 50],
    [4, 32, 0, 0, 1, 2, 35, 82],
  ]
  assert.deepEqual(cameraAt(keys, 1), [5, 0, 0, 1, 2, 8, 55])
  assert.deepEqual(cameraAt(keys, 5), keys[1].slice(1))
  assert.equal(cutFrames([{ shot: 'x', inPoint: 0.5, seconds: 2 }], 2)[0].first, 15)
  assert.equal(
    cutFrames(
      Array.from({ length: 29 }, () => ({ shot: 'x', seconds: 32 / 29 })),
      32,
    ).reduce((n, c) => n + c.frames, 0),
    960,
  )
})

test('replay emits only due messages and answers ping in server time', () => {
  const rows: [number, string][] = [
    [0, '{"t":"welcome","time":5000}'],
    [50, '{"t":"snap"}'],
  ]
  const messages: string[] = []
  runInNewContext(
    replay(rows) +
      `
    const ws = new window.WebSocket()
    ws.addEventListener('message', e=>messages.push(e.data))
    ws.send('{"t":"hello"}')
    window.pump(49)
    ws.send('{"t":"ping","c":2}')
    window.pump(50)
  `,
    { window: { elapsed: 49 }, EventTarget, Event, MessageEvent, messages, setTimeout: (fn: () => void) => fn() },
  )
  assert.deepEqual(messages, [rows[0][1], '{"t":"pong","c":2,"s":5049}', rows[1][1]])
})

test('cards use block offsets, escape copy and keep radio captions written', () => {
  const [span] = placeCards(t, {
    arena: [
      { kind: 'versus', title: 'A & B', at: 1, seconds: 3, sides: ['A', 'B'], rows: [['Tempo', '5', '10']] },
    ],
  })
  assert.equal(span.time, 11)
  assert.match(markup(span.card), /A &amp; B/)
  assert.match(markup(span.card), /<td>10/)
  assert.match(captions(t)[2].text, /RÁDIO.*Forja/)
  assert.throws(() => placeCards(t, { scope: [{ kind: 'tier', label: 'Alto', at: 4, seconds: 2 }] }), /Outside/)
})

test('all effects synthesize finite audio and theme selection is independent of block id', () => {
  const audio = synth(0.25)
  for (const [name, play] of Object.entries(library(audio))) {
    audio.mix.fill(0)
    play(0, 0.25)
    assert.ok(audio.mix.every(Number.isFinite) && audio.mix.some(Boolean), name)
  }
  function render(id: string, theme: 'ctf' | 'drive') {
    const s = synth(0.25)
    score({ ...t, blocks: [{ id, start: 0, end: 0.25, theme, progression: 'dbga' }] }, s)
    return s.mix
  }
  assert.deepEqual(render('a', 'ctf'), render('b', 'ctf'))
  assert.notDeepEqual(render('a', 'ctf'), render('a', 'drive'))
})

test('slow playback scales the cut offset while keeping the source start', () => {
  const shot = { replay: 'round', from: 10, slow: 0.5 }
  const { elapsed, stepMs } = shotTiming(shot)
  assert.equal(elapsed(60), 11)
  assert.equal(stepMs, 500 / 30)
  assert.throws(() => shotTiming({ ...shot, slow: 0 }), /timing/)
  const key: Key = [1, 2, 3, 4, 5, 6, 7]
  assert.throws(() => shotTiming({ ...shot, cam: [key, key] }), /camera/)
})
