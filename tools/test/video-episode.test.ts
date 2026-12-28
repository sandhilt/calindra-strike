import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { markup, placeCards } from '../video/engine/cards.ts'
import { cameraHook } from '../video/engine/camera.ts'
import { layerFrame } from '../video/engine/compose.ts'
import { needsBefore, validateShot } from '../video/engine/film.ts'
import { stageProblems } from '../video/game/stage.ts'
import { SCENES } from '../video/episodes/novidades-upstream/stages-v8.ts'
import { ambientFilters, mixSound } from '../video/engine/music.ts'
import { score } from '../video/engine/score.ts'
import { levelScore } from '../video/engine/level.ts'
import { synth, frame } from '../video/engine/synth.ts'
import { timeline, type Script } from '../video/engine/timeline.ts'
import * as episode from '../video/episodes/novidades-upstream/script.ts'
import { CARDS } from '../video/episodes/novidades-upstream/cards.ts'
import { CUES } from '../video/episodes/novidades-upstream/cues.ts'
import { CUTS } from '../video/episodes/novidades-upstream/cuts.ts'
import { SHOTS } from '../video/episodes/novidades-upstream/shots.ts'
import { measured } from '../video/episodes/novidades-upstream/timing.ts'

test('novidades-upstream resolves every cut and nested source at the measured speech timings', () => {
  const t = timeline({ ...episode, CUES, CUTS }, measured)
  assert.equal(t.total, 830.9 + 8)
  assert.equal(t.cuts.reduce((n, c) => n + c.frames, 0), 25167)
  const ids = new Set(t.blocks.map(b => b.id))
  for (const item of [...CUES, ...episode.LINES, ...episode.GAME]) assert.ok(ids.has(item.block), item.block)
  for (const c of CUTS) validateShot(SHOTS, c.shot)
  assert.throws(() => validateShot({ a: { compose: { layers: [{ shot: 'a' }] } } }, 'a'), /Circular/)
  assert.throws(() => validateShot({ a: { compose: { layers: [{ shot: 'b' }] } } }, 'a'), /Missing shot b/)
  for (const { card } of placeCards(t, CARDS)) {
    for (let i = 0; i < card.seconds; i += 0.25) assert.doesNotMatch(markup(card, i), /undefined|NaN/)
  }
})

const script: Script = {
  BLOCKS: [{ id: 'pause', seconds: 0.4, breath: true }, { id: 'title', seconds: 0.2, theme: 'drive' }],
  LINES: [], GAME: [], MUSIC: [], CUES: [], CUTS: [{ shot: 'title', seconds: 0.6 }],
  MAX_GAP: 0.2,
}

test('a breath begins the next theme uninterrupted and exempts only its length from the gap', () => {
  const t = timeline(script, {})
  const a = synth(t.total), b = synth(t.total)
  score(t, a)
  score({ ...t, blocks: [{ ...t.blocks[1], start: 0 }] }, b)
  assert.ok(a.mix.some(Boolean))
  assert.deepEqual(a.mix, b.mix)
  assert.throws(() => timeline(script, {}, 0.19), /Silence/)
  assert.throws(() => timeline({ ...script, BLOCKS: script.BLOCKS.slice(0, 1) }, {}), /breath/)
})

test('ambient filtering, labelled intervals, animated cards and mix options', () => {
  assert.equal(ambientFilters('fryer'), 'highpass=f=3000,bandpass=f=6000:width_type=q:w=0.8,tremolo=f=13:d=0.4')
  for (const { kind } of episode.SOUNDS) assert.match(ambientFilters(kind), /tremolo/)
  const t = timeline({ ...script, SOUNDS: [
    { block: 'pause', at: 0, seconds: 0.1, kind: 'water' },
    { block: 'title', at: 0, seconds: 0.2, kind: 'air', label: 'A & B' },
  ] }, {})
  const cards = placeCards(t, {})
  assert.equal(cards.length, 1)
  assert.equal(cards[0].time, 0.4)
  assert.match(markup(cards[0].card), /A &amp; B/)
  assert.equal(markup({ at: 0, seconds: 1, kind: 'html', render: t => '<b>'+t+'</b>' }, 0.2), '<b>0.2</b>')
  assert.deepEqual(t.mix, { volume: 1.35, threshold: 0.045, ratio: 2.6, bedDb: -23.5, breathDb: -19, maxGainDb: 14 })
  const MIX = { volume: 0, threshold: 0.1, ratio: 4, bedDb: -24, breathDb: -18, maxGainDb: 12 }
  assert.deepEqual(timeline({ ...script, MIX }, {}).mix, MIX)
})

