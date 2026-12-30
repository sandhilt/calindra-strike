// node retomada/tarefas/bot-trace.mjs <seed> [everySeconds=10] [safe] : the first round of the base, one line per survivor bot every few seconds: place, job, goal, cards, errand.
const { Game } = await import('../../server/src/game.ts');
const { jobKeyOf } = await import('../../server/src/bot-escape.ts');
const { seededRandom } = await import('../../server/test/helpers.ts');
const seed = Number(process.argv[2] ?? 1), every = Number(process.argv[3] ?? 10) * 60, safe = process.argv[4] === 'safe';
const g = new Game({ maxPlayers: 12, matchMs: 1_800_000, podiumMs: 5000, warmupMinPlayers: 1, modes: 'zumbi', maps: ['base'], botFill: 12, random: seededRandom(seed) });
g.join('H', 0, 0, () => {});
if (safe) { g.infect = () => {}; const hurt = g.hurtByBase.bind(g); g.hurtByBase = (id, ...x) => { if (g.players.get(id)?.team !== 0) hurt(id, ...x); }; }
const xyz = (v) => (v ? [v.x | 0, v.y | 0, v.z | 0].join(',') : '-');
const emit = g.emit.bind(g);
let start = null, tick = 0;
g.emit = (e, ...rest) => { if (start !== null && /civilian|fuel|heli-(landed|broke|repaired|explo)|satellite-(down|rest)|part-|can-|last-call|escape|denied|refused/.test(e.k)) console.log('   ', ((tick - start) / 60).toFixed(0), JSON.stringify(e)); return emit(e, ...rest); };
let solids = '';
const t0 = performance.now();
for (; performance.now() - t0 < 60_000; tick++) {
  if (safe) for (const p of g.players.values()) if (p.team === 0 && p.alive) { p.state.health = 100; if (!['calm', 'pause'].includes(g.zombieObjective?.phase)) { p.state.coughing = false; g.infections.delete(p.id); } }
  g.update();
  const ph = g.elimination.kind === 'playing' ? g.zombieObjective.phase : g.elimination.kind;
  if (ph === 'survive' && start === null) { const order = g.base.order.bind(g.base); g.base.order = (p, o) => { const r = order(p, o); if (r.length && r[0].why !== 'busy') console.log('    order', p.id, o, JSON.stringify(r)); return r; }; start = tick; const b = g.base; console.log('cards', b.cardsOnFloor().map((c) => c.card + ' ' + xyz(c.at)).join(' | ')); }
  if (start !== null && ph === 'pause') { console.log('END', g.elimination.winner, ((tick - start) / 60).toFixed(0)); break; }
  if (start !== null && JSON.stringify(g.escape.solids()) !== solids) console.log('    solids', solids = JSON.stringify(g.escape.solids()));
  if (start !== null && (tick - start) % every === 0) {
    let h = null; try { h = g.hazard?.snapshot?.(tick); } catch {}
    console.log('t' + (tick - start) / 60, ph, 'civ', g.escape.state.civilians.civilians.map((c) => c.id + c.status[0] + (c.guide ?? '') + '@' + xyz(c.at)).join(' '), 'fuel', g.escape.state.supplies.percent, g.escape.state.helicopter.phase, g.base.powered ? '' : 'BLACKOUT', 'op', JSON.stringify(g.zombieObjective.hold ?? '-'), 'floor', g.base.cardsOnFloor().map((c) => c.card).join());
    for (const p of g.players.values()) if (p.team === 0 && p.alive && p.brain) {
      const b = p.brain, j = g.escapeDeal.jobs.get(p.id);
      console.log('  ', p.id, xyz(p.state), j ? jobKeyOf(j) : '-', 'goal', xyz(b.goal), 'path', b.path.length - b.pathIdx, 'err', b.errand ? b.errand.card : '-', 'held', g.base.held(p.id).join() || '-', 'cab', b.cabWait === null ? '-' : ((tick - b.cabWait) / 60).toFixed(0), b.stairsOnlyUntil > g.tick ? 'STAIRS' : '');
    }
  }
}
