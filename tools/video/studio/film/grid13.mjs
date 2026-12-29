// v13 all-weapon grid (the reload section's grade): the composites of reload2.sh, rebuilt as one rerunnable script.
// Geometry and clip order are reload2.sh's: y19a holds 14 guns and y19b 13, five columns. The precision cut (y32a, y32b)
// is two cells side by side. Every clip is filmed wide and each cell is cropped to what its own reload touches. Name labels are drawn by the studio Chrome (film/cdp.mjs) in Inter Bold.
// node grid13.mjs            prints which cells are filmed for each composite
// node grid13.mjs <id>...    composes v13g32a, v13g32b, v13g19a or v13g19b into M/clips
// A gun whose clip is not filmed yet leaves its cell empty, label included, so a composite can be rerun as clips arrive.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { launch } from './cdp.mjs';
import { media } from '../paths.ts';

const CLIPS = media + '/clips', PROBE = media + '/probe';
// The crop of a cell: the union, over the whole clip, of the pixels that are neither the backdrop nor the blue sleeves
// (the gun, the gloves, magazines and shells), with a margin, grown to the cell's aspect. null when the gun touches the frame.
const SCAN = { w: 480, h: 270, margin: 3 };
function frameOf(path, aspect) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-vf', 'fps=10,scale=' + SCAN.w + ':' + SCAN.h + ':flags=neighbor', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
  let x0 = SCAN.w, y0 = SCAN.h, x1 = 0, y1 = 0;
  const bg = raw.subarray(0, 3), size = SCAN.w * SCAN.h * 3;
  const solid = new Uint8Array(SCAN.w * SCAN.h);
  for (let start = 0; start < raw.length; start += size) {
    for (let i = 0; i < solid.length; i++) {
      const at = start + 3 * i, r = raw[at], g = raw[at + 1], b = raw[at + 2];
      solid[i] = Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) >= 18 && b <= r + 18 ? 1 : 0;
    }
    // Only pixels with solid neighbours count: the thin compression fringe of a sleeve would otherwise stretch the box.
    for (let y = 1; y < SCAN.h - 1; y++) {
      for (let x = 1; x < SCAN.w - 1; x++) {
        const i = y * SCAN.w + x;
        if (!(solid[i] && solid[i - 1] && solid[i + 1] && solid[i - SCAN.w] && solid[i + SCAN.w])) continue;
        x0 = Math.min(x0, x - 1); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y - 1); y1 = Math.max(y1, y + 1);
      }
    }
  }
  const cut = [x0 === 0 && 'left', y0 === 0 && 'top', x1 >= SCAN.w - 1 && 'right'].filter(Boolean).join(' ');
  const k = 1920 / SCAN.w;
  let w = (x1 - x0 + 2 * SCAN.margin) * k, h = (y1 - y0 + 2 * SCAN.margin) * k;
  w = Math.max(w, h * aspect); h = w / aspect;
  if (h > 1080) { h = 1080; w = h * aspect; }
  const clamp = (v, max) => Math.round(Math.max(0, Math.min(max, v)));
  return { cut, w: Math.floor(w / 2) * 2, h: Math.floor(h / 2) * 2, x: clamp((x0 + x1) / 2 * k - w / 2, 1920 - w), y: clamp((y0 + y1) / 2 * k - h / 2, 1080 - h) };
}
// A cell's picture ends above its name (h), so a sleeve can never run under the label.
const GRID = { w: 300, h: 196, x0: 28, y0: 236, dx: 310, dy: 238, cols: 5, label: { dx: 8, dy: 204, size: 24 } };
const PREC = { w: 760, h: 540, at: [[40, 220], [820, 220]], label: { dx: 20, dy: 564, size: 40 } };
const COMPOSITES = {
  v13g19a: { dur: 5.5, layout: GRID, cells: [
    ['v13rl-faisca', 'Faísca P9'], ['v13rl-skuld', 'Skuld G18'], ['v13rl-sindri', 'Sindri P2'], ['v13rl-gungnir', 'Gungnir .50'], ['v13rl-huginn', 'Huginn 5-7'],
    ['v13rl-corvos', 'Corvos'], ['v13rl-draupnir', 'Draupnir .44'], ['v13rl-brokkr', 'Brokkr SMG'], ['v13rl-loki', 'Loki M10'], ['v13rl-hel', 'Hel TMP'],
    ['v13rl-valq', 'Valquíria U45'], ['v13rl-skadi', 'Skadi P90'], ['v13rl-trovao', 'Trovão 12'], ['v13rl-tempest', 'Tempestade X14']] },
  v13g19b: { dur: 5.5, layout: GRID, cells: [
    ['v13rl-r7', 'Forja R7'], ['v13rl-berserk', 'Berserker AK'], ['v13rl-heimdall', 'Heimdall M4'], ['v13rl-tyr', 'Tyr Galil'], ['v13rl-freyr', 'Freyr F2'],
    ['v13rl-vidar', 'Vidar AUG'], ['v13rl-odin', 'Odin SG'], ['v13rl-ullr', 'Ullr Scout'], ['v13rl-awp', 'Mjölnir'], ['v13rl-fenrir', 'Fenrir G3'],
    ['v13rl-surtr', 'Surtr 550'], ['v13rl-ragnarok', 'Ragnarök'], ['v13rl-azt', 'Azeitadora']] },
  v13g32a: { dur: 2.6, layout: PREC, cells: [['v13rlp-awp', 'Mjölnir'], ['v13rlp-ullr', 'Ullr Scout']] },
  v13g32b: { dur: 2.6, layout: PREC, cells: [['v13rlp-fenrir', 'Fenrir G3', 0.5], ['v13rlp-surtr', 'Surtr 550', 0.5]] },
};

