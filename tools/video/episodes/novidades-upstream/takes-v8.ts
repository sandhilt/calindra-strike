// The shots the v8 cut added: split screens, before and after halves, staged scenes and new takes.
import type { Layer } from '../../engine/compose.ts'
import type { Shot } from '../../engine/film.ts'
import { CSS as clean, H } from '../../engine/actions.ts'
import { stagedShot } from '../../game/stage.ts'
import { grid, gunBoard, panel, ring, tap, tick } from './layouts.ts'
import { SCENES } from './stages-v8.ts'
import { takes } from './takes.ts'

type Eye = [ex: number, ey: number, ez: number, tx: number, ty: number, tz: number, fov: number]
type Tour = { seconds: number, columns: number, rows: number, stores: Record<string, [start: Eye, end: [number, number, number]]> }
// every store from its door, at day, each camera stepping a little closer
const TOUR: Record<string, Tour> = {
  v8l1: { seconds: 4.3, columns: 2, rows: 2, stores: {
    v8s_cac: [[1142, 92, 1069, 1152, 112, 1254, 62], [1162, 92, 1104]],
    v8s_ame: [[374, 92, 1069, 384, 112, 1254, 62], [394, 92, 1104]],
    v8s_ria: [[-394, 92, 1069, -384, 112, 1254, 62], [-374, 92, 1104]],
    v8s_dro: [[720, 470, 1075, 730, 520, 1253, 62], [740, 470, 1103]],
  } },
  v8l2: { seconds: 5.3, columns: 3, rows: 2, stores: {
    v8s_pan: [[-1173, 470, -1075, -1163, 520, -1253, 62], [-1153, 470, -1103]],
    v8s_luc: [[1153, 470, 1075, 1163, 520, 1253, 62], [1173, 470, 1103]],
    v8s_pel: [[-244, 470, -1075, -234, 520, -1253, 62], [-224, 470, -1103]],
    v8s_lin: [[-26, 474, -1103, 0, 522, -1253, 70], [-15.6, 474, -1125]],
    v8s_pap: [[26, 474, 1103, 0, 522, 1253, 70], [15.6, 474, 1125]],
    v8s_len: [[213, 474, -1141, 183, 520, -1253, 84], [201, 474, -1155]],
  } },
  v8l3: { seconds: 3, columns: 3, rows: 1, stores: {
    v8s_tiq: [[-213, 474, 1141, -183, 520, 1253, 84], [-201, 474, 1155]],
    v8s_tod: [[-742, 470, 991, -732, 500, 1253, 62], [-722, 470, 1028]],
    v8s_ipe: [[-1046, 470, 991, -1036, 500, 1253, 62], [-1026, 470, 1028]],
  } },
  v8l4: { seconds: 2.9, columns: 4, rows: 2, stores: {
    v8s_kfg: [[-1162, 262, -1259, -1152, 300, -1439, 62], [-1142, 262, -1289]],
    v8s_bur: [[-394, 262, -1259, -384, 300, -1439, 62], [-374, 262, -1289]],
    v8s_man: [[374, 262, -1259, 384, 300, -1439, 62], [394, 262, -1289]],
    v8s_ptu: [[1142, 262, -1259, 1152, 300, -1439, 62], [1162, 262, -1289]],
    v8s_meq: [[1142, 262, 1259, 1152, 300, 1439, 62], [1162, 262, 1289]],
    v8s_out: [[374, 262, 1259, 384, 300, 1439, 62], [394, 262, 1289]],
    v8s_mad: [[-394, 262, 1259, -384, 300, 1439, 62], [-374, 262, 1289]],
    v8s_bob: [[-1162, 262, 1259, -1152, 300, 1439, 62], [-1142, 262, 1289]],
  } },
}

