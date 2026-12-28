export { BTN } from '../../../shared/src/constants.ts'
export const CSS = `.dbg-panel,.dbg-perf{opacity:0!important}.game .menu,.spectator-bar,.spectate-bar,.spectator-panel,[class*=spectator],.watch-bar,.topbar,.chat,.jam-notice,.event-banner,.lunch-banner,.announce,.announce-sub,.killfeed,.kill-feed,.feed,.carrapeta-status,.objective-status,.flag-status{display:none!important}`
const btn = (t: string) =>
  `{const p=document.querySelector('.dbg-panel');const b=[...p.querySelectorAll('button')].filter(b=>b.textContent.trim()===${JSON.stringify(t)}&&b.offsetParent).at(-1);if(!b)throw new Error('no button '+${JSON.stringify(t)});b.click();}`
const chk = (label: string, on: boolean) =>
  `{const i=[...document.querySelectorAll('.dbg-panel label')].filter(l=>l.offsetParent&&l.textContent.includes(${JSON.stringify(label)})).map(l=>l.querySelector('input')??l.parentElement.querySelector('input'))[0];if(!i)throw new Error('no check '+${JSON.stringify(label)});if(i.checked!==${on})i.click();}`
const soft =
  "document.querySelector('.dbg-stage canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:-110,bubbles:true,cancelable:true}));"
const over =
  'for(let i=0;i<5&&!/geral/.test(document.querySelector(".watch-mode").textContent);i++){document.querySelector(".watch-mode").click();window.__pump();__clock.step(33);}'
const lock =
  "Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>document.querySelector('.dbg-stage canvas')});document.dispatchEvent(new Event('pointerlockchange'));"
const key = (c: string, on = true) =>
  "document.dispatchEvent(new KeyboardEvent('" +
  (on ? 'keydown' : 'keyup') +
  "',{code:'" +
  c +
  "',bubbles:true}));"
const mouse = (on: boolean, b = 0) =>
  "window.dispatchEvent(new MouseEvent('" + (on ? 'mousedown' : 'mouseup') + "',{button:" + b + ',bubbles:true}));'
const turn = (yawDeg: number, pitchDeg = 0) =>
  "document.dispatchEvent(Object.defineProperties(new MouseEvent('mousemove',{bubbles:true}),{movementX:{value:" +
  -yawDeg / 0.044 +
  '},movementY:{value:' +
  -pitchDeg / 0.044 +
  '}}));'
const raw = (t: string) =>
  "{const b=[...document.querySelectorAll('.dbg-panel button')].find(b=>b.textContent.trim()==='" +
  t +
  "');if(!b)throw new Error('no " +
  t +
  "');b.click();}"
const gun = (name: string) =>
  "{let ok=false;for(const P of document.querySelectorAll('.dbg-panel .weapon-picker')){if(!P.offsetParent)continue;const[c,w]=P.querySelectorAll('select');for(const o of [...c.options]){c.value=o.value;c.dispatchEvent(new Event('change',{bubbles:true}));const x=[...w.options].find(y=>y.textContent.includes('" +
  name +
  "'));if(x){w.value=x.value;w.dispatchEvent(new Event('change',{bubbles:true}));ok=true;break;}}}if(!ok)throw new Error('no gun " +
  name +
  "');}"
const walk = (name: string, show = true) =>
  btn('andar') + gun(name) + (show ? '' : chk('arma em primeira pessoa', false)) + btn('nunca') + lock
const follow = (name: string, view: string) =>
  "{const seen=[],n=()=>document.querySelector('.watch-name').textContent,m=()=>document.querySelector('.watch-mode').textContent,s=()=>{window.__pump();__clock.step(34);seen.push(n()+'/'+m())};s();for(let i=0;i<40&&n()!=='" +
  name +
  "';i++){if(i%12===11){const T=document.querySelectorAll('.watch-team');T[(i/12|0)%2]?.click();s();}document.querySelector('.watch-btn[aria-label=\"próximo jogador\"]').click();s();}if(n()!=='" +
  name +
  "')throw new Error('cannot follow " +
  name +
  "; seen '+seen.slice(0,12).join(' > '));for(let i=0;i<7&&!m().includes('" +
  view +
  "');i++){document.querySelector('.watch-mode').click();s();}if(!m().includes('" +
  view +
  "'))throw new Error('no view '+m());}"
const insp = (w: string, view = 'left', extra = '') => `inspect=1&weapon=${w}&view=${view}${extra}`
export const H = { btn, chk, soft, over, insp, lock, key, mouse, turn, raw, gun, walk, follow }
