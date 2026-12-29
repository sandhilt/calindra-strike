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
  '-b:a', '192k', '-disposition:v:1', 'attached_pic', '-movflags', '+faststart', 'final12.mp4')

if (!audioOnly) {
  mkdirSync('rev12', { recursive: true })
  // Review windows in seconds from the start of the finished picture.
  const windows = [
    ['life', 70.9, 32], ['recarga', 501.4, 31], ['trajes', 703.1, 32],
    ['molhado', 834.3, 11], ['vulcao', 855.7, 17], ['erupcao', 872, 26],
  ]
  for (const [name, start, duration] of windows) {
    ffmpeg('-ss', String(start), '-t', String(duration), '-i', 'final12.mp4', '-map', '0:v:0',
      '-vf', 'fps=1,scale=640:-1,tile=4x3', 'rev12/' + name + '-%d.jpg')
  }
  ffmpeg('-i', 'final12.mp4', '-map', '0:v:0', '-vf', 'fps=1/12,scale=480:-1,tile=5x5', 'rev12/geral-%d.jpg')
}
