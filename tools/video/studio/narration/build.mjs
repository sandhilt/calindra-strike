import { work } from '../work.mjs'
work()
// script.mjs -> voices, narration.json, game.json, timeline.json. node build.mjs (voices must exist in voice3/, see speak.mjs)
import { BLOCKS, LINES, GAME, MUSIC, SOUNDS } from './script.mjs'; import { CUES } from './cues.mjs'; import { execFileSync } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const r = x => Math.round(x * 1000) / 1000, len = id => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', 'voice3/' + id + '.wav']) - .5;
let t = 0; const blocks = BLOCKS.map(([id, d]) => { const b = { id, start: r(t), end: r(t + d) }; t += d; return b; }), B = Object.fromEntries(blocks.map(b => [b.id, b])), out = [], bad = [], late = []; const ids = [...LINES, ...GAME].map(l => l[0]); for (const id of ids) if (ids.indexOf(id) !== ids.lastIndexOf(id)) bad.push('id twice: ' + id);
const game = GAME.map(([id, b, at, text, who]) => ({ id, time: r(B[b].start + at), end: r(B[b].start + at + len(id)), text, who }));
let last = 0; for (const [id, b, at, text] of LINES) { const want = B[b].start + at, time = r(Math.max(want, last + .22)), end = time + len(id); last = end; if (time - want > .02) (time - want > .7 ? bad : late).push(id + ' starts ' + (time - want).toFixed(2) + ' late'); out.push({ id, block: b, at, text, time, end: r(end) }); if (end > B[b].end - .05) bad.push(id + ' ends ' + (end - B[b].end).toFixed(2) + ' past ' + b); }
const all = [...out, ...game].sort((a, b) => a.time - b.time); all.forEach((x, i) => { const n = all[i + 1]; if (n && n.time - x.end < .08) bad.push(x.id + ' runs into ' + n.id + ' by ' + (x.end - n.time + .08).toFixed(2)); });
const music = MUSIC.map(([file, b, from, to, station, style, skip]) => ({ file, from: r(B[b].start + from), to: r(B[b].start + to), station, style, skip }));
{ const spoken = [...all]; let e = 0; for (const x of spoken) { const hush = x.time - e; if (hush > 3.2 && ![...music, ...blocks.filter(b => b.id.startsWith('b_')).map(b => ({ from: b.start, to: b.end }))].some(m => m.from < x.time && m.to > e)) bad.push('silence of ' + hush.toFixed(1) + ' s before ' + x.id + ' at ' + (e + 4).toFixed(1) + ' in the video'); e = x.end; } }
const sounds = SOUNDS.map(([kind, b, from, to, label]) => ({ kind, from: r(B[b].start + from), to: r(B[b].start + to), label }));
for (const x of all) console.log(x.id.padEnd(5), x.time.toFixed(2), '->', x.end.toFixed(2));
const cues = CUES.map(([block, kind, at, seconds]) => ({ block, kind, at, ...(seconds == null ? {} : { seconds }), time: r(B[block].start + at) }));
const loud = sounds.filter(s => s.label), silence = [music, loud].filter(l => l.length).map(l => ({ from: l[0].from, to: l.at(-1).to }));
console.log('pushed', late.join(', ')); if (bad.length) { console.log('BAD', bad.join('\n    ')); process.exit(1); }
writeFileSync('timeline.json', JSON.stringify({ total: r(t), blocks, cues, silence: [...silence, ...(globalThis.EXTRA_SILENCE ?? [])], lines: out, game, music, sounds }, null, 1)); writeFileSync('narration.json', JSON.stringify(out.map(x => [x.id, x.time, x.text]), null, 1)); console.log('total', r(t));
