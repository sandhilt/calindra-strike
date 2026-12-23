import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { encode, probe, type Options } from './io.ts'
import type { Timeline } from './timeline.ts'

export async function assemble(o: Options, t: Timeline) {
  writeFileSync(join(o.out, 'clips.txt'), t.cuts.map((_, i) => 'file ' + i + '.mp4\n').join(''))
  const speech = [...t.lines, ...t.game]
  const filters = ['[0:v][1:v]overlay=format=auto,format=yuv420p[v]']
  const tracks = ['[2:a]']
  for (const [i, line] of speech.entries()) {
    filters.push(`[${i+3}:a]aresample=48000,aformat=channel_layouts=mono,loudnorm=I=-16:TP=-2,aresample=48000,adelay=${Math.round(line.time*1000)}:all=1[s${i}]`)
    tracks.push('[s' + i + ']')
  }
  filters.push(tracks.join('') + 'amix=inputs=' + tracks.length + ':normalize=0,alimiter=limit=0.95:latency=1[a]')
  writeFileSync(join(o.out, 'filters.txt'), filters.join(';\n'))
  await encode(o, ['-f', 'concat', '-i', 'clips.txt', '-f', 'concat', '-i', 'cards.txt', '-i', 'music.wav',
    ...speech.flatMap(line => ['-i', 'voice/' + line.id + '.wav']),
    '-filter_complex_script', 'filters.txt', '-map', '[v]', '-map', '[a]', '-t', String(t.total),
    '-c:v', 'libx264', '-crf', '17', '-c:a', 'aac', '-movflags', '+faststart', 'video.mp4'])
}

export async function check(o: Options, t: Timeline) {
  const { stdout } = await probe(o.ffprobe, ['-v', 'error', '-show_entries',
    'stream=codec_type,nb_frames,duration', '-of', 'json', join(o.out, 'video.mp4')])
  const streams: { codec_type: string, nb_frames: string, duration: string }[] = JSON.parse(stdout).streams
  const frames = t.cuts.reduce((sum, cut) => sum + cut.frames, 0)
  if (!streams.some(s => s.codec_type === 'video' && Number(s.nb_frames) === frames)) throw Error('Expected ' + frames + ' frames')
  if (!streams.some(s => s.codec_type === 'audio' && Math.abs(Number(s.duration) - t.total) < .1)) throw Error('Missing or truncated audio')
  console.log(frames, 'frames and', t.total, 'seconds of audio')
}
