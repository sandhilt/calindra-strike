import { media } from '../paths.ts'
// Camera keys for one moment of a probe recording (recording ms). The eye sits behind and beside the action with a clear
// line to both players, the push runs from the far candidate to the near one, and the look point is pushed right so the
// action sits left of the list (the right 22% of the frame). Positions come from the snapshots (ps rows: [id, x, y, z, ...]).
import { readFileSync } from 'node:fs';
import { getMaps, CollisionWorld, lavaAt } from '../../game/studio/index.mjs';
const HERE = media;
const rowsCache = {}, worldCache = {};
export function load(name) {
  if (!rowsCache[name]) {
    const rows = JSON.parse(readFileSync(HERE + '/probe/match-' + name + '.json', 'utf8'));
    const names = new Map(); for (const [, m] of rows) for (const r of m.roster ?? []) names.set(r[0], r[1]);
    for (const [, m] of rows) if (m.t === 'ev') for (const e of m.e) if (e.k === 'kill') { names.set(e.by, names.get(e.by) ?? String(e.by)); names.set(e.to, names.get(e.to) ?? String(e.to)); }
    rowsCache[name] = { rows, names };
  }
  return rowsCache[name];
}
export function world(map) { worldCache[map] ??= new CollisionWorld(getMaps().find(m => m.id === map)); return worldCache[map]; }
export function posAt(rows, t, id) {
  let b; for (const [x, m] of rows) { if (m.t === 'snap') { if (x > t) break; b = m; } }
  return b?.ps.find(p => p[0] === id);
}
// Kill and shot events of a recording: [{ t (s), w (weapon id), by, to, name, victim, hs }]
export function kills(name) {
  const { rows, names } = load(name), out = [];
  for (const [t, m] of rows) if (m.t === 'ev') for (const e of m.e) if (e.k === 'kill') out.push({ t, ts: +(t / 1000).toFixed(1), w: e.w, by: e.by, to: e.to, shooter: names.get(e.by), victim: names.get(e.to), hs: !!e.hs });
  return out;
}
// v is a player id, or vPos [x, y, z] for a shot that has no victim (its end point)
export function cameraFor({ match, map, t, a: aId, v: vId, vPos, anchor = 'shooter', backs = [120, 170, 230, 290], sides = [70, -70, 120, -120], d = 3 }) {
  const { rows } = load(match), c = world(map);
  const A0 = posAt(rows, t - 200, aId), V0 = vPos ? [0, ...vPos] : posAt(rows, t - 200, vId);
  if (!A0 || !V0) throw new Error('no positions for ' + match + ' at ' + t);
  // the anchor is the player the camera stands behind: the shooter, or the victim so the fall comes at the eye
  const A = anchor === 'victim' ? V0 : A0, V = anchor === 'victim' ? A0 : V0;
  const seeFrom = (cam, p) => { const X = p[0] - cam[0], Y = p[1] - cam[1], Z = p[2] - cam[2], L = Math.hypot(X, Y, Z); return !c.trace(cam[0], cam[1], cam[2], X / L, Y / L, Z / L, L - 20); };
  const body = p => [p[1], p[2] + 45, p[3]];
  const dx = V[1] - A[1], dz = V[3] - A[3], dd = Math.hypot(dx, dz) || 1, ux = dx / dd, uz = dz / dd;
  const mid = [(A[1] + V[1]) / 2, (A[2] + V[2]) / 2 + 45, (A[3] + V[3]) / 2];
  const out = [];
  for (const back of backs) for (const s of sides) {
    const cam = [A[1] - ux * back - uz * s, A[2] + 105, A[3] - uz * back + ux * s];
    if (!cleanView(c, cam, mid, [body(A), body(V)])) continue;
    const fov = 46, look = lookRight(cam, mid);
    if (![A, V].every(p => inFrame(cam, look, fov, p))) continue;
    out.push({ back, side: s, cam, mid, dist: Math.hypot(cam[0] - A[1], cam[1] - A[2] - 45, cam[2] - A[3]), dmid: Math.hypot(cam[0] - mid[0], cam[1] - mid[1], cam[2] - mid[2]) });
  }
  return out;
}
// the frame's middle is clear: no wall, crate or pillar stands in the first 75% of the way to the action, and the eye is not in one
function cleanView(c, cam, mid, pts) {
  const seeFrom = (p) => { const X = p[0] - cam[0], Y = p[1] - cam[1], Z = p[2] - cam[2], L = Math.hypot(X, Y, Z); return !c.trace(cam[0], cam[1], cam[2], X / L, Y / L, Z / L, L - 20); };
  if (![...pts, mid].every(seeFrom)) return false;
  const D = Math.hypot(mid[0] - cam[0], mid[1] - cam[1], mid[2] - cam[2]);
  // the first solid a ray meets, by bisection; the floor (under 3 units) does not count as clutter
  const hit = (dir, max) => { if (!c.trace(cam[0], cam[1], cam[2], dir[0], dir[1], dir[2], max)) return Infinity; let lo = 0, hi = max; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (c.trace(cam[0], cam[1], cam[2], dir[0], dir[1], dir[2], m)) hi = m; else lo = m; } return cam[1] + dir[1] * hi < 3 ? Infinity : hi; };
  for (const ang of [0, 1.2, 2.4, 3.6, 4.8]) if (hit([Math.cos(ang), 0, Math.sin(ang)], 30) < 30) return false;
  const f = norm([mid[0] - cam[0], mid[1] - cam[1], mid[2] - cam[2]]), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  for (const ax of [-0.45, -0.15, 0.15, 0.45]) for (const ay of [-0.35, 0, 0.35]) {
    const dir = norm([f[0] + r[0] * ax * 0.96 + u[0] * ay * 0.58, f[1] + r[1] * ax * 0.96 + u[1] * ay * 0.58, f[2] + r[2] * ax * 0.96 + u[2] * ay * 0.58]);
    if (hit(dir, 0.75 * D) < 0.75 * D) return false;
  }
  return true;
}
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// is a point (feet at p[2]) inside the frame of this camera, with the action left of the list (x ndc under 0.5)
function inFrame(cam, look, fovV, p) {
  const f = norm([look[0] - cam[0], look[1] - cam[1], look[2] - cam[2]]), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  const th = Math.tan(fovV * Math.PI / 360), tw = th * 16 / 9;
  return [p[2], p[2] + 70].every(y => {
    const v = [p[1] - cam[0], y - cam[1], p[3] - cam[2]], z = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
    if (z <= 0) return false;
    const x = (v[0] * r[0] + v[1] * r[1] + v[2] * r[2]) / (z * tw), yy = (v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / (z * th);
    return x > -0.9 && x < 0.5 && yy > -0.85 && yy < 0.85;
  });
}
// Look point pushed right by shift x the distance to the action, so the action lands left of centre.
export function lookRight(cam, target, shift = 0.19) {
  const f = [target[0] - cam[0], target[1] - cam[1], target[2] - cam[2]], L = Math.hypot(...f), fn = f.map(v => v / L);
  // right = forward x up, with up = (0, 1, 0)
  const R = [fn[1] * 0 - fn[2] * 1, fn[2] * 0 - fn[0] * 0, fn[0] * 1 - fn[1] * 0], Rn = Math.hypot(...R);
  return target.map((v, i) => v + R[i] / Rn * shift * L);
}
export function keysFor(opts) {
  // try the shooter's side first, then the victim's, with wider sets of positions until two clear cameras turn up
  const sets = [[[120, 170, 230, 290], [70, -70, 120, -120]], [[80, 120, 170, 230, 290, 360], [0, 70, -70, 120, -120, 180, -180]]];
  let cs = [];
  for (const anchor of ['shooter', 'victim']) for (const [backs, sides] of sets) {
    if (cs.length >= 2) break;
    cs = cameraFor({ ...opts, anchor, backs: opts.backs ?? backs, sides }).filter(q => q.dist >= 120 && q.dist <= 420);
    if (cs.length < 2) cs = cameraFor({ ...opts, anchor, backs: opts.backs ?? backs, sides });
  }
  const t = opts.d ?? 3;
  if (cs.length < 2) throw new Error('not enough clear cameras for ' + opts.match + ' ' + opts.t + ' (' + cs.length + ')');
  const far = cs.reduce((p, q) => (q.dist > p.dist ? q : p));
  const near = cs.filter(q => q.side === far.side).reduce((p, q) => (q.dist < p.dist ? q : p), far);
  // the middle key sits on the other side of the action, so the eye arcs round it as well as pushing in
  const opp = cs.filter(q => q.side === -far.side && q.dist <= far.dist), want = (far.dist + near.dist) / 2;
  const arc = opp.length ? opp.reduce((p, q) => (Math.abs(q.dist - want) < Math.abs(p.dist - want) ? q : p)) : null;
  // a long duel is framed by its distance to the middle: the eye stays near the shooter and the lens narrows
  const fov = opts.fov ?? Math.min(62, Math.max(34, 2 * Math.atan(170 / far.dmid) * 180 / Math.PI));
  const key = (sec, c) => [sec, ...c.cam.map(Math.round), ...lookRight(c.cam, c.mid).map(Math.round), Math.round(fov)];
  const keys = [key(0, far)];
  if (arc) keys.push(key(t / 2, arc));
  // with one clear position only, the push is made by moving the eye a fifth of the way toward the action
  const nearC = near === far ? { ...far, cam: far.cam.map((v, i) => v + (far.mid[i] - v) * 0.22) } : near;
  keys.push(key(t, nearC));
  return { keys, info: { far: Math.round(far.dist), near: Math.round(near.dist), arc: arc ? Math.round(arc.dist) : null, dmid: Math.round(far.dmid), fov: Math.round(fov), n: cs.length } };
}
// the shot event of weapon w by player id nearest to a time (seconds) in a recording
export function shotEvent(name, sec, w, id) {
  const { rows } = load(name); let best = null;
  for (const [t, m] of rows) if (m.t === 'ev') for (const e of m.e) if (e.k === 'shot' && e.w === w && (id === undefined || e.id === id)) { if (!best || Math.abs(t - sec * 1000) < Math.abs(best.t - sec * 1000)) best = { t, e }; }
  return best;
}
// does lava lie within r units of a point (the map's own lava test, sampled on a grid)
export function lavaNear(map, p, r = 120, step = 40) {
  const m = getMaps().find(x => x.id === map);
  for (let dx = -r; dx <= r; dx += step) for (let dz = -r; dz <= r; dz += step) if (lavaAt(m, p[0] + dx, p[1], p[2] + dz)) return true;
  return false;
}

export function nearestId(name, t, id) {
  const { rows } = load(name); const A = posAt(rows, t - 200, id); if (!A) return null;
  let b; for (const [x, m] of rows) { if (m.t === 'snap') { if (x > t - 200) break; b = m; } }
  let best = null, bd = Infinity;
  for (const p of b?.ps ?? []) { if (p[0] === id) continue; const d = Math.hypot(p[1] - A[1], p[3] - A[3]); if (d < bd && d > 60) { bd = d; best = p[0]; } }
  return best;
}
