import { work } from '../../studio/work.mjs'
work()
// Batata Quente: the golden Azeitadora turning inside the game's own red aura, on the card's flat black. node hot.mjs [still] -> ../clips/v10hot.mp4
import { launch } from '../../studio/film/cdp.mjs'; import { spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const b = await launch(); await b.send('Page.navigate', { url: 'http://127.0.0.1:' + (process.env.PORT ?? 5273) + '/' }); await new Promise(r => setTimeout(r, 5000));
await b.ev(`(async () => { const names = performance.getEntriesByType('resource').map(r => r.name); const T = await import(names.find(n => n.includes('deps/three.js'))), W = await import('/src/game/render/weapons3d.ts'), C = await import('/src/game/render/carrapeta.ts'), S = await import(names.find(n => n.includes('shared/src/index.ts')));
 const cv = document.createElement('canvas'), r = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); r.setSize(1920, 1080, false); r.toneMapping = T.ACESFilmicToneMapping;
 const s = new T.Scene(), aura = new T.Scene(); r.autoClear = false;
 s.add(new T.HemisphereLight('#fff6dc', '#a08a50', 5)); const k = new T.DirectionalLight('#ffffff', 6); k.position.set(-60, 60, 40); s.add(k); const f = new T.DirectionalLight('#ff8a60', 5); f.position.set(40, -20, 40); s.add(f);
 const m = W.buildSingleWeapon(S.WEAPON.MGL, 0, 'carrapeta'), gun = new T.Group(); m.group.updateMatrixWorld(true); const box = new T.Box3().setFromObject(m.group), size = box.getSize(new T.Vector3()); m.group.position.sub(box.getCenter(new T.Vector3())); gun.add(m.group); gun.scale.setScalar(44 / Math.max(size.x, size.y, size.z)); gun.position.y = 24; s.add(gun); const topAt = new T.Group(); topAt.position.y = 47; topAt.scale.setScalar(.85); s.add(topAt); const tv = new C.CarrapetaView(topAt);
 const holder = new T.Group(); s.add(holder); const v = new C.CarrapetaView(s);
 const cam = new T.PerspectiveCamera(30, 1920 / 1080, .5, 4000); cam.position.set(0, 66, 285); cam.lookAt(0, 38, 0); cam.setViewOffset(1920, 1080, -520, -120, 1920, 1080);
 window.__hot = t => { tv.update({ kind: 'dropped', x: 0, y: 0, z: 0 }, undefined, t, { carrapetaAura: false, carrapetaGlowPulse: false }, false); gun.rotation.y = -.5 + t * 1.1; v.update({ kind: 'held', id: 1, by: 1 }, holder, t, { carrapetaAura: true, carrapetaGlowPulse: true }, true); r.setClearColor(0x131313, 1); r.clear(); r.render(s, cam); return cv.toDataURL('image/jpeg', .95).split(',')[1]; }; return 1; })()`);
const shot = async t => Buffer.from(await b.ev('__hot(' + t + ')'), 'base64');
if (process.argv[2] === 'still') { writeFileSync('../probe/hot0.jpg', await shot(.5)); writeFileSync('../probe/hot1.jpg', await shot(2.2)); }
else { const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', '30', '../clips/v10hot.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < 450; i++) if (!ff.stdin.write(await shot(i / 30))) await new Promise(r => ff.stdin.once('drain', r)); ff.stdin.end(); await new Promise(r => ff.on('exit', r)); }
console.log('done', b.errors); await b.close(); process.exit(0);
