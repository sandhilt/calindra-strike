import { work } from '../work.mjs'
work()
// Split screens of v10w: the 24 climates, six per page in a 3x2 grid. node telas10.mjs [v10wp1 ... v10wp4]
// Copied from telas8.mjs: same tile scale, border and fade-in; the tiles here appear one after another within 0.7 s.
import { execFileSync } from 'node:child_process';
const PAGES = {"v10wp1":{"ids":["v10w_clear","v10w_extraSunny","v10w_clouds","v10w_overcast","v10w_mist","v10w_fog"],"d":3.4},"v10wp2":{"ids":["v10w_clearing","v10w_drizzle","v10w_rain","v10w_downpour","v10w_squall","v10w_storm"],"d":3.4},"v10wp3":{"ids":["v10w_lightSnow","v10w_snow","v10w_sleet","v10w_thundersnow","v10w_blizzard","v10w_dryStorm"],"d":3.4},"v10wp4":{"ids":["v10w_gale","v10w_sandstorm","v10w_smog","v10w_embers","v10w_tropical","v10w_hurricane"],"d":3.4}};
const GRID = { 6: [3, 2] };
for (const p of process.argv[2] ? process.argv.slice(2) : Object.keys(PAGES)) {
  const { ids, d } = PAGES[p], [c, r] = GRID[ids.length], w = 1920 / c, h = 1080 / r, g = 3, gap = Math.min(0.22, 0.7 / (ids.length - 1));
  const f = ids.map((_, i) => `[${i}]scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w - 2 * g}:${h - 2 * g},setsar=1,format=rgba,fade=in:st=${(i * gap).toFixed(2)}:d=0.18:alpha=1[t${i}]`);
  let last = 'bg'; const o = ids.map((_, i) => { const q = last; last = 'o' + i; return `[${q}][t${i}]overlay=${(i % c) * w + g}:${Math.floor(i / c) * h + g}${i ? '' : ':shortest=1'}[${last}]`; });
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...ids.flatMap(i => ['-i', '../clips/' + i + '.mp4']), '-filter_complex', ['color=c=0x131313:s=1920x1080:r=30[bg]', ...f, ...o, `[${last}]format=yuv420p[v]`].join(';'), '-map', '[v]', '-frames:v', String(Math.round(d * 30)), '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', '-r', '30', '../clips/' + p + '.mp4'], { stdio: 'inherit' });
}
