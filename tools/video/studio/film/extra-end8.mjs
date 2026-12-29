// v8 end montage, ten action clips (v8g1 to v8g10): sniper duels, slow motion, every mode. Moments are the busiest
// clear ones (pick8.mjs); cameras come from shot8.mjs: a clear line to the players, nothing in the frame's middle, the
// action left of the list. Times are recording ms; from = the event minus the peak (1.3 s of clip, scaled by slow).
import { SHOTS, H } from './shots.mjs'; import { keysFor, shotEvent, load, nearestId } from './shot8.mjs';
const PEAK = 1.3;
const at = (ms, slow = 1) => +((ms / 1000) - PEAK * slow).toFixed(3);
const cam = (match, map, t, a, v, vPos) => keysFor({ match, map, t, a, v, vPos, d: 3 }).keys;
const duel = shotEvent('vul1', 118.2, 5, 3);
// a moment that fails the camera test falls back to the one after it (the same kind of event)
// the recorded time nearest to the approximate one (within 0.6 s), so the snapshot lookup finds the players
const exactT = (match, approx) => { const { rows } = load(match); let best = approx, bd = 600; for (const [t, m] of rows) if (m.t === 'ev' && Math.abs(t - approx) < bd) { bd = Math.abs(t - approx); best = t; } return best; };
const first = (list) => { for (const [match, map, t0, a, v] of list) for (const t of [exactT(match, t0), t0]) { try { return { match, map, t, keys: cam(match, map, t, a, v) }; } catch (e) { /* next */ } } throw new Error('no clear camera'); };
const duelPick = first([['vul1', 'forja-vulcao', 110088.8, 3, 5]]);
const stealPick = first([['awp2', 'shopping', 123006, 7, 3]]);
const lunchPick = first([['awp1', 'shopping', 213090.2, 7, 4], ['xlunch', 'shopping', 41732.7, 3, 2]]);
const defusePick = first([['defuse1', 'shopping', 117500, 7, nearestId('defuse1', 117500, 7)], ['defuse1', 'shopping', 124500, 7, nearestId('defuse1', 124500, 7)], ['defuse1', 'shopping', 188300, 9, 8]]);
const goldPick = first([['carrapeta', 'forja', 49592.1, 13, 1], ['carrapeta', 'forja', 19800, 6, 5]]);
const lmsPick = first([['lms1', 'escritorio', 235040.9, 5, 7], ['lms1', 'escritorio', 132000, 6, 5]]);
const ginPick = first([['gin1', 'shopping-natal', 82747.2, 9, 7], ['gin1', 'shopping-natal', 123000, 5, 4]]);
const blastPick = first([['carrapeta', 'forja', 40000, 10, 15], ['carrapeta', 'forja', 49333.4, 13, 12]]);
const lavaPick = first([['vul1', 'forja-vulcao', 78700, 7, 6]]);
export default {
  // sniper duel: a bot's AWP kill across the lava square, normal speed
  v8g1: { d: 3, match: 'vul1', from: at(110088.8), js: H.over, flow: true, cam: duelPick.keys },
  // the same kind of duel in slow motion: a shot from the muzzle at 0.25x, close behind the shooter
  v8g2: { d: 3, slow: 0.25, match: 'vul1', from: at(duel.t, 0.25), js: H.over, flow: true, cam: keysFor({ match: 'vul1', map: 'forja-vulcao', t: duel.t, a: 3, vPos: duel.e.e, d: 3, backs: [120, 150, 170] }).keys },
  // Eu Entrego: a bot takes the rival backpack from its stand
  v8g3: { d: 3, match: 'awp2', from: at(123006), js: H.over, flow: true, cam: stealPick.keys },
  // Hora de almoçar: a kill in the middle of the lunch run
  v8g4: { d: 3, match: 'awp1', from: at(213090.2), js: H.over, flow: true, cam: lunchPick.keys },
  // Debug defusion: the defuse, with the explosion right after
  v8g5: { d: 3, match: 'defuse1', from: at(defusePick.t), js: H.over, flow: true, cam: defusePick.keys },
  // Carrapeta Dourada: the gold carrier is shot down, at 0.3x
  v8g6: { d: 3, slow: 0.3, match: 'carrapeta', from: at(49592.1, 0.3), js: H.over, flow: true, cam: goldPick.keys },
  // Último homem: a rifle kill on the office map
  v8g7: { d: 3, match: 'lms1', from: at(235040.9), js: H.over, flow: true, cam: lmsPick.keys },
  // Gincana in the snow: a shotgun kill in the middle of a team fight
  v8g8: { d: 3, match: 'gin1', from: at(82747.2), js: H.over, flow: true, cam: ginPick.keys },
  // grenade streak at 0.3x: the MGL kill of a streak, the blast and the debris
  v8g9: { d: 3, slow: 0.3, match: 'carrapeta', from: at(40000, 0.3), js: H.over, flow: true, cam: blastPick.keys },
  // Forja: Vulcão: a kill at the lava's edge
  v8g10: { d: 3, match: 'vul1', from: at(lavaPick.t), js: H.over, flow: true, cam: lavaPick.keys },
};
