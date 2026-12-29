import { work } from '../../studio/work.mjs'
work()
// the Carrapeta and the golden Azeitadora turning, as 10x9 sprite sheets of 440 px with alpha (30 fps, 3 s loop). node sprites.mjs
import { launch } from '../../studio/film/cdp.mjs'; import { writeFileSync } from 'node:fs';
const b = await launch({ width: 440, height: 440 }); await b.send('Page.navigate', { url: 'http://127.0.0.1:5273/' }); await new Promise(r => setTimeout(r, 5000));
await b.ev(`(async () => { const names = performance.getEntriesByType('resource').map(r => r.name); const T = await import(names.find(n => n.includes('deps/three.js'))), W = await import('/src/game/render/weapons3d.ts'), C = await import('/src/game/render/carrapeta.ts'), S = await import(names.find(n => n.includes('shared/src/index.ts')));
 const cv = document.createElement('canvas'), r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(440, 440, false); r.setClearColor(0, 0); r.toneMapping = T.ACESFilmicToneMapping;
 window.__sheet = (kind) => { const s = new T.Scene(); s.add(new T.HemisphereLight('#fff6dc', '#a08a50', 5)); const k = new T.DirectionalLight('#ffffff', 6); k.position.set(-60, 60, 40); s.add(k); const f = new T.DirectionalLight('#ffe9b0', 4); f.position.set(50, 20, 40); s.add(f);
  const cam = new T.PerspectiveCamera(26, 1, .5, 2000); let step, size, mid = new T.Vector3();
  if (kind === 'top') { const v = new C.CarrapetaView(s); step = e => v.update({ kind: 'dropped', x: 0, y: 0, z: 0 }, undefined, e, { carrapetaAura: false, carrapetaGlowPulse: false }, false); step(0); s.updateMatrixWorld(true); }
  else { const m = W.buildSingleWeapon(S.WEAPON.MGL, 0, 'carrapeta'); const g = new T.Group(); m.group.updateMatrixWorld(true); const c = new T.Box3().setFromObject(m.group).getCenter(new T.Vector3()); m.group.position.sub(c); g.add(m.group); s.add(g); step = e => { g.rotation.y = e / 3 * Math.PI * 2; }; step(0); s.updateMatrixWorld(true); }
  const box = new T.Box3().setFromObject(s); box.getCenter(mid); const z = box.getSize(new T.Vector3()); size = Math.max(z.x, z.y, z.z); const d = size * (kind === 'top' ? 3.1 : 2.45); cam.position.set(mid.x, mid.y + d * .22, mid.z + d); cam.lookAt(mid);
  const out = document.createElement('canvas'); out.width = 4400; out.height = 3960; const x = out.getContext('2d'); for (let i = 0; i < 90; i++) { step(i / 30); r.render(s, cam); x.drawImage(cv, i % 10 * 440, Math.floor(i / 10) * 440); } return out.toDataURL('image/webp', .92); }; return 1; })()`);
for (const k of ['top', 'mgl']) { const u = await b.ev('__sheet("' + k + '")'); writeFileSync('ba/' + k + '.webp', Buffer.from(u.split(',')[1], 'base64')); console.log(k, u.length); } await b.close(); process.exit(0);
