import assert from 'node:assert/strict'
import test from 'node:test'
import { validateShot } from '../video/engine/film.ts'
import { add, localFrame, project, stageProblems, stagedShot, stageRows, type Scene } from '../video/game/stage.ts'

// an open stretch of the Forja yard
const F = localFrame(-700, 0, 0)
const duel: Scene = {
  map: 'forja', mode: 'ffa', seconds: 2, slow: 0.5,
  players: [
    { id: 1, name: 'a', color: 1, weapon: 2, pos: () => F(-100, 0), aim: () => F(100, 0, 44) },
    { id: 2, name: 'b', color: 2, weapon: 2, pos: () => F(100, 0), aim: () => F(-100, 0, 64), dies: 1 },
  ],
  shots: [{ at: 1, by: 1, to: 2, kill: true }],
  camera: () => ({ eye: F(0, 260, 100), target: F(0, 0, 40), fov: 60 }),
}

test('a staged kill reaches a standing victim one frame before the victim stops being drawn alive', () => {
  const from = 1.5, frame = 0.5 / 30
  const rows = stageRows(duel, from, from + 1).map(([ms, data]) => ({ ms, ...JSON.parse(data) }))
  assert.equal(rows[0].t, 'welcome')
  assert.equal(rows[0].match.phase, 'live')
  // the client hides the player who has its own id
  assert.ok(!rows[0].roster.some((r: unknown[]) => r[0] === rows[0].id))
  assert.deepEqual(rows[0].roster.map((r: unknown[]) => r[1]), ['a', 'b'])
  assert.ok(rows.every((row, i) => !i || row.ms >= rows[i - 1].ms))
  assert.ok(rows.at(-1).ms >= (from + 1) * 1000)
  // frame 30 is the clip second 1
  const drawn = (j: number) => (from + j * frame) * 1000
  const kill = rows.find(r => r.t === 'ev' && r.e.some((e: { k: string }) => e.k === 'kill'))
  assert.ok(kill.ms > drawn(29) && kill.ms <= drawn(30))
  const flags = (ms: number) => rows.findLast(r => r.t === 'snap' && r.ms <= ms).ps[1][6]
  // the client draws 100 ms behind
  assert.ok(flags(drawn(29) - 100))
  assert.equal(flags(drawn(30) - 100), 0)
  assert.ok(rows.every(r => r.t !== 'snap' || r.time === rows[0].time + r.ms))
})

test('staging checks report a camera that cannot see, and the shot carries one key per frame', () => {
  assert.deepEqual(stageProblems(duel), [])
  const behind = stageProblems({ ...duel, camera: () => ({ eye: F(0, 260, 100), target: F(0, 520, 100), fov: 60 }) })
  assert.ok(behind.some(p => p.startsWith('out of frame: 1')))
  const buried = stageProblems({ ...duel, camera: () => ({ eye: [0, 100, 260], target: F(0, 0), fov: 60 }) })
  assert.ok(buried.some(p => p.startsWith('camera inside the map')))
  assert.ok(Math.abs(project(duel.camera(0), F(0, 0, 40)).x) < 1e-9)
  assert.deepEqual(add([1, 2, 3], [1, 1, 1]), [2, 3, 4])
  const shot = stagedShot(duel)
  validateShot({ duel: shot }, 'duel')
  assert.equal(shot.cam?.length, 61)
  assert.equal(shot.slow, 0.5)
})
