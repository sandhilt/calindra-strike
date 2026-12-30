import { H } from './shots.mjs';
// v14 unit A (clips for the v14 video, after v13). Keys are [seconds, eye x,y,z, target x,y,z, fov]. Shot ids start with v14a.
// The viewer centres its model in the room the panel leaves free. The film hides that panel, so it is moved off the screen first.
const WIDE = '.dbg-panel{transform:translateX(-4000px)!important}';
const REFIT = "window.dispatchEvent(new Event('resize'));";
const CLOSE = H.chk('limites do modelo', false) + H.chk('grade de referência', false) + H.btn('escuro');
const ZOOM = "document.querySelector('.dbg-stage canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:-240,bubbles:true,cancelable:true}));";
const NUDGE = "document.querySelector('.dbg-stage canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:-150,bubbles:true,cancelable:true}));";
const gun = (weapon, view, zooms, d, more) => ({ d, url: '?viewer&inspect=1&animate=1&weapon=' + weapon + '&view=' + view, css: WIDE, js: REFIT + CLOSE + ZOOM.repeat(zooms) + more });
const rune = (weapon, view, zooms) => ({ ...gun(weapon, view, zooms, 4, ''), acts: Array.from({ length: 39 }, (_, i) => [i / 10, H.turn(0.35)]), stills: [0.2, 2, 3.8] });
const outfit = (key, view = 'perspective') => ({ d: 5, url: '?viewer&outfits=1&outfit=' + key + '&realms=ffa&view=' + view, css: WIDE, js: REFIT + NUDGE + H.chk('gira cada boneco no lugar', true), stills: [0.5, 2, 4] });
const TOOLS = ['browser-orb', 'fire-fox', 'pointer', 'code-critter', 'codex-scribe', 'open-terminal', 'llama', 'channels', 'meetings', 'whale'];
export default {
  v14arink3: { d: 5, url: '?viewer&map=shopping-natal&mode=ffa', cam: [[0, 200, 70, -992, 512, 10, -992, 62], [5, 230, 80, -992, 512, 10, -992, 60]], stills: [0.5, 2.5, 4.5] },
  v14arink4: { d: 5, url: '?viewer&map=shopping-natal&mode=ffa', cam: [[0, 300, 45, -992, 512, 15, -992, 60], [5, 330, 50, -992, 512, 15, -992, 58]], stills: [0.5, 2.5] },
  v14aipera: { d: 4, url: '?viewer&map=shopping&mode=ffa', cam: [[0, -1036, 560, 1080, -1036, 575, 1256, 50], [4, -1036, 560, 1100, -1036, 575, 1256, 48]], stills: [0.5, 2] },
  v14asleip: { ...gun('sleipnir', 'left', 1, 5, H.chk('gira o modelo sozinho', true)), stills: [0.5, 2.5, 4.5] },
  v14asleiprel: { ...gun('sleipnir&hands=1', 'left', 0, 7, H.chk('gira o modelo sozinho', false) + H.chk('recomeça quando termina', false) + H.btn('recarregar')), stills: [0.6, 3, 6] },
  v14afreya: outfit('freya', 'back'),
  v14aout1: outfit('fire-giant'),
  v14aout2: outfit('light-elf'),
  v14aout3: outfit('nidhogg'),
  v14arune_surtr: rune('surtr', 'right', 1),
  v14arune_gungnir: rune('gungnir', 'left', 1),
  v14arune_fenrir: rune('fenrir', 'right', 1),
  v14arune_sleipnir: rune('sleipnir', 'right', 1),
  // One clip per tool costume. film/tools14.mjs lays the ten out in a grid.
  ...Object.fromEntries(TOOLS.map((key, i) => ['v14atool' + i, outfit(key)])),
};