test('the topic column lights exactly one topic in every narrated scene of novidades-upstream', () => {
  const { agenda, topicsAt } = createRequire(import.meta.url)('../video/episodes/novidades-upstream/agenda.mjs')
  const { blocks } = timeline({ ...episode, CUES, CUTS }, measured)
  agenda(blocks, [], episode.LINES)
  for (const { id, start } of blocks) {
    if (['cover', 'open', 'end'].includes(id)) continue
    const lit = topicsAt(start + 0.1).match(/class="new"/g)?.length
    assert.equal(lit, id.includes('close') ? 8 : 1, id)
  }
  const konami = blocks.find(b => b.id === 'konami')
  assert.ok(konami)
  assert.equal(topicsAt(konami.start + 6), '')
  assert.equal(topicsAt(blocks[4].start, 'roll'), '')
  const shops = blocks.find(b => b.id === 'lojas')
  assert.ok(shops)
  assert.notEqual(topicsAt(shops.end - 16), '')
  assert.equal(topicsAt(shops.end - 10), '', 'the shop signs stay in view')
})

test('the side list never shows a topic before the video reaches it', () => {
  const { agenda, topicsAt, TOPICS } = createRequire(import.meta.url)('../video/episodes/novidades-upstream/agenda.mjs')
  const { blocks } = timeline({ ...episode, CUES, CUTS }, measured)
  agenda(blocks, [], episode.LINES)
  for (const [i, b] of blocks.entries()) {
    if (['cover', 'open', 'end', 'close'].includes(b.id)) continue
    const id = b.id.startsWith('b_') ? blocks[i + 1]?.id : b.id
    const group = TOPICS.find(([, topics]: [string, [string, string][]]) => topics.some(([key]) => key.split(',').includes(id)))
    if (!group) continue
    const cur = group[1].findIndex(([key]: [string, string]) => key.split(',').includes(id))
    const html = topicsAt(b.start + 0.1)
    for (const [, name] of group[1].slice(cur + 1)) assert.ok(!html.includes('>' + name + '</div>'), name + ' at ' + b.id)
  }
})

test('every change of subject gets a banner or a breath, and finished chapters fold', () => {
  const { agenda, topicsAt, bannerAt, TOPICS } = createRequire(import.meta.url)('../video/episodes/novidades-upstream/agenda.mjs')
  const { blocks, total } = timeline({ ...episode, CUES, CUTS }, measured)
  const narrated = blocks.filter(b => b.id !== 'cover').map(b => ({ ...b, start: b.start - 8, end: b.end - 8 }))
  agenda(narrated, [], episode.LINES)
  for (const [i, b] of narrated.entries()) {
    const listed = TOPICS.some(([, topics]: [string, [string, string][]]) => topics.some(([id]) => id.split(',')[0] === b.id))
    const announced = narrated[i - 1]?.id.startsWith('b_')
    assert.equal(!!bannerAt(b.start + 0.5), listed && !announced && b.id !== 'shop', b.id)
  }
  assert.equal(topicsAt(total - 8 - 6).match(/<i>✓/g)?.length, TOPICS.length - 1)
})

test('the film leaves out the bomb site letters at the size the game draws them', () => {
  const bomb = readFileSync(new URL('../../client/src/game/render/bomb.ts', import.meta.url), 'utf8')
  const size = bomb.match(/SITE_LABEL_SIZE_UNITS = (\d+)/)?.[1]
  assert.ok(cameraHook.includes('this.scale.x === ' + size))
})

test('the hand staged scenes are clear, in frame and on the floor', () => {
  for (const [id, scene] of Object.entries(SCENES)) assert.deepEqual(stageProblems(scene), [], id)
})

test('the cover holds the old menu and dissolves into the new one, filmed from the older checkout', () => {
  const cover = SHOTS.e00f
  assert.ok('compose' in cover)
  assert.deepEqual(cover.compose.layers.map(l => [l.shot, l.at ?? 0]), [['oldMenu', 0], ['newMenu', 2.2], ['newMenu', 4]])
  assert.ok(needsBefore(SHOTS, ['e00f']) && needsBefore(SHOTS, ['ba0']))
  assert.ok(!needsBefore(SHOTS, ['newMenu', 'v8l1']))
})

test('source frame selection supports offsets, retiming, looping and last-frame holds', () => {
  const layer = { shot: 'a', at: 1, from: 0.5, seconds: 1, speed: 2 }
  assert.equal(layerFrame(layer, 0), -1)
  assert.equal(layerFrame(layer, 1.25), 30)
  assert.equal(layerFrame(layer, 1.5), 44)
  assert.equal(layerFrame({ ...layer, loop: true }, 1.5), 15)
})

test('only labelled demonstrations replace the score inside their sample range', () => {
  const samples = new Float32Array(48000).fill(1)
  const mix = new Float32Array(192000).fill(0.5)
  mixSound(mix, samples, { time: 0.5 })
  assert.ok(mix[96000] > 0.5)
  mixSound(mix, samples, { time: 0.5, label: 'Fonte' })
  assert.equal(mix[47999], 0.5)
  assert.equal(mix[48000], 0)
  assert.ok(Math.abs(mix[96000] - 10 ** (-21 / 20)) < 1e-6)
  assert.equal(mix[144000], 0.5)
})

