import { H } from '../../engine/actions.ts'
import type { Shot } from '../../engine/film.ts'

export const grids: [string,number,string][][] = [[["rl-faisca",2.267,"Faísca P9"],["rl-skuld",2.267,"Skuld G18"],["rl-sindri",2.483,"Sindri P2"],["rl-gungnir",2.4,"Gungnir .50"],["rl-huginn",2.467,"Huginn 5-7"],["rl-corvos",4.467,"Corvos"],["rl-draupnir",2.2,"Draupnir .44"],["rl-brokkr",2.183,"Brokkr SMG"],["rl-loki",2.2,"Loki M10"],["rl-hel",2.317,"Hel TMP"],["rl-valq",3.6,"Valquíria U45"],["rl-skadi",3.467,"Skadi P90"],["rl-trovao",3.1,"Trovão 12"],["rl-tempest",2.733,"Tempestade X14"]],[["rl-r7",2.6,"Forja R7"],["rl-berserk",2.567,"Berserker AK"],["rl-heimdall",3.233,"Heimdall M4"],["rl-tyr",2.833,"Tyr Galil"],["rl-freyr",3.4,"Freyr F2"],["rl-vidar",3.4,"Vidar AUG"],["rl-odin",3.1,"Odin SG"],["rl-ullr",2.233,"Ullr Scout"],["rl-awp",2.6,"Mjölnir"],["rl-fenrir",4.767,"Fenrir G3"],["rl-surtr",5.117,"Surtr 550"],["rl-ragnarok",4.767,"Ragnarök"],["rl-azt",2.683,"Azeitadora"]],[["rl-awp",2.6,"Mjölnir"],["rl-ullr",2.233,"Ullr Scout"]],[["rl-fenrir",4.767,"Fenrir G3"],["rl-surtr",5.117,"Surtr 550"]]]
export const lens = "<svg width=1920 height=1080 style=\"position:absolute\"><path d=\"M1262 765l170 110\" stroke=\"#a5fa00\" stroke-width=\"46\" stroke-linecap=\"round\" fill=\"none\" opacity=\".001\"/><rect x=\"1232\" y=\"734\" width=\"216\" height=\"135\" rx=\"16\" fill=\"none\" stroke=\"#a5fa00\" stroke-width=\"6\"/><path d=\"M1232 785L904 660\" stroke=\"#a5fa00\" stroke-width=\"5\"/><rect x=\"93\" y=\"397\" width=\"811\" height=\"509\" rx=\"14\" fill=\"none\" stroke=\"#a5fa00\" stroke-width=\"8\"/></svg><div style=\"position:absolute;left:93px;top:322px;background:#a5fa00;color:#131313;font-weight:850;font-size:38px;padding:10px 24px;border-radius:12px\">Indicador de munição</div>"
export const screens = "(async () => { const D = await import('./src/game/laptop/draw.ts'), { SCENARIOS } = await import('./src/game/laptop/scenarios.ts');\n  const st = document.createElement('div'); st.style.cssText = 'position:fixed;inset:0;z-index:99;background:#131313;color:#fff;font-family:' + getComputedStyle(document.body).fontFamily.replaceAll('\"', '') + ''; document.body.append(st);\n  st.innerHTML = '<div style=\"position:absolute;left:64px;top:44px;font-size:50px;font-weight:850;letter-spacing:-1.5px\">As telas do laptop <span style=\"color:#a5fa00\">8 histórias</span></div><div id=\"ph\" style=\"position:absolute;right:64px;top:54px;display:flex;gap:10px\"></div>' + SCENARIOS.map((s, i) => '<div style=\"position:absolute;left:' + (64 + (i % 4) * 454) + 'px;top:' + (136 + (i >> 2) * 398) + 'px;width:430px\"><canvas width=\"860\" height=\"550\" style=\"position:static;width:430px;height:275px;display:block\"></canvas><div style=\"font-size:25px;font-weight:700;margin-top:10px;white-space:nowrap\">' + s.title + '</div></div>').join('');\n  const cs = [...st.querySelectorAll('canvas')].map(c => c.getContext('2d')); const P = [['no colo', 0], ['plantando', 1.6], ['prod caiu', 4.8], ['Black Friday', 6], ['corrigindo', 7.3], ['corrigido', 14.4]];\n  window.__tel = t => { const k = P.findLastIndex(p => t >= p[1]), u = t - P[k][1], L = ((P[k + 1]?.[1] ?? 20) - P[k][1]); document.querySelector('#ph').innerHTML = P.map((p, i) => '<div style=\"font-size:23px;font-weight:700;padding:9px 16px;border-radius:9px;background:' + (i === k ? '#a5fa00;color:#131313' : '#2a2a28;color:#9a9a9a') + '\">' + p[0] + '</div>').join('');\n    cs.forEach((c, i) => { const w = 860, h = 550, ms = t * 1000 + i * 130; c.clearRect(0, 0, w, h); c.save(); if (k === 0) D.drawCalmScreen(c, w, h, i, ms); else if (k === 1) D.drawPlantScreen(c, w, h, i, Math.min(1, u / (L - .3)), ms); else if (k === 2) D.drawIdleScreen(c, w, h, i, 30 - u * 2, ms); else if (k === 3) { D.drawIdleScreen(c, w, h, i, 15 - u, ms); D.drawBlackFridayRibbon(c, w, h, ms); } else D.drawLaptop(c, w, h, i, k === 4 ? .02 + .93 * u / L : 1, ms); c.restore(); }); };\n  __tel(0); })()"

