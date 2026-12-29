import { work } from '../../studio/work.mjs'
work()
// original and current model of each of the seven first guns, same light, scale and turn. node ba.mjs still|film
import { launch } from '../../studio/film/cdp.mjs'; import { spawn } from 'node:child_process'; import { writeFileSync, mkdirSync } from 'node:fs';
const GUNS = ['RIFLE', 'SMG', 'SHOTGUN', 'PISTOL', 'SNIPER', 'LMG'], FR = { RIFLE: 60 }, mode = process.argv[2]; mkdirSync('ba', { recursive: true });
const PAGE = `(async () => { const names = performance.getEntriesByType('resource').map(r => r.name); const T = await import(names.find(n => n.includes('deps/three.js'))), W = await import('/src/game/render/weapons3d.ts'), S = await import(names.find(n => n.includes('shared/src/index.ts')));
 document.body.innerHTML = '<canvas id=c width=960 height=836 style="position:fixed;left:0;top:0;width:960px;height:836px"></canvas>'; const r = new T.WebGLRenderer({ canvas: document.querySelector('#c'), antialias: true, preserveDrawingBuffer: true }); r.setSize(960, 836, false); r.toneMapping = T.ACESFilmicToneMapping;
 const s = new T.Scene(); s.background = new T.Color('#2b2e34'); s.add(new T.HemisphereLight('#ffffff', '#8a919c', 5)); const k = new T.DirectionalLight('#ffffff', 6); k.position.set(-60, 40, 10); s.add(k); const f = new T.DirectionalLight('#cfe0ff', 4); f.position.set(-30, 10, 50); s.add(f);
 const cam = new T.PerspectiveCamera(28, 960 / 836, 1, 1000); let pivot;
 window.__load = (name) => { if (pivot) s.remove(pivot); const m = W.buildWeapon(S.WEAPON[name]); m.group.updateMatrixWorld(true); const b = new T.Box3().setFromObject(m.group), c = b.getCenter(new T.Vector3()); m.group.position.sub(c); pivot = new T.Group(); pivot.add(m.group); s.add(pivot); const z = b.getSize(new T.Vector3()); return [z.x, z.y, z.z]; };
 window.__draw = (a, len) => { pivot.rotation.y = a; const d = len * 2.35; cam.position.set(-d, d * .2, 0); cam.lookAt(0, 0, 0); r.render(s, cam); return 1; }; return true; })()`;
const open = async port => { const b = await launch({ width: 960, height: 836 }); await b.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/' }); await new Promise(r => setTimeout(r, 5000)); await b.ev(PAGE); return b; };
const [o, n] = [await open(5291), await open(5273)]; const shot = async b => Buffer.from((await b.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 960, height: 836, scale: 1 } })).data, 'base64');
for (const g of GUNS) { const so = await o.ev('__load("' + g + '")'), sn = await n.ev('__load("' + g + '")'), len = Math.max(so[2], sn[2]); console.log(g, so.map(x => +x.toFixed(1)).join('x'), '->', sn.map(x => +x.toFixed(1)).join('x'));
  for (const [b, tag] of [[o, 'o'], [n, 'n']]) { if (mode === 'still') { await b.ev('__draw(-.35,' + len + ')'); writeFileSync('ba/' + g + tag + '.png', await shot(b)); continue; }
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'png', '-i', '-', '-c:v', 'libx264', '-crf', '10', '-pix_fmt', 'yuv420p', 'ba/' + g + tag + '.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
    const N = FR[g] ?? 33; for (let i = 0; i < N; i++) { await b.ev('__draw(' + (g === 'RIFLE' ? .1 + .75 * i / N : .15 + .5 * i / N) + ',' + len + ')'); ff.stdin.write(await shot(b)); } ff.stdin.end(); await new Promise(r => ff.on('exit', r)); } }
await o.close(); await n.close(); process.exit(0);