test('composites reject source controls even on nested shots', () => {
  for (const option of [{ slow: 1 }, { from: 0 }, { actions: [] }, { cam: [] }]) {
    assert.throws(() => validateShot({
      outer: { compose: { layers: [{ shot: 'inner' }] } },
      inner: { compose: { layers: [] }, ...option },
    }, 'outer'), new RegExp('Composite shot inner does not support ' + Object.keys(option)[0]))
  }
})

test('spill may reach a breath boundary but cannot enter or cross it', () => {
  const scene = {
    ...script, BLOCKS: [{ id: 'intro', seconds: 1 }, ...script.BLOCKS],
    GAME: [{ id: 'call', block: 'intro', at: 0, text: 'Oi', voice: 'Maria', spill: true }],
    CUTS: [{ shot: 'title', seconds: 1.6 }],
  }
  timeline(scene, { call: 1 })
  for (const call of [1.001, 1.5]) assert.throws(() => timeline(scene, { call }), /call overlaps a breath/)
})

test('the impact commentary has two independent cues and the hammer follows at 23.9 s', () => {
  assert.deepEqual(episode.LINES.filter(l => ['w2b', 'w3', 'x13', 'x13b'].includes(l.id)).map(l => [l.id, l.at]),
    [['w2b', 18.6], ['w3', 23.05], ['x13', 12.7], ['x13b', 17.2]])
})

test('score levels audible beds, lifts breaths and limits peaks without changing the source', () => {
  const t = timeline({
    ...script, MAX_GAP: 10, CUTS: [{ shot: 'title', seconds: 8 }],
    BLOCKS: ['quiet', 'loud', 'pause', 'silent'].map(id => ({ id, seconds: 2, breath: id === 'pause' })),
    MUSIC: [{ block: 'quiet', station: 'menu', at: 0, seconds: 0.5 }],
    SOUNDS: [{ block: 'quiet', kind: 'air', label: 'Ar', at: 0.5, seconds: 0.5 }],
  }, {})
  const index = (seconds: number) => frame(seconds) * 2
  const source = new Float32Array(index(8))
  source.fill(1, 0, index(1))
  source.fill(0.02, index(1.5), index(2))
  source.fill(0.3, index(2), index(6))
  source[index(2)] = -1
  const out = levelScore(source, t)
  const db = (time: number) => 20 * Math.log10(out[index(time)])
  assert.equal(source[0], 1)
  assert.ok(Math.abs(db(1.9) + 23.5) < 0.1)
  assert.ok(Math.abs(db(1.9) - db(3.9)) < 1)
  assert.ok(db(5.9) > db(3.9))
  assert.ok(out.subarray(index(6)).every(x => x === 0))
  assert.ok(out.every(x => Math.abs(x) <= 1))
  const capped = levelScore(source, { ...t, mix: { ...t.mix, maxGainDb: 0 } })
  assert.equal(capped[index(1.9)], source[index(1.9)])
})

test('the delivered cut uses every take and holds the hammer for four seconds', () => {
  const used = new Set(CUTS.map(c => c.shot))
  for (const id of used) {
    const shot = SHOTS[id]
    if ('compose' in shot) for (const layer of shot.compose.layers) used.add(layer.shot)
  }
  assert.deepEqual(used, new Set(Object.keys(SHOTS)))
  const roll = CUTS.filter(c => c.shot.startsWith('roll'))
  assert.equal(roll[23].shot, 'roll0')
  assert.deepEqual(roll.map(c => c.seconds), Array.from({ length: 29 }, (_, i) => i === 23 ? 4 : 1))
  const tier = SHOTS.v7q1
  assert.ok('compose' in tier)
  assert.deepEqual(tier.compose.layers.map(l => l.shot), ['q7ah', 'q7al', 'q7ap'])
})

test('a shot used by a breath block appears in no other cut', () => {
  const t = timeline({ ...episode, CUES, CUTS }, measured)
  const blockAt = (time: number) => t.blocks.find(b => time >= b.start && time < b.end)
  let start = 0
  const cuts = CUTS.map(cut => {
    const block = blockAt(start + 0.01)
    start += cut.seconds
    return { shot: cut.shot, breath: !!block?.breath, inPoint: cut.inPoint ?? 0, seconds: cut.seconds }
  })
  cuts.forEach(({ shot, breath, inPoint, seconds }, i) => {
    if (!breath) return
    for (const [j, other] of cuts.entries()) {
      // one take may run on from the breath into the block it announces
      const runsOn = j === i + 1 && other.inPoint === inPoint + seconds
      if (j !== i && !runsOn) assert.notEqual(other.shot, shot, shot + ' at cut ' + j)
    }
  })
  assert.ok(cuts.some(c => c.breath))
})