// Where cell k sits: grid cells from the top-left in rows of five; precision cells left to right.
function place(layout, k) {
  if (layout === GRID) return { x: GRID.x0 + (k % GRID.cols) * GRID.dx, y: GRID.y0 + Math.floor(k / GRID.cols) * GRID.dy, w: GRID.w, h: GRID.h, label: GRID.label };
  const [x, y] = PREC.at[k];
  return { x, y, w: PREC.w, h: PREC.h, label: PREC.label };
}

function cellsOf(id) {
  const c = COMPOSITES[id];
  return c.cells.map(([clip, name, ss], k) => ({ clip, name, ss, ...place(c.layout, k), filmed: existsSync(CLIPS + '/' + clip + '.mp4') }));
}

// Name labels as a transparent 1920x1080 PNG, one per filmed cell, in the studio Chrome.
async function labelsPng(cells, out) {
  const font = readFileSync(media + '/inter.woff2').toString('base64');
  const spans = cells.map(c => '<div style="left:' + (c.x + c.label.dx) + 'px;top:' + (c.y + c.label.dy) + 'px;font-size:' + c.label.size + 'px">' + c.name + '</div>').join('');
  const html = '<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,' + font + ') format("woff2")}'
    + 'html,body{margin:0;background:transparent}body{width:1920px;height:1080px;position:relative;overflow:hidden;font-family:Inter,sans-serif}'
    + 'div{position:absolute;color:#fff;font-weight:700;line-height:1;white-space:nowrap}</style>' + spans;
  const b = await launch();
  try {
    await b.send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(html).toString('base64') });
    await b.ev('document.fonts.ready.then(() => 1)');
    await b.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const { data } = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 1 } });
    writeFileSync(out, Buffer.from(data, 'base64'));
  } finally {
    await b.close();
  }
}

// One ffmpeg pass: a looped clip per filmed cell, cropped and scaled into its cell, then the labels on top.
async function compose(id) {
  const c = COMPOSITES[id], cells = cellsOf(id), filmed = cells.filter(x => x.filmed);
  if (filmed.length === 0) { console.log(id + ': no clip filmed yet, nothing written'); return; }
  const labels = PROBE + '/v13-labels-' + id + '.png';
  await labelsPng(filmed, labels);
  const args = ['-y', '-loglevel', 'error'], chains = ['color=0x17181c:s=1920x1080:r=30:d=' + c.dur + '[b0]'];
  filmed.forEach((cell, j) => {
    const f = frameOf(CLIPS + '/' + cell.clip + '.mp4', cell.w / cell.h);
    if (f.cut) console.log('  ' + cell.clip + ': the gun or a hand touches the edge of the clip: ' + f.cut);
    args.push('-stream_loop', '-1', ...(cell.ss ? ['-ss', String(cell.ss)] : []), '-t', String(c.dur), '-i', CLIPS + '/' + cell.clip + '.mp4');
    chains.push('[' + j + ':v]crop=' + f.w + ':' + f.h + ':' + f.x + ':' + f.y + ',scale=' + cell.w + ':' + cell.h + ':flags=lanczos,setpts=PTS-STARTPTS[c' + j + ']');
    chains.push('[b' + j + '][c' + j + ']overlay=' + cell.x + ':' + cell.y + '[b' + (j + 1) + ']');
  });
  args.push('-loop', '1', '-t', String(c.dur), '-i', labels);
  chains.push('[b' + filmed.length + '][' + filmed.length + ':v]overlay=0:0,format=yuv420p[out]');
  const out = CLIPS + '/' + id + '.mp4';
  args.push('-filter_complex', chains.join(';'), '-map', '[out]', '-t', String(c.dur), '-r', '30', '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', out);
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
  const empty = cells.filter(x => !x.filmed).map(x => x.clip);
  console.log(id + ': ' + filmed.length + ' cells, ' + (empty.length ? 'empty: ' + empty.join(' ') : 'all filmed') + ' -> ' + out);
}

const ids = process.argv.slice(2);
if (ids.length === 0) {
  for (const id of Object.keys(COMPOSITES)) {
    const cells = cellsOf(id);
    console.log(id + ' (' + COMPOSITES[id].dur + ' s): ' + cells.filter(x => x.filmed).length + '/' + cells.length + ' cells filmed' + (cells.some(x => !x.filmed) ? '; missing ' + cells.filter(x => !x.filmed).map(x => x.clip).join(' ') : ''));
  }
} else {
  for (const id of ids) {
    if (!COMPOSITES[id]) throw new Error('unknown composite ' + id);
    await compose(id);
  }
}
process.exit(0);