// the lobby closes in on "só assistir" while a drawn cursor points at it and clicks at 3.6 s
export const watchButton = `(() => {
  const button = [...document.querySelectorAll('button')].find(b => b.textContent === 'só assistir')
  button.scrollIntoView({ block: 'center' })
  const { x, y, width: w, height: h } = button.getBoundingClientRect()
  const ring = document.createElement('div'), cursor = document.createElement('div')
  ring.style.cssText = 'position:fixed;z-index:99999;border:5px solid #a5fa00;border-radius:16px;box-shadow:0 0 40px #a5fa00aa;pointer-events:none'
  cursor.style.cssText = 'position:fixed;z-index:100000;pointer-events:none'
  cursor.innerHTML = '<svg width="54" height="54" viewBox="0 0 24 24"><path d="M4 2l16 11-7 1 4 7-3 1.6-4-7-6 5z" fill="#fff" stroke="#131313" stroke-width="1.4"/></svg>'
  document.body.append(ring, cursor)
  document.body.style.transformOrigin = '0 0'
  const ease = v => 1 - (1 - Math.min(1, Math.max(0, v))) ** 3
  const pan = (size, focus, zoom) => -Math.min(size * (zoom - 1), Math.max(0, size * (focus * zoom - 0.5)))
  window.__watchButton = t => {
    const pad = 8 + 3 * Math.sin(t * 6), near = ease((t - 1.2) / 1.4), zoom = 1 + 0.75 * ease((t - 0.8) / 1.4), clicked = t > 3.6
    Object.assign(ring.style, { left: x - pad + 'px', top: y - pad + 'px', width: w + 2 * pad - 10 + 'px', height: h + 2 * pad - 10 + 'px', opacity: ease((t - 0.9) / 0.4), background: clicked ? '#a5fa0055' : 'none' })
    Object.assign(cursor.style, { left: 1500 + (x + w * 0.86 - 1500) * near + 'px', top: 980 + (y + h * 0.74 - 980) * near + 'px', transform: clicked && t < 3.85 ? 'scale(.82)' : 'none' })
    document.body.style.transform = 'translate(' + pan(innerWidth, 0.72, zoom) + 'px,' + pan(innerHeight, 0.6, zoom) + 'px) scale(' + zoom + ')'
  }
})()`

export const panel = '.dbg-panel{zoom:1.3}.dbg-perf{display:none!important}'
// rings the control in use, so a viewer can follow the panel
export const ring = (find: string) => "{const e=" + find + ";if(!e)throw new Error('no control');e.scrollIntoView({block:'center'});Object.assign(e.style,{outline:'4px solid #a5fa00',outlineOffset:'3px',borderRadius:'8px'});window.__ringed?.style.removeProperty('outline');window.__ringed=e;}"
export const tap = (label: string) => ring("[...document.querySelectorAll('.dbg-panel button')].filter(b=>b.offsetParent&&b.textContent.trim()===" + JSON.stringify(label) + ").at(-1)") + H.btn(label)
export const tick = (label: string) => ring("[...document.querySelectorAll('.dbg-panel label')].find(l=>l.offsetParent&&l.textContent.includes(" + JSON.stringify(label) + "))") + H.chk(label, true)

/**
 * Variants side by side at the same time. Each tile is cut to fill its cell and appears just after the one before,
 * with its source running from the start of the page. `pop` 0 shows them all at once.
 */
