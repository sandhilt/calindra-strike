import { H } from './shots.mjs';
// v13 unit A: the reload sequence (v13r*: the v12 RL() shots, refilmed) and the all-weapon grid of the reload section (v13rl-TAG, one per firearm, and v13rlp-TAG, closer precision clips).
// Durations are reloadTotalTicks() of a full magazine from shared/src/weapons.ts, 60 ticks per second.
const RL = (gun, d, slow, map = 'forja', yaw = 90) => ({ d, slow, url: '?viewer&map=' + map + '&mode=ffa', js: H.walk(gun) + H.turn(yaw, 2), acts: [[0, H.mouse(true)], [0.05, H.mouse(false)], [0.25, H.key('KeyR')], [0.4, H.key('KeyR', false)]] });
const TICKS = { faisca: 130, r7: 150, brokkr: 125, trovao: 180, awp: 150, ragnarok: 280, azt: 155, skuld: 130, sindri: 143, gungnir: 138, huginn: 142, corvos: 262, tempest: 158, loki: 126, hel: 133, valq: 210, skadi: 202, berserk: 148, heimdall: 188, tyr: 164, freyr: 198, vidar: 198, odin: 180, ullr: 128, fenrir: 280, surtr: 301, draupnir: 126 };
const wheel = dy => "document.querySelector('.dbg-stage canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:" + dy + ",bubbles:true,cancelable:true}));";
const zoomSteps = z => z >= 0 ? wheel(-110).repeat(z) : wheel(110).repeat(-z);
const setup = z => H.chk('limites do modelo', false) + H.chk('grade de referência', false) + H.btn('escuro') + zoomSteps(z);
const shot = (tag, view, z) => ({ d: +(TICKS[tag] / 60 + 0.1).toFixed(3), skip: 0, url: '?viewer&inspect=1&animate=1&hands=1&weapon=' + tag + '&view=' + view, js: setup(z) + H.chk('recomeça quando termina', false) + H.btn('recarregar') });
// Wide on purpose: grid13.mjs crops each cell to what the whole reload touches, so nothing can leave the picture.
const SHORT = ['faisca', 'skuld', 'sindri', 'gungnir', 'huginn', 'brokkr', 'loki', 'hel'];
const spec = tag => tag === 'draupnir' ? shot(tag, 'perspective', -5) : shot(tag, 'left', SHORT.includes(tag) ? -5 : -2);
const grid = Object.fromEntries(Object.keys(TICKS).map(tag => ['v13rl-' + tag, spec(tag)]));
const precision = Object.fromEntries(['awp', 'ullr', 'fenrir', 'surtr'].map(tag => ['v13rlp-' + tag, shot(tag, 'left', 2)]));
// Zoom 2, the grid's zoom: at zoom 3 the AWP and Surtr run past the crop of the 760x586 precision cell.
export default {
  v13r1: RL('Forja R7', 1.8, 1), v13r2: RL('Freyr', 1.9, 1.4), v13rc: RL('Corvos', 4.9, 0.95), v13rd: RL('Draupnir', 5.8, 0.4), v13ro: RL('Odin', 5.1, 0.64), v13ru: RL('Ullr', 4.1, 0.55),
  v13rt: { ...RL('Tempestade', 4.2, 0.8), js: H.walk('Tempestade') + H.turn(90, 2) + H.mouse(true) + 'for(let i=0;i<75;i++)__clock.step(33);' + H.mouse(false) + 'for(let i=0;i<20;i++)__clock.step(33);', acts: [[0.1, H.key('KeyR')], [0.25, H.key('KeyR', false)]] },
  v13rv: RL('Valqu', 4, 0.92),
  ...grid, ...precision,
};
