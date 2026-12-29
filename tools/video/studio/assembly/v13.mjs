import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { work } from '../work.mjs'

work()
const audioOnly = process.argv.includes('--audio-only')
if (!audioOnly) await import('./assemble.mjs')
await import('../audio/stems.mjs')
await import('../audio/ride.mjs')

function ffmpeg(...args) {
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...args], { stdio: 'inherit' })
}
ffmpeg('-i', 'body.mp4', '-i', 'stems/mix.wav', '-i', 'capa.jpg',
  '-map', '0:v:0', '-map', '1:a', '-map', '2', '-c:v', 'copy', '-c:a', 'aac',
  '-b:a', '192k', '-disposition:v:1', 'attached_pic', '-movflags', '+faststart', 'final13.mp4')

if (!audioOnly) {
  mkdirSync('rev13', { recursive: true })
  // Review windows in seconds from the start of the finished picture.
  const windows = [
    ['lojas', 63, 20], ['reinos', 154.2, 12], ['zpc', 411.6, 24], ['recarga', 525.9, 47], ['radio', 723.9, 26], ['trajes', 749.3, 40],
    ['molhado', 888.5, 15], ['vulcao', 913.9, 18], ['erupcao', 931.9, 39],
  ]
  for (const [name, start, duration] of windows) {
    ffmpeg('-ss', String(start), '-t', String(duration), '-i', 'final13.mp4', '-map', '0:v:0',
      '-vf', 'fps=1,scale=640:-1,tile=4x3', 'rev13/' + name + '-%d.jpg')
  }
  ffmpeg('-i', 'final13.mp4', '-map', '0:v:0', '-vf', 'fps=1/12,scale=480:-1,tile=5x5', 'rev13/geral-%d.jpg')
}
