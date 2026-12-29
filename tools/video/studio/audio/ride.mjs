import { work } from '../work.mjs'
work()
// Limit the score against the narration and write stems/mix.wav.
import { execFileSync } from 'node:child_process'; import { readFileSync, writeFileSync } from 'node:fs';
const T = JSON.parse(readFileSync('timeline.json', 'utf8')), COVER = 8, RATE = 48000, STEP = 4800;
// tuning values, momentary LUFS; the narration sits near -16
const CEIL = { voice: -26.5, gap: -23, breath: -19.5 }, SCENE = { cover: { voice: -17, gap: -17, breath: -15.5 }, open: { voice: -25.5, gap: -20.5, breath: -18 }, estacao: { voice: -25.5, gap: -19.5, breath: -17.5 }, life: { voice: -25.5, gap: -21, breath: -19.5 }, end: { voice: -26.5, gap: -23, breath: -17.5 } }, BREATH_S = 1.6, SPEECH = -35, FX_VOICE = -24;
const M = f => execFileSync('sh', ['-c', 'ffmpeg -hide_banner -nostats -i ' + f + ' -af ebur128=metadata=1,ametadata=print:key=lavfi.r128.M:file=- -f null - 2>/dev/null'], { encoding: 'utf8', maxBuffer: 1e9 }).split('\n').filter(l => l.startsWith('lavfi')).map(l => Math.max(-70, +l.split('=')[1] || -70));
const vo = M('stems/vo.wav'), n = vo.length;

const kind = Array(n).fill('voice'); for (let i = 0; i < n;) { if (vo[i] > SPEECH) { i++; continue; } let j = i; while (j < n && vo[j] <= SPEECH) j++; const s = (j - i) / 10; if (s >= .3) kind.fill(s >= BREATH_S ? 'breath' : 'gap', i, j); i = j; }
const block = i => i / 10 < COVER - .3 ? { id: 'cover' } : T.blocks.find(b => i / 10 - COVER < b.end), W = [1, 2, 3, 4, 3, 2, 1];
function ride(name, ceil) {
  const wav = readFileSync('stems/' + name + '.wav'), data = wav.indexOf('data') + 8, src = new Int16Array(wav.buffer.slice(wav.byteOffset + data, wav.byteOffset + data + ((wav.length - data) >> 2) * 4)), total = new Float64Array(n); let file = 'stems/' + name + '.wav', worst;
  for (let pass = 0; pass < 9; pass++) {
    const mu = M(file), need = Array.from({ length: n }, (_, i) => Math.min(0, ceil[i] - (mu[i] ?? -70))); worst = Math.min(...need); if (worst > -.1) break;
    // M covers the 400 ms before its stamp, so a gain at i answers for stamps i..i+3; then a smooth ramp
    const low = need.map((_, i) => Math.min(...need.slice(i, i + 4)));
    for (let i = 0; i < n; i++) { let s = 0, w = 0; W.forEach((x, k) => { const j = i + k - 3; if (j >= 0 && j < n) { s += x * low[j]; w += x; } }); total[i] += s / w; }
    const out = Int16Array.from(src, (x, s) => { const p = (s >> 1) / STEP, i = Math.min(n - 1, Math.floor(p)), a = total[i], b = total[Math.min(n - 1, i + 1)]; return Math.round(x * 10 ** ((a + (b - a) * (p - i)) / 20)); });
    file = 'stems/' + name + '6.wav'; writeFileSync(file, Buffer.concat([wav.subarray(0, data), Buffer.from(out.buffer)]));
  }
  let jump = 0; for (let i = 1; i < n; i++) jump = Math.max(jump, Math.abs(total[i] - total[i - 1])); console.log(name, 'overshoot', worst.toFixed(2), 'dB, steepest', jump.toFixed(1), 'dB/100ms');
}
ride('mu', kind.map((k, i) => (SCENE[block(i)?.id] ?? CEIL)[k]));
ride('fx', kind.map(k => k === 'voice' ? FX_VOICE : 0));
const run = a => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' });
run(['-i', 'stems/vo.wav', '-i', 'stems/mu6.wav', '-i', 'stems/fx6.wav', '-filter_complex', '[0:a][1:a][2:a]amix=inputs=3:normalize=0,volume=0.8dB,alimiter=limit=0.81:level=0[aud]', '-map', '[aud]', 'stems/mix.wav']);