// the two Mirante boxes side by side, from the same camera
const box: Pick<Shot, 'cam'> = { cam: [[0, 80, 433, 764, 0, 410, 880, 54], [7.8, 48, 430, 768, 0, 410, 880, 52]] }
const overview = (flat: string, from: number, css: string): Shot => ({
  replay: 'xctf', transform: 'flaglessTdm', from, warmup: 0.2, css: css + flat, setup: H.over, ...box,
})
const laptop = [[0, 1140, 84, -828], [2, 1128, 82, -806], [3.8, 1124, 80, -778], [5.4, 1138, 78, -738], [7.4, 1168, 72, -700]] as const
// three of the laptop's stories, each on its own machine
const story = (n: number): Shot => {
  const planted = takes.s06b
  if (!planted || !('viewer' in planted)) throw Error('s06b is a viewer shot')
  return { ...planted, viewer: planted.viewer.replace('story=0', 'story=' + n), actions: [], flow: true,
    cam: laptop.map(([at, x, y, z]) => [at, x, y, z, 1184, at < 7 ? 44 : 45, -784, at < 7 ? 50 : 47]) }
}
const noAura = '.carrapeta-aura{display:none!important}'
const studio = '.dbg-panel{opacity:1!important}' + panel
// Forja and Forja: Vulcão from one camera path, so one can burn into the other
const forge: Shot['cam'] = [[0, -40, 330, 760, 0, 90, 0, 62], [13, 150, 250, 560, 0, 125, 0, 62]]
// a turn around the dropped Carrapeta, for the cards that name it
const orbit: Shot = { viewer: 'map=forja&aura=gold', css: clean, warmup: 0.2, flow: true,
  cam: Array.from({ length: 19 }, (_, i) => {
    const a = i * Math.PI / 9
    return [i * 0.5, Math.round(-20 + 120 * Math.sin(a)), 80, Math.round(-625 + 120 * Math.cos(a)), -20, 48, -625, 40]
  }) }
const spin = (shot: string, x: number, at = 0): Layer =>
  ({ shot, at, fade: 0.35, crop: [480, 60, 960, 960], box: [x, 400, 380, 380] })

// The first six guns, as the original game drew them and as they are now. Each turns in its own light.
const GUNS = [['RIFLE', 2, 0.1, 0.75], ['SMG', 1.1, 0.15, 0.5], ['SHOTGUN', 1.1, 0.15, 0.5], ['PISTOL', 1.1, 0.15, 0.5],
  ['SNIPER', 1.1, 0.15, 0.5], ['LMG', 1.1, 0.15, 0.5]] as const
/** Barrel length of each gun in the current models, which frames both halves at one scale. */
const LENGTH = { RIFLE: 40, SMG: 30, SHOTGUN: 40, PISTOL: 14, SNIPER: 50, LMG: 44 }
function guns() {
  const shots: Record<string, Shot> = {}
  for (const [i, [gun, seconds, angle, turn]] of GUNS.entries()) {
    const board: Shot = { lobby: true, setup: gunBoard(gun),
      each: `__draw(${angle} + ${turn} * shotTime / ${seconds}, ${LENGTH[gun]})` }
    shots['baOld' + i] = { ...board, before: true }
    shots['baNew' + i] = board
    // the pistol is small, so its half keeps the whole board
    const half = (shot: string, x: number): Layer => gun === 'PISTOL'
      ? { shot, crop: [0, 0, 960, 836], box: [x + 150, 290, 660, 574] }
      : { shot, crop: [80, 70, 800, 697], box: [x, 150, 960, 836] }
    shots['ba' + i] = { compose: { layers: [half('baOld' + i, 0), half('baNew' + i, 960)] } }
  }
  return shots
}

const tag = (text: string, color: string, opacity: number) => opacity <= 0 ? '' :
  '<div style="position:absolute;left:0;right:0;bottom:70px;display:flex;justify-content:center;opacity:' + opacity.toFixed(3) +
  '"><div style="background:#131313e0;border-radius:16px;padding:14px 26px 14px 14px;display:flex;gap:20px;align-items:center;font:bold 36px sans-serif;color:white"><span style="background:' +
  color + ';color:#131313;border-radius:10px;padding:8px 20px">' + text.split('|')[0] + '</span>' + text.split('|')[1] + '</div></div>'
const fade = (t: number, from: number, to: number, ramp = 0.3) =>
  Math.max(0, Math.min(1, (t - from) / ramp, (to - t) / ramp))