export function grid(shots: string[], columns: number, rows: number, pop = 0.18): Shot {
  const width = 1920 / columns, height = 1080 / rows, margin = 3
  const [w, h] = [width - 2 * margin, height - 2 * margin]
  const crop: [number, number, number, number] = w / h < 16 / 9
    ? [(1920 - 1080 * w / h) / 2, 0, 1080 * w / h, 1080] : [0, (1080 - 1920 * h / w) / 2, 1920, 1920 * h / w]
  const step = pop && Math.min(0.22, 1.1 / shots.length)
  return { compose: { layers: shots.map((shot, i) => ({
    shot, crop, at: i * step, from: i * step, fade: pop,
    box: [i % columns * width + margin, Math.floor(i / columns) * height + margin, w, h],
  })) } }
}

export const SHEET = '#131313'
/** The board colour of the gun comparison, which also fills what its halves leave empty. */
export const BOARD = '#2b2e34'

// a page that draws game models with the client's own Three.js, for boards no viewer screen has
const studio = (width: number, height: number, background: string, body: string) => `(async () => {
  const names = performance.getEntriesByType('resource').map(r => r.name)
  const T = await import(names.find(n => n.includes('deps/three.js')))
  const W = await import('/src/game/render/weapons3d.ts')
  const S = await import(names.find(n => n.includes('shared/src/index.ts')))
  document.body.innerHTML = '<canvas style="position:fixed;left:0;top:0;width:${width}px;height:${height}px"></canvas>'
  const renderer = new T.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(${width}, ${height}, false)
  renderer.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene()
  scene.background = new T.Color('${background}')
  const light = (color, strength, x, y, z) => {
    const l = new T.DirectionalLight(color, strength)
    l.position.set(x, y, z)
    scene.add(l)
  }
  const camera = new T.PerspectiveCamera(28, ${width} / ${height}, 0.5, 2000)
  const centre = object => {
    object.updateMatrixWorld(true)
    return new T.Box3().setFromObject(object)
  }
  ${body}
})()`

// One gun model on a plain stage, drawn by the client of the tree being filmed, so two trees compare at one scale.
export const gunBoard = (gun: string) => studio(960, 836, BOARD, `
  scene.add(new T.HemisphereLight('#ffffff', '#8a919c', 5))
  light('#ffffff', 6, -60, 40, 10)
  light('#cfe0ff', 4, -30, 10, 50)
  const model = W.buildWeapon(S.WEAPON[${JSON.stringify(gun)}]).group
  model.position.sub(centre(model).getCenter(new T.Vector3()))
  const pivot = new T.Group()
  pivot.add(model)
  scene.add(pivot)
  window.__draw = (angle, length) => {
    pivot.rotation.y = angle
    const d = length * 2.35
    camera.position.set(-d, d * 0.2, 0)
    camera.lookAt(0, 0, 0)
    renderer.render(scene, camera)
  }`)

// The dropped Carrapeta or the golden Azeitadora turning, on the colour of the card sheet over it.
export const turntable = (item: 'top' | 'mgl') => studio(880, 880, SHEET, `
  scene.add(new T.HemisphereLight('#fff6dc', '#a08a50', 5))
  light('#ffffff', 6, -60, 60, 40)
  light('#ffe9b0', 4, 50, 20, 40)
  const top = ${item === 'top'}
  let turn
  if (top) {
    const C = await import('/src/game/render/carrapeta.ts')
    const view = new C.CarrapetaView(scene)
    turn = time => view.update({ kind: 'dropped', x: 0, y: 0, z: 0 }, undefined, time,
      { carrapetaAura: false, carrapetaGlowPulse: false }, false)
    turn(0)
  } else {
    const model = W.buildSingleWeapon(S.WEAPON.MGL, 0, 'carrapeta').group
    model.position.sub(centre(model).getCenter(new T.Vector3()))
    const pivot = new T.Group()
    pivot.add(model)
    scene.add(pivot)
    turn = time => { pivot.rotation.y = time / 3 * Math.PI * 2 }
    turn(0)
  }
  const box = centre(scene), middle = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3())
  const d = Math.max(size.x, size.y, size.z) * (top ? 3.1 : 2.45)
  camera.fov = 26
  camera.updateProjectionMatrix()
  camera.position.set(middle.x, middle.y + d * 0.22, middle.z + d)
  camera.lookAt(middle)
  window.__draw = time => {
    turn(time)
    renderer.render(scene, camera)
  }`)
