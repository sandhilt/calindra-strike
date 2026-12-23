import { H, CSS } from '../../engine/actions.ts'
import type { Shot } from '../../engine/film.ts'
import type { Layer } from '../../engine/compose.ts'
import { cover, grids, lens, screens, watchButton } from './layouts.ts'
import { takes } from './takes.ts'

function grid(index: number): Shot {
  const large = index >= 2
  const layers = grids[index].map(([shot, seconds, label], i): Layer => ({
    shot, label, seconds, loop: true, from: index === 3 ? 0.5 : 0,
    crop: [480, 0, 1400, 1080],
    box: large ? [40 + 780*i, 250, 760, 586] : [28 + 310*(i%5), 236 + 238*Math.floor(i/5), 300, 231],
  }))
  return { compose: { layers } }
}

function split(...shots: string[]): Shot {
  const width = 1920 / shots.length
  return { compose: { layers: shots.map((shot, i) => ({
    shot, crop: [(1920-width)/2, 0, width, 1080], box: [width*i, 0, width-3, 1080],
  })) } }
}

const arrow = '<svg width="1920" height="1080"><path d="M1090 190 Q1290 420 1130 690 M1186 650 L1126 698 L1112 622" stroke="#a6ff00" fill="none" stroke-width="14" stroke-linecap="round"/></svg>'
const keys = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','KeyB','KeyA']

const tick = 'window.__pump();__clock.step(1);'
const nextView = "document.querySelector('.watch-mode').click();" + tick
const nextPlayer = "document.querySelector('.watch-btn[aria-label=\"próximo jogador\"]').click();" + tick
const holdMouse = "Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>document.querySelector('.game canvas')});document.dispatchEvent(new Event('pointerlockchange'));"
export const SHOTS: Record<string, Shot> = {
  ...takes,
  e00: { lobby: true, setup: cover },
  blank: { compose: { layers: [] } },
  telas: { lobby: true, setup: screens, each: '__tel(shotTime)' },
  vs1: { lobby: true, setup: watchButton, each: '__watchButton(shotTime)' },
  // one take through the spectator cameras, in the order of the card's list in agenda.mjs
  vs2: { replay: 'h12-forja', from: 63, warmup: 0.2, setup: H.follow('BOT Frigg', '1ª'),
    css: CSS.replace('.watch-bar,', '') + '.watch-bar{top:44px!important;bottom:auto!important;left:50%!important;transform:translateX(-50%) scale(1.5)!important;transform-origin:top center}',
    actions: [
      { at: 3.9, js: nextView },
      { at: 6.3, js: nextView + holdMouse },
      ...Array.from({ length: 66 }, (_, i) => ({ at: 6.5 + i / 30, js: H.turn(-0.968) })),
      { at: 8.9, js: nextView + nextView },
      { at: 12.2, js: nextView + nextView + nextPlayer },
      { at: 14.4, js: nextPlayer },
    ] },
  y23s: { lobby: true, actions: [
    ...keys.map((code,i) => ({ at: 0.3 + i/10, js: H.key(code) })),
    { at: 2, js: H.btn('modelo 3D') + H.chk('gira o modelo sozinho', true) },
  ] },
  y24a: { warmup: 0.2, css: CSS, viewer: 'map=shopping&mode=ffa', cam: [[0,260,96,240,0,70,0,62],[5,195,90,230,0,70,0,58]] },
  y24: { warmup: 0.2, css: CSS, viewer: 'map=shopping-natal&mode=ffa', cam: [[0,260,96,240,0,70,0,62],[5,155,80,272,0,74,180,58]] },
  y35az: { compose: { layers: [{ shot: 'y35a', crop: [320,180,1280,720] }] } },
  y35es: { compose: { layers: [{ shot: 'y35e', speed: 1 / 1.21 }] } },
  y21s: { compose: { layers: [{ shot: 'y21', speed: 1 / 1.26 }] } },
  s12bs: { compose: { layers: [{ shot: 's12b', speed: 1 / 1.3 }] } },
  y34b3: { compose: {
    layers: [{ shot: 'y34b2', seconds: 0.95, speed: 1 / 2.6 }],
    grade: { gamma: 1.35, contrast: 1.05 },
  } },
  y20m: { compose: { layers: [{ shot: 'y20', from: 3.35, seconds: 0.85, speed: 1 / 3.25, crop: [577, 500, 800, 450] }] } },
  yp1d: { compose: { layers: [{ shot: 'yp1', speed: 1 / 1.14, crop: [640, 430, 1120, 630] }] } },
  yp2c: { compose: { layers: [{ shot: 'yp2', crop: [480, 270, 1440, 810] }] } },
  yp4d: { compose: { layers: [{ shot: 'yp4', speed: 1 / 1.15, crop: [640, 360, 1280, 720] }] } },
  y04s: { compose: { layers: [{ shot: 'y04', speed: 1 / 1.15 }] } },
  y28is: { compose: { layers: [{ shot: 'y28i', speed: 1 / 1.15 }] } },
  y29x: { compose: { layers: [{ shot: 'y29', seconds: 6.9 }] } },
  y19a: grid(0), y19b: grid(1), y32a: grid(2), y32b: grid(3),
  y21: split('y21h','y21l','y21p'),
  y27: split('y27a','y27b','y27c'),
  y33: { compose: { layers: [
    { shot: 'y33a', crop: [840,0,960,1080], box: [0,0,960,1080] },
    { shot: 'y33b', crop: [560,0,960,1080], box: [960,0,960,1080] },
  ] } },
  y18: { compose: { layers: [{ shot: 'y18a', crop: [640,60,1120,630] }],
    overlay: t => [0.6,2,3.4].some(s => t>=s && t<=s+0.9) ? arrow : '' } },
  y31: { compose: { layers: [{ shot: 'y31a' },
    { shot: 'y31a', at: 0.7, from: 0.7, crop: [1232,734,216,135], box: [98,402,800,500] }],
    overlay: t => t>=0.7 ? lens : '' } },
}
const weapons = ['martelo','faisca','r7','brokkr','trovao','awp','ragnarok','azt','skuld','sindri','gungnir','huginn','corvos','tempest','loki','hel','valq','skadi','berserk','heimdall','tyr','freyr','vidar','odin','ullr','fenrir','surtr','escudo','draupnir'];
for (const [i, weapon] of weapons.entries()) {
  const layers = ['standard','carrapeta'].map((skin,k): Layer => {
    const shot = 'w' + i + (k ? 'g' : 's') + (i === 0 ? 'l' : '')
    SHOTS[shot] = {
      viewer: H.insp(weapon, 'perspective', (weapon === 'corvos' ? '&animate=1' : '') + '&skin=' + skin),
      css: CSS, warmup: 0.2,
      setup: H.chk('limites do modelo', false) + H.chk('grade de referência', false)
        + H.chk('gira o modelo sozinho', true) + H.btn('escuro') + H.soft,
    }
    return { shot, crop: [480,0,1240,1080], box: [960*k,170,960,836] }
  })
  SHOTS['roll'+i] = { compose: { layers } }
}
