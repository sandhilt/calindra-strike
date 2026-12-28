import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { encode, probe, type Options } from './io.ts'
import type { Timeline } from './timeline.ts'

// Tuning values. The bed never swells past the narrator between sentences, and effects step back under speech.
const BED_CEILING = 'acompressor=threshold=-24dB:ratio=4:attack=60:release=350:detection=rms'
const EFFECTS_DUCK = 'sidechaincompress=threshold=0.03:ratio=4:attack=5:release=180'

export async function assemble(o: Options, t: Timeline) {
  writeFileSync(join(o.out, 'clips.txt'), t.cuts.map((_, i) => 'file ' + i + '.mp4\n').join(''))
  const speech = [...t.lines, ...t.game]
  const filters = ['[0:v][1:v]overlay=format=auto,format=yuv420p[v]']
  const narration: string[] = [],
    dialogue: string[] = []
  for (const [i, line] of speech.entries()) {
    const trim = line.trimEnd ? 'atrim=duration=' + (line.end - line.time).toFixed(3) + ',' : ''
    const effect =
      line.role === 'radio'
        ? 'highpass=f=350,lowpass=f=3400,acompressor=threshold=-24dB:ratio=6:makeup=4,volume=0.9,'
        : line.role === 'announcer'
          ? 'volume=1.3,'
          : ''
    filters.push(
      `[${i + 4}:a]${trim}aresample=48000,aformat=channel_layouts=mono,loudnorm=I=-16:TP=-2,aresample=48000,aformat=channel_layouts=stereo,${effect}adelay=${Math.round(line.time * 1000)}:all=1,aresample=async=1:first_pts=0[s${i}]`,
    )
    const bus = i < t.lines.length ? narration : dialogue
    bus.push('[s' + i + ']')
  }
  const mix = (inputs: string[]) => inputs.join('') + 'amix=inputs=' + inputs.length + ':normalize=0'
  const buses = []
  for (const [name, inputs] of [
    ['narration', narration],
    ['game', dialogue],
  ] as const) {
    if (!inputs.length) continue
    filters.push(mix(inputs) + '[' + name + ']')
    buses.push('[' + name + ']')
  }
  const { volume, threshold, ratio } = t.mix
  filters.push('[2:a]volume=' + volume + '[music]')
  if (buses.length) {
    filters.push(mix(buses) + ',apad=whole_dur=' + t.total + ',asplit=3[voice][key][fxkey]')
    filters.push('[music][key]sidechaincompress=threshold=' + threshold + ':ratio=' + ratio + ':attack=30:release=220,' + BED_CEILING + '[bed]')
    filters.push('[3:a][fxkey]' + EFFECTS_DUCK + '[fx]')
  }
  const tracks = buses.length ? ['[bed]', '[voice]', '[fx]'] : ['[music]', '[3:a]']
  filters.push(mix(tracks) + ',alimiter=limit=0.81:level=0:latency=1[a]')
  writeFileSync(join(o.out, 'filters.txt'), filters.join(';\n'))
  await encode(o, [
    '-f',
    'concat',
    '-i',
    'clips.txt',
    '-f',
    'concat',
    '-safe', '0', '-i',
    'cards.txt',
    '-i',
    'music.wav',
    '-i',
    'sfx.wav',
    ...speech.flatMap((line) => ['-i', 'voice/' + line.id + '.wav']),
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[v]',
    '-map',
    '[a]',
    '-t',
    String(t.total),
    '-c:v',
    'libx264',
    '-crf',
    '17',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    'video.mp4',
  ])
}

export async function check(o: Options, t: Timeline) {
  const { stdout } = await probe(o.ffprobe, [
    '-v',
    'error',
    '-show_entries',
    'stream=codec_type,nb_frames,duration',
    '-of',
    'json',
    join(o.out, 'video.mp4'),
  ])
  const streams: { codec_type: string; nb_frames: string; duration: string }[] = JSON.parse(stdout).streams
  const frames = t.cuts.reduce((sum, cut) => sum + cut.frames, 0)
  if (!streams.some((s) => s.codec_type === 'video' && Number(s.nb_frames) === frames))
    throw Error('Expected ' + frames + ' frames')
  if (!streams.some((s) => s.codec_type === 'audio' && Math.abs(Number(s.duration) - t.total) < 0.1))
    throw Error('Missing or truncated audio')
  console.log(frames, 'frames and', t.total, 'seconds of audio')
}
