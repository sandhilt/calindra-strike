// v13 unit C: the new match recordings (record13.mjs: match-v13R, L, O, B, Z, J, V, X1-X4) and their clips. Shot table for film-port.mjs.
import { SHOTS, H } from './shots.mjs';
const MARK = '.markers{display:none!important}';
const press = (code, at) => [[at, H.key(code, true)], [at + 0.1, H.key(code, false)]];
const tab = [[0.3, H.key('Tab')]];
// the buy players of match B stand near (1180, -450); the buy camera orbits that point
const BC = { x: 1170, y: 40, z: -440 }; // the five land near here at about 25-30 s
const buyCam = (dx, dz, eh, d) => [[0, BC.x + dx, eh, BC.z + dz, BC.x, BC.y, BC.z, 56], [d, BC.x + dx * 0.9, eh + 10, BC.z + dz * 0.9, BC.x, BC.y, BC.z, 54]];
const RADIO_CSS = '.chat{bottom:150px!important;width:min(1000px,70vw)!important}.chat-line{font-size:26px!important;padding:8px 14px!important}.radio-menu{transform:translateY(-50%) scale(1.7)!important;transform-origin:0 50%!important}.chat-line:has(~ .chat-line),[class*=flag-],[class*=express],[class*=alert],.hud-bottom,.crosshair,.ammo,.vitals{display:none!important}';
const OPEN = "Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>null});document.dispatchEvent(new Event('pointerlockchange'));";
const TAB = id => "document.getElementById('menu-tab-" + id + "').click();";
export default {
  // the nine realms: the score header and the Tab board, then both teams face to face (match R, tdm on Forja)
  v13realmA: { d: 6, match: 'v13R', from: 96, js: H.over, flow: true, cam: [[0, -359, 300, -150, -359, 20, -416, 60], [6, -359, 280, -170, -359, 20, -416, 58]], acts: [[0.4, H.key('Tab')], [4.6, H.key('Tab', false)]], stills: [0.5, 2.5, 4.5, 5.8] },
  v13realmB: { d: 6, match: 'v13R', from: 96, js: H.over, flow: true, cam: [[0, -330, 330, -520, -359, 0, -416, 66], [6, -350, 320, -560, -359, 0, -416, 64]], stills: [0.5, 2.5, 4.5, 5.8] },
  // one loot bag on lms: the camera from about 2 s before it goes (drop at 26.8 s, gone at 15 s, so from 39.8)
  v13loot: { d: 4.5, match: 'v13L', from: 39.8, js: H.over, flow: true, cam: [[0, 1376 + 90, 150, -1000 + 170, 1376, 20, -1000, 58], [4.5, 1376 + 60, 120, -1000 + 120, 1376, 20, -1000, 56]], stills: [0.2, 2.0, 3.5, 4.4] },
  // the ZupoCoin buy on match B (five players buying in turn): the v8buy and v8buyb cameras fitted to the new spawn
  v13buy: { d: 5.7, match: 'v13B', from: 31, js: H.over, flow: true, cam: buyCam(-80, 330, 150, 5.7), stills: [0, 2.8, 5.5] },
  v13buyb: { d: 3, match: 'v13B', from: 40, js: H.over, flow: true, cam: buyCam(330, -120, 110, 3), stills: [0, 1.5, 2.9] },
  // the buy key is B now: the buy menu from the player's view (e06 offset 4.45 on match Z)
  v13e06: { d: 2.8, match: 'v13Z', player: true, from: 4.45, css: '.buy-overlay{transform:translateX(440px)}', js: '', acts: [[0.3, H.key('KeyB')]], stills: [0.5, 1.5, 2.6] },
  v13bkey: { d: 4.5, match: 'v13Z', player: true, from: 6, js: '', acts: [[1.0, H.key('KeyB')]], stills: [0.5, 2.0, 4.2] },
  // the golden weapon purchase from the buy menu (y29 with B for the menu and G for the golden row)
  v13y29: { d: 7.3, match: 'v13Z', player: true, from: 10, js: H.key('KeyB') + H.key('Digit4', false), css: '', acts: [[2.0, H.key('KeyG')], [4.4, H.key('Enter')]], stills: [0.3, 2.0, 4.4, 6.5] },
  // the four map pairs: the old map cameras on the new recordings with the markers hidden
  v13m1: { d: 2.8, match: 'v13X1', from: 29.7, css: MARK, js: H.over, flow: true, cam: [[0, 1016, 105, -60, 872, 100, -533, 46], [2.8, 940, 105, -120, 862, 98, -515, 46]] },
  v13m2: { d: 2.8, match: 'v13X2', from: 16.7, css: MARK, js: H.over, flow: true, cam: [[0, 416, 105, 183, 464, 45, 537, 51], [2.8, 485, 105, 269, 480, 45, 524, 51]] },
  v13m3: { d: 2.8, match: 'v13X3', from: 16.9, css: MARK, js: H.over, flow: true, cam: [[0, 1010, 100, -250, 806, 82, -395, 54], [2.8, 985, 92, -275, 812, 80, -400, 52]] },
  v13m4: { d: 2.8, match: 'v13X4', from: 15.6, css: MARK, js: H.over, flow: true, cam: [[0, -120, 96, -20, -262, 38, -135, 44], [2.8, -150, 88, 10, -262, 38, -135, 42]] },
  // a forced jam from the player's view (y06 on match J; the jam row is at 32.67 s)
  v13jam: { d: 14, match: 'v13J', from: 31.7, player: true, show: ['.announce', '.jam-notice'], css: '.jam-notice{font-size:26px!important}' },
  // radio from the player's view: Z/1, M/4, N/1, M/2, N/4, N/8 (the line is sent at the digit key)
  v13rad: { d: 25.4, match: 'v13V', from: 40, player: true, flow: true, show: ['.chat', '.radio-menu'], js: 'window.__nogun=true', css: RADIO_CSS, acts: [...press('KeyZ', 5.0), ...press('Digit1', 5.6), ...press('KeyM', 12.4), ...press('Digit4', 13.4), ...press('KeyN', 16.0), ...press('Digit1', 17.0), ...press('KeyM', 17.8), ...press('Digit2', 18.5), ...press('KeyN', 20.8), ...press('Digit4', 21.5), ...press('KeyN', 22.4), ...press('Digit8', 23.1)], stills: [0.5, 3, 5, 6.5, 8.5, 10.5, 13.2, 15, 16.5, 19] },
  // bots in random outfits on the shopping floor (free-for-all, overview)
  v13bots: { d: 4, match: 'v13O', from: 30, js: H.over, flow: true, cam: [[0, 1144, 70, -185, 1064, 40, -305, 56], [4, 1140, 72, -190, 1064, 40, -305, 54]], stills: [0.5, 2, 3.5] },
  // the pause menu on a new match (y22b, the tabs of the pause screen)
  v13y22: { d: 6.8, match: 'v13Z', player: true, from: 14, css: '.overlay:has(.menu){place-items:start center!important;padding:240px 16px 0!important}.game .menu{display:flex!important;zoom:1.2;max-height:580px!important}', acts: [[0.5, OPEN], [1.9, TAB('audio')], [3.2, TAB('video')], [5.7, TAB('aim')], [6.9, TAB('controls')]], stills: [0.8, 2.6, 4.6, 6.4, 6.7], quality: 'high' },
};
