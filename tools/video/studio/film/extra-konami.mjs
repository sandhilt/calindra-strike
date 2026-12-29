// tour of the debug mode, panel in view and each control ringed when it is used
import { H } from './shots.mjs';
const ringed = find => "{const e=" + find + ";if(!e)throw new Error('no control');e.scrollIntoView({block:'center'});e.style.outline='4px solid #a5fa00';e.style.outlineOffset='3px';e.style.borderRadius='8px';window.__ringed?.style.removeProperty('outline');window.__ringed=e;}";
const visible = "[...document.querySelectorAll('.dbg-panel button')].filter(b=>b.offsetParent)";
const tap = t => ringed(visible + ".filter(b=>b.textContent.trim()===" + JSON.stringify(t) + ").at(-1)") + H.btn(t);
const tick = (t, on) => ringed("[...document.querySelectorAll('.dbg-panel label')].filter(l=>l.offsetParent&&l.textContent.includes(" + JSON.stringify(t) + "))[0]") + H.chk(t, on);
const css = '.dbg-panel{opacity:1!important;zoom:1.3}.dbg-perf{display:none!important}';
export default {
  kd2: { d: 5.6, url: '?viewer&weapon=heimdall', css, acts: [[0.7, tap('carrapeta')], [1.8, tap('atirar')], [2.7, tap('recarregar')]], stills: [0.4, 1.4, 2.8, 3.6, 5.2] },
  kd3: { d: 5.4, url: H.insp('heimdall', 'perspective'), js: H.chk('gira o modelo sozinho', true) + H.chk('limites do modelo', false), css, acts: [[1.4, tick('contorna as faces', true)], [3, H.chk('grade de referência', false) + tick('só os triângulos', true)]], stills: [0.5, 2, 3.4, 5] },
  kd4a: { d: 3, url: '?viewer&map=shopping&mode=ffa', js: '', css, cam: [[0, 300, 330, 330, 0, 200, -420, 66], [3, 60, 300, 60, 0, 200, -616, 66]], acts: [[0.1, tap('voar')]], stills: [0.3, 2.8] },
  kd4b: { d: 2.8, url: '?viewer&map=forja-vulcao&mode=tdm', css, cam: [[0, 0, 170, 640, 0, 90, 0, 62], [2.8, 90, 290, 480, 0, 110, 0, 64]], acts: [[0.1, tap('voar')]], stills: [0.3, 2.6] },
  kd5a: { d: 3.4, url: '?viewer&map=forja&mode=tdm', css, acts: [[0.5, tap('dourada')], [1.9, tap('Batata Quente')]], stills: [0.3, 1.2, 3] },
  kd5b: { d: 3.4, skip: 0, url: '?viewer&map=shopping&mode=defuse&laptop=planted&story=0', css, cam: [[0, 1230, 75, -700, 1178, 42, -784, 50], [3.4, 1200, 66, -720, 1178, 45, -786, 46]], acts: [[0.4, tap('desarmando')], [1.9, tap('bug corrigido')]], stills: [0.3, 1.4, 3] },
};
