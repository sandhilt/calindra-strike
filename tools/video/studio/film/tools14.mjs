// Lays the ten tool costumes (v14atool0 to v14atool9, extra-v14a.mjs) in a five by two grid: clips/v14atools.mp4.
import { execFileSync } from 'node:child_process';
import { media } from '../paths.ts';

const COLUMNS = 5, ROWS = 2, WIDTH = 384, HEIGHT = 540;
const cells = Array.from({ length: COLUMNS * ROWS }, (_, i) => i);
// A figure stands in the middle of its own 1920x1080 clip, so each cell keeps the central column at the cell's shape.
const crop = (i) => '[' + i + ':v]crop=768:1080:576:0,scale=' + WIDTH + ':' + HEIGHT + ':flags=lanczos[c' + i + ']';
const place = cells.map((i) => (i % COLUMNS) * WIDTH + '_' + Math.floor(i / COLUMNS) * HEIGHT).join('|');
execFileSync('ffmpeg', ['-y', '-v', 'error', ...cells.flatMap((i) => ['-i', media + '/clips/v14atool' + i + '.mp4']),
  '-filter_complex', cells.map(crop).join(';') + ';' + cells.map((i) => '[c' + i + ']').join('') + 'xstack=inputs=' + cells.length + ':layout=' + place + '[v]',
  '-map', '[v]', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-pix_fmt', 'yuv420p', media + '/clips/v14atools.mp4'], { stdio: 'inherit' });
