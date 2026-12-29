import { copyFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { work } from '../work.mjs'
work()

// node overlay.mjs still t1 t2 ... | film from to out ; captions come from narration.json and the wav lengths
import { launch } from '../film/cdp.mjs'; import { WEAPONS } from '../../game/studio/index.mjs'; import { REALMS } from '../../../../shared/src/realms.ts'; import { spawn, execFileSync } from 'node:child_process'; import { readFileSync, writeFileSync } from 'node:fs';
const CAT = { melee: 'Corpo a corpo', pistol: 'Pistola', rifle: 'Fuzil', smg: 'Submetralhadora', shotgun: 'Escopeta', sniper: 'Precisão', lmg: 'Metralhadora', special: 'Especial' };
const OLD = new Set(['MARTELO', 'FAÍSCA', 'R7', 'BROKKR', 'TROVÃO', 'AWP', 'RAGNARÖK']); const roll = JSON.parse(readFileSync(new URL('../overlay/order.json', import.meta.url), 'utf8')).map(i => WEAPONS[i]).map(w => ({ name: w.name, cat: CAT[w.category], isNew: !OLD.has(w.tag), alt: w.tag === 'MARTELO' ? 'martelinho de brinquedo' : 'dourada' }));
const NUM = [['quarenta e cinco segundos', '45 s'], ['noventa segundos', '90 s'], ['quarenta segundos', '40 s'], ['trinta segundos', '30 s'], ['cinco segundos', '5 s'], ['vinte e quatro climas', '24 climas'], ['vinte e uma armas', '21 armas'], ['quinze minutos', '15 minutos'], ['vira quinze', 'vira 15'], ['P O', 'PO']];
const caps = [];
for (const [id, at, text] of JSON.parse(readFileSync('narration.json', 'utf8'))) {
  const len = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', 'voice3/' + id + '.wav']) - 0.5;
  const parts = []; for (const s of NUM.reduce((x, [a, b]) => x.replaceAll(a, b), text).match(/[^.!?]+[.!?]+/g)) { const x = s.trim(), mid = x.length / 2, commas = [...x.matchAll(/[,:] /g)].map(m => m.index + 1).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)); if (x.length > 66 && commas.length) parts.push(x.slice(0, commas[0]), x.slice(commas[0] + 1)); else parts.push(x); }
  const total = parts.reduce((a, p) => a + p.length + 6, 0); let t = at; for (const p of parts) { const d = len * (p.length + 6) / total; caps.push([t, t + d, p]); t += d; }
}
for (const g of JSON.parse(readFileSync('timeline.json', 'utf8')).game) caps.push([g.time, Math.max(g.end, g.time + 1.6), g.who === 'radio' ? '(RÁDIO) ' + g.text : '“' + g.text + '”']);
caps.sort((p, q) => p[0] - q[0]); caps.forEach((c, i) => { const n = caps[i + 1]; if (n && c[1] > n[0]) c[1] = n[0]; }); // a caption ends when the next line starts
const page = 'overlay-' + process.pid + '.html'
copyFileSync(new URL('./overlay.html', import.meta.url), page)
const b = await launch(); await b.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
await b.send('Page.navigate', { url: pathToFileURL(page).href }); await new Promise(r => setTimeout(r, 800));
await b.ev('document.fonts.load("700 20px Inter").then(()=>document.fonts.ready).then(()=>Promise.all(["top","mgl","bag","col","lap","man","trio","gold"].map(k=>{const i=new Image();i.src="ba/"+k+".webp";return i.decode()}))).then(()=>{setCaps(' + JSON.stringify(caps) + ');setup(' + readFileSync('timeline.json', 'utf8') + ',' + JSON.stringify(roll) + ',' + JSON.stringify(REALMS) + ')})');
if (process.env.AURA) await b.ev("AURA='" + process.env.AURA + "'");
const png = async t => { await b.ev('render(' + t + ')'); return Buffer.from((await b.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data, 'base64'); };
const [mode, ...a] = process.argv.slice(2);
if (mode === 'still') for (const t of a) writeFileSync('../probe/xov-' + t + '.png', await png(+t));
else { const [from, to, out] = [+a[0], +a[1], a[2]]; const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'png', '-i', '-', '-c:v', 'png', '-pix_fmt', 'rgba', out], { stdio: ['pipe', 'inherit', 'inherit'] }); let last, key;
  for (let f = Math.round(from * 30); f < Math.round(to * 30); f++) { await b.ev('render(' + f / 30 + ')'); const h = await b.ev("document.body.innerHTML.replace(/<script[\\s\\S]*/,'')"); if (h !== key) { key = h; last = Buffer.from((await b.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data, 'base64'); } if (!ff.stdin.write(last)) await new Promise(r => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise((resolve, reject) => ff.on('exit', code => code === 0 ? resolve() : reject(new Error('Overlay FFmpeg failed ' + code)))); }
console.log('done', caps.length, b.errors); await b.close(); process.exit(0);