export const takes8: Record<string, Shot> = {
  // the cover: the old menu holds, then the new one dissolves in slowly with a soft bloom, as a surprise
  oldMenu: { lobby: true, before: true },
  newMenu: { lobby: true },
  e00f: { compose: {
    layers: [
      { shot: 'oldMenu', seconds: 1 / 30 },
      { shot: 'newMenu', at: 2.2, seconds: 1 / 30, fade: 1.8 },
      { shot: 'newMenu', at: 4 },
    ],
    overlay: t => {
      const bloom = Math.max(0, 1 - Math.abs(t - 3.1) / 1.1) ** 2
      return '<div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 45%,white,transparent 70%);opacity:' +
        (0.75 * bloom).toFixed(3) + '"></div>' + tag('ANTES|o jogo original', '#e8e8e8', fade(t, 0.2, 2.7, 0.4)) +
        tag('DEPOIS|o nosso fork', '#a5fa00', fade(t, 4, 5.9))
    },
  } },
  ...Object.fromEntries(Object.entries(TOUR).flatMap(([page, { seconds, columns, rows, stores }]) => [
    ...Object.entries(stores).map(([id, [start, end]]): [string, Shot] => [id, {
      viewer: 'map=shopping&mode=ffa', css: clean, warmup: 0.2, setup: 'window.__tod=0;',
      cam: [[0, ...start], [seconds, ...end, start[3], start[4], start[5], start[6]]],
    }]),
    [page, grid(Object.keys(stores), columns, rows)],
  ])),
  v8ba: overview('', 98.5, clean),
  v8bb: overview('.express-tag,.left-stack,.markers{display:none!important}', 122, clean),
  v8box: grid(['v8ba', 'v8bb'], 2, 1, 0),
  v8nat: { viewer: 'map=shopping-natal&mode=ffa', css: clean, warmup: 0.2,
    cam: [[0, -620, 420, 560, 60, 210, -120, 66], [3.4, -480, 330, 440, 60, 170, -120, 62]] },
  // the camera backs away from the walking colleagues, then cuts to them sitting down
  v8alm: { viewer: 'map=shopping&mode=almoco&lunch=arrival&restaurant=1', css: clean, warmup: 0.2,
    cam: [[0, -520, 250, -1096, -634, 236, -941, 58], [3.399, -436, 250, -1346, -478, 234, -1210, 58],
      [3.4, -340, 282, -985, -350, 226, -1290, 58], [10.8, -175, 254, -1046, -330, 220, -1200, 56]] },
  v8m0: story(0), v8m1: story(1), v8m2: story(2),
  v8lap: grid(['v8m0', 'v8m1', 'v8m2'], 3, 1),
  v8bat: { viewer: 'map=forja&aura=frenzy', css: clean + noAura, warmup: 0.2, flow: true,
    cam: [[0, -95, 62, -500, -34, 62, -625, 60], [5, -30, 56, -478, -44, 60, -625, 60], [10, 45, 60, -484, -40, 60, -640, 60],
      [15.4, 100, 70, -520, -22, 60, -660, 60]] },
  v8die: { viewer: 'map=forja&carry=flag-1', css: clean + noAura, slow: 0.5,
    cam: [[0, 95, 60, -520, 0, 38, -625, 50], [6, 118, 44, -560, 0, 20, -630, 50]],
    actions: [{ at: 0.7, js: H.btn('derrubar o portador') }] },
  v8fa: { viewer: 'map=forja&mode=tdm', css: clean, warmup: 0.2, flow: true, cam: forge },
  v8fb: { viewer: 'map=forja-vulcao&mode=tdm', css: clean, warmup: 0.2, flow: true, cam: forge },
  v8vul: { compose: {
    layers: [{ shot: 'v8fa', seconds: 4 }, { shot: 'v8fb', at: 2.5, from: 2.5, fade: 1.5 }],
    overlay: t => '<div style="position:absolute;inset:0;background:#ffa021;mix-blend-mode:screen;opacity:' +
      (0.6 * Math.max(0, 1 - Math.abs(t - 3.1) / 0.8)).toFixed(3) + '"></div>',
  } },
  // the debug studio: slow motion, a recorded camera path and the flickering face marks
  v8k1: { viewer: 'weapon=heimdall&skin=carrapeta', css: studio, actions: [
    { at: 0.2, js: H.btn('atirar') }, { at: 0.45, js: H.btn('atirar') }, { at: 0.8, js: tap('0.25×') },
    ...[0.9, 1.7, 2.5].map(at => ({ at, js: H.btn('atirar') })),
  ] },
  v8k2: { viewer: 'scene=1&map=forja&tod=afternoon&gun=0&cam=0,-420,150,560,0,70,0,66;2.4,360,210,420,0,60,-60,62', css: studio,
    actions: [{ at: 0.1, js: H.chk('esconde o painel enquanto', false) }, { at: 0.4, js: tap('tocar (O)') }] },
  v8k3: { viewer: 'scene=1&map=shopping&gun=0', css: studio,
    cam: [[0, 95, 100, -395, 10, 60, -600, 62], [2.9, 40, 92, -420, 0, 56, -600, 60]],
    actions: [{ at: 0.7, js: tick('destaca faces coplanares') }] },
  carrapetaSpin: orbit,
  drawSpin: { compose: { layers: [spin('carrapetaSpin', 1130), spin('w7g', 1480, 2.7)] } },
  limitSpin: { compose: { layers: [spin('carrapetaSpin', 1380)] } },
  ...Object.fromEntries(Object.entries(SCENES).map(([id, scene]) => [id, stagedShot(scene)])),
  ...guns(),
}
