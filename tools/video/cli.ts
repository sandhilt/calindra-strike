import { placeCards, type Cards } from './engine/cards.ts'
import { defaultOrigin } from './game/browser.ts'
import { capture } from './game/recording.ts'
import { parseArgs } from 'node:util'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { safeId, resolveSpeech, timeline, type Script } from './engine/timeline.ts'
import { lengths, recordings, speak, windows } from './engine/voice.ts'
import { film, validateShot, type Shot } from './engine/film.ts'
import { overlay } from './engine/overlay.ts'
import { assemble, check } from './engine/assemble.ts'
import { listen } from './engine/listen.ts'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    gpu: { type: 'string' },
    before: { type: 'string' },
    port: { type: 'string' },
    origin: { type: 'string', default: defaultOrigin },
    seconds: { type: 'string' },
    id: { type: 'string' },
    browser: { type: 'string', default: 'chromium' },
    ffmpeg: { type: 'string', default: 'ffmpeg' },
    ffprobe: { type: 'string', default: 'ffprobe' },
    uv: { type: 'string', default: 'uv' },
    voice: { type: 'string', default: 'wav' },
    fake: { type: 'string' },
    stills: { type: 'boolean' },
    listen: { type: 'boolean' },
  },
})

const [step, episode] = positionals
const steps = ['speak', 'build', 'film', 'overlay', 'music', 'assemble', 'check']
if (positionals.length !== 2 || !['record', 'new', 'all', ...steps].includes(step)) {
  throw Error('Usage: node --run video -- <record|new|' + steps.join('|') + '|all> <episode>')
}
if (values.fake !== undefined && step !== 'build' && !(step === 'film' && values.stills)) {
  throw Error('--fake requires build or film --stills')
}
if (values.stills && step !== 'film') throw Error('--stills requires film')
if (!['windows', 'wav'].includes(values.voice)) throw Error('Use --voice wav or --voice windows')
const episodes = join(import.meta.dirname, 'episodes')
const dir = join(episodes, safeId(episode))
if (step === 'new') {
  mkdirSync(dir)
  cpSync(join(episodes, 'exemplo'), dir, { recursive: true })
  console.log('Created', dir)
  process.exit(0)
}

const load = (file: string) => import(pathToFileURL(join(dir, file + '.ts')).href)
const script: Script = { ...(await load('script')), ...(await load('cues')), ...(await load('cuts')) }
const { SHOTS }: { SHOTS: Record<string, Shot> } = await load('shots')
const { CARDS }: { CARDS: Cards } = await load('cards')
const { lines, game } = resolveSpeech(script)
const speech = [...lines, ...game]
const out = join(import.meta.dirname, 'out', episode)
const o = { ...values, out }
mkdirSync(out, { recursive: true })
if (step === 'record') {
  if (!values.id || !values.port || !values.seconds) throw Error('Specify --id --port --seconds')
  await capture(out, values.id, Number(values.port), Number(values.seconds), values.origin)
  process.exit(0)
}
const file = join(out, 'timeline.json')
for (const action of step === 'all' ? steps : [step]) {
  console.log(action, episode, out)
  if (action === 'speak') {
    await speak(speech, values.voice === 'windows' ? windows : recordings, out)
    continue
  }
  const fake = values.fake !== undefined
  const durations = fake
    ? Object.fromEntries(speech.map((l) => [l.id, Number(values.fake)]))
    : await lengths(o, speech)
  const t = timeline(script, durations)
  placeCards(t, CARDS)
  for (const { shot } of t.cuts) {
    validateShot(SHOTS, shot)
  }
  const json = JSON.stringify({ ...t, fake }, null, 2)
  if (action === 'build') {
    writeFileSync(file, json)
    console.log(t.total, 'seconds', fake ? '(simulated lengths, rebuild before production)' : '(measured)')
    continue
  }
  if (readFileSync(file, 'utf8') !== json)
    throw Error('Timeline changed. Run build and regenerate dependent outputs.')
  switch (action) {
    case 'film':
      await film(o, t, SHOTS, !!values.stills)
      break
    case 'overlay':
      await overlay(o, t, CARDS)
      break
    case 'music':
      await (await import('./engine/music.ts')).music(o, t)
      break
    case 'assemble':
      await assemble(o, t)
      break
    case 'check':
      await check(o, t)
      if (values.listen) await listen(o, t)
      else console.log('Speech recognition disabled. Use --listen to compare the mix with the script.')
      break
  }
}
