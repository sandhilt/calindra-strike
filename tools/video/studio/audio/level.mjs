import { work } from '../work.mjs'
work('daniel/music')
// evens the score: every theme sits at the same level under the voice, and swells in the breaths. node level.mjs after music.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const BED_DB = -23.5, BREATH_DB = -19, MAX_GAIN_DB = 14, RAMP_S = 0.35, RATE = 48000; // tuning values, mean level before the mix gain
const T = JSON.parse(readFileSync('../timeline.json')), url = 'music.wav', wav = readFileSync(url);
if (wav.readUInt32LE(24) !== RATE || wav.readUInt16LE(22) !== 2) throw Error('expected 48 kHz stereo');
const pcm = new Int16Array(wav.buffer, wav.byteOffset + 44, (wav.length - 44) >> 1), out = new Float32Array(pcm.length), frames = pcm.length >> 1;
const gains = T.blocks.map(b => { let sum = 0, n = 0; for (let i = Math.round(b.start * RATE); i < Math.min(frames, Math.round(b.end * RATE)); i++) { const l = pcm[2 * i], r = pcm[2 * i + 1]; if (l || r) { sum += (l * l + r * r) / 2; n++; } }
  if (n < RATE / 4) return 1; const db = 10 * Math.log10(sum / n) - 90.31, want = b.id.startsWith('b_') ? BREATH_DB : BED_DB, g = Math.min(MAX_GAIN_DB, want - db); console.log(b.id.padEnd(12), db.toFixed(1), (g >= 0 ? '+' : '') + g.toFixed(1)); return 10 ** (g / 20); });
let k = 0, g = gains[0]; const slew = 1 - Math.exp(-1 / (RAMP_S / 3 * RATE));
for (let i = 0; i < frames; i++) { while (k < T.blocks.length - 1 && i >= T.blocks[k].end * RATE) k++; g += (gains[k] - g) * slew; for (const c of [0, 1]) { const x = pcm[2 * i + c] / 32768 * g, a = Math.abs(x); out[2 * i + c] = a < 0.6 ? x : Math.sign(x) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)); } }
for (let i = 0; i < pcm.length; i++) pcm[i] = Math.round(out[i] * 32767); writeFileSync('music.v12a.wav', wav);
