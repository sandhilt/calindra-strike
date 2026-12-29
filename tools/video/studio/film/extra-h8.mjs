import { SHOTS } from './shots.mjs';
// Video modes (y21: the same Forja rain shot at alta, leve and desempenho, joined into one split-screen clip) and the pause menu (y22).
// Forja in the rain, the storm shot's camera (e12c) with a slow drift: the rain, the sky clouds and the shadows differ by tier.
const CAM = [[0, 300, 110, 620, 0, 210, 0, 70], [5, 236, 116, 600, 0, 214, 0, 68]];
const RAIN = { d: 5, skip: 5, url: '?viewer&map=forja&weather=rain', cam: CAM, stills: [0.5, 2.5, 4.5] };
// The pause menu over a live match (the replayed match xzpc, as e09b): the Esc release opens it, then each tab is clicked in turn.
const OPEN = "Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>null});document.dispatchEvent(new Event('pointerlockchange'));";
const TAB = id => "document.getElementById('menu-tab-" + id + "').click();";
const MENU = { d: 8, match: 'xzpc', player: true, from: 14, css: '.overlay:has(.menu){place-items:start center!important;padding:240px 16px 0!important}.game .menu{display:flex!important;zoom:1.2;max-height:580px!important}', acts: [[0.5, OPEN], [1.9, TAB('audio')], [3.2, TAB('video')], [5.7, TAB('aim')], [6.9, TAB('controls')]], stills: [0.8, 2.6, 4.6, 6.4, 7.8] };
export default {
  y21h: { ...RAIN, quality: 'high' },
  y21l: { ...RAIN, quality: 'low' },
  y21p: { ...RAIN, quality: 'performance' },
  y22: { ...MENU, quality: 'high' },
};
