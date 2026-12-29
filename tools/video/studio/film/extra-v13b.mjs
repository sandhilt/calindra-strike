import { SHOTS, H } from './shots.mjs';
// v13 unit B (viewer shots). Keys are [seconds, eye x,y,z, target x,y,z, fov]. Each entry is one clip; composites are made with ffmpeg afterwards.
const DAY = [0, 0];
const stretch = (s, d) => ({ ...s, d, cam: s.cam.map(([t, ...k]) => [(t * d) / s.d, ...k]) });
const shop = '?viewer&map=shopping&mode=ctf';
const BAG_CSS = '.markers{display:none!important}';
const eruptionWide = [[0, 470, 230, 560, 0, 120, 0, 60], [10.5, 470, 230, 560, 0, 120, 0, 60]];
const board = (eye0, eye1, target, d, fov) => ({ d, tod: DAY, url: '?viewer&map=shopping&mode=ffa', cam: [[0, ...eye0, ...target, fov], [d, ...eye1, ...target, fov]], stills: [0.2, d / 2, d - 0.2] });
const ZOOM = "document.querySelector('.dbg-stage canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:-240,bubbles:true,cancelable:true}));";
const walkIn = [[0.05, H.key('ShiftLeft', true)], [0.05, H.key('KeyW', true)], [2.3, H.key('KeyW', false)], [2.3, H.key('ShiftLeft', false)]];
const vestA = (vest) => ({ d: 2.4, url: '?viewer&map=forja' + (vest ? '&vest=1' : ''), acts: walkIn, fov: [60, 40], stills: [0.2, 1.2, 2.2] });
export default {
  v13heart: board([440, 250, -795], [480, 250, -795], [600, 300, -795], 3.5, 50),
  v13l8c: board([440, 250, -795], [470, 250, -795], [600, 300, -795], 2.9, 50),
  v13bagsa: { d: 5.1, url: shop, css: BAG_CSS, cam: [[0, 1000, 458, 1190, 1090, 428, 1020, 50], [5.1, 1040, 444, 1114, 1090, 436, 1020, 46]] },
  v13bagsb: { d: 5.1, url: shop, css: BAG_CSS, cam: [[0, -1000, 458, -850, -1090, 428, -1020, 50], [5.1, -1040, 444, -926, -1090, 436, -1020, 46]] },
  v13fb: { d: 13, url: '?viewer&map=forja-vulcao&mode=tdm', flow: true, cam: [[0, -40, 330, 760, 0, 90, 0, 62], [13, 150, 250, 560, 0, 125, 0, 62]] },
  v13g4: { d: 3.7, url: '?viewer&map=forja-vulcao&mode=tdm', cam: [[0, -420, 200, 60, 0, 60, 0, 62], [3.7, -150, 210, -260, 0, 60, 0, 60]] },
  v13vb: stretch({ ...SHOTS.s12b }, 4.6),
  v13viv: { d: 3.7, skip: 4, url: '?viewer&map=forja-vulcao&mode=tdm', flow: true, cam: [[0, 250, 150, 330, 0, 95, 0, 60], [3.7, 160, 170, 300, 0, 105, 0, 54]] },
  v13y16: { d: 4.2, url: '?viewer&map=forja-vulcao&mode=ffa', cam: [[0, 152, 120, -342, 171, 76, -211, 60], [4.2, 152, 120, -297, 171, 76, -211, 60]] },
  v13e1: { d: 5, url: '?viewer&map=forja-vulcao&eruption=cycle', show: ['.event-banner'], cam: eruptionWide },
  v13e2: { d: 7, skip: 11, url: '?viewer&map=forja-vulcao&eruption=cycle', cam: [[0, 700, 150, -1330, 700, 10, -1490, 55], [7, 700, 150, -1330, 700, 10, -1490, 55]] },
  v13e3: { d: 4.5, skip: 6, url: '?viewer&map=forja-vulcao&eruption=cycle', cam: [[0, 380, 130, -380, 224, 70, -224, 55], [4.5, 380, 130, -380, 224, 70, -224, 55]] },
  v13e4: { d: 5, url: '?viewer&map=forja-vulcao&eruption=cycle', cam: [[0, 400, 900, 500, 0, 0, 0, 60], [5, 400, 900, 500, 0, 0, 0, 60]] },
  v13e7: { d: 6, skip: 25, url: '?viewer&map=forja-vulcao&eruption=cycle', cam: [[0, 0, 60, -520, 0, 0, -620, 60], [6, 0, 320, -330, 0, 200, 0, 60]] },
  v13neon: { d: 10.5, url: '?viewer&map=forja-vulcao&eruption=cycle', show: ['.event-banner'], acts: [], stills: Array.from({ length: 41 }, (_, i) => i * 0.25), cam: eruptionWide },
  v13vestA: vestA(true),
  v13vestB: { d: 2.4, url: '?viewer&map=forja&vest=1&spectate=orbit', acts: Array.from({ length: 23 }, (_, i) => [0.1 + i * 0.1, H.turn(3)]), js: ZOOM + ZOOM, stills: [0.2, 1.2, 2.2] },
  v13vestC: { d: 2.4, url: '?viewer&map=forja&spectate=orbit', acts: Array.from({ length: 23 }, (_, i) => [0.1 + i * 0.1, H.turn(3)]), js: ZOOM + ZOOM, stills: [0.2, 1.2, 2.2] },
  v13slipt: { d: 4, skip: 60, url: '?viewer&map=forja&weather=snow&walk=1&spectate=orbit', acts: [[0.1, H.key('KeyW', true)], [0.1, H.key('ShiftLeft', true)], [2.0, H.key('ControlLeft', true)], [2.15, H.key('ControlLeft', false)], [3.0, H.key('KeyW', false)], [3.0, H.key('ShiftLeft', false)]], stills: [0.2, 1.5, 2.8] },
};
