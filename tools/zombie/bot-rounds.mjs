// node tools/zombie/bot-rounds.mjs <seed> [map=base] [safe] : bot-only rounds of processo zumbi, with what happened and how many stood.
// Survivors and zombies alive every 20 s, deaths by cause and floor, and the milestones of the escape.
const { Game } = await import('../../server/src/game.ts');
const { seededRandom } = await import('../../server/test/helpers.ts');
const seed = Number(process.argv[2] ?? 1), map = process.argv[3] ?? 'base';
const g = new Game({ maxPlayers: 12, matchMs: 1_800_000, podiumMs: 5000, warmupMinPlayers: 1, modes: 'zumbi', maps: [map], botFill: 12, random: seededRandom(seed), weatherSeed: seed });
g.join('H', 0, 0, () => {}); // bots fill only while a person is in; this one never moves
const safe = process.argv[4] === 'safe'; // nobody falls ill or dies: shows whether the bots can finish the escape at all
if (safe) { g.infect = () => {}; const hurt = g.hurtByBase.bind(g); g.hurtByBase = (id, ...x) => { if (g.players.get(id)?.team !== 0) hurt(id, ...x); }; }
const { aimSkill } = await import('../../server/src/bot.ts');
const SKILL = Number(process.env.SKILL ?? NaN); // experiments: the aim of every survivor bot, and no harm from the base
if (process.env.NOHAZARD) { const hurt = g.hurtByBase.bind(g); g.hurtByBase = (id, ...x) => { if (g.players.get(id)?.team !== 0) hurt(id, ...x); }; }
let r = null, tick = 0, voids = 0; const wins = [0, 0];
const at = () => ((tick - r.start) / 60).toFixed(0);
const emit = g.emit.bind(g);
const MARK = { 'code-red': 'RED', 'heli-landed': 'land', 'heli-broke': 'BROKE', 'heli-repaired': 'fixed', 'satellite-down': 'satdown', 'satellite-restored': 'satok', 'part-taken': 'part', 'fuel-filled': 'fill', 'fuel-poured': 'pour', 'civilian-called': 'call', 'civilian-boarded': 'board', 'civilian-lost': 'lost', 'last-call': 'LAST', 'last-call-cancelled': 'cancel', escape: 'FLY' };
g.emit = (e, ...rest) => {
  if (r) {
    if (MARK[e.k]) r.ev.push(MARK[e.k] + at());
    if (e.k === 'kill') { const v = g.players.get(e.to); if (v?.team === 0) r.why[e.env ?? 'claw'] = (r.why[e.env ?? 'claw'] ?? 0) + 1; else r.zk++; }
    if (e.k === 'infection' && e.what === 'fall') { const v = g.players.get(e.id); r.falls.push(`${at()}y${v.state.y | 0}`); }
  }
  return emit(e, ...rest);
};
const hits = {}; // who the claws and the base hurt: job of the victim, moving or not
const jobOf = (id) => { const j = g.escapeDeal?.jobs.get(id); return j ? (j.answer ?? j.kind) + (j.fetch ? '+card' : '') : g.zombieObjective?.phase ?? '-'; };
const note = (why, id) => { const p = g.players.get(id); if (!p || p.team !== 0) return; const k = why + ' ' + jobOf(id) + (Math.hypot(p.state.vx, p.state.vz) < 60 ? ' still' : ' moving'); hits[k] = (hits[k] ?? 0) + 1; };
{ const infect = g.infect.bind(g); g.infect = (v, ...x) => { note('claw', v.id); return infect(v, ...x); }; const c = g.contaminate.bind(g); g.contaminate = (id) => { note('RAD', id); return c(id); }; }
// ROUNDS=n plays n whole rounds. Without it the run stops after 52 s of real time, which drops the long rounds and so skews a win rate.
const ROUNDS = Number(process.env.ROUNDS ?? 0);
const t0 = performance.now();
let last = '';
for (; (ROUNDS ? wins[0] + wins[1] + voids < ROUNDS : performance.now() - t0 < 52_000) && tick < 60 * 1800; tick++) {
  if (safe) for (const p of g.players.values()) if (p.team === 0 && p.alive) { p.state.health = 100; if (!['calm', 'pause'].includes(g.zombieObjective?.phase)) { p.state.coughing = false; g.infections.delete(p.id); } }
  if (SKILL >= 0) for (const p of g.players.values()) if (p.brain) p.brain.aim = aimSkill(p.team === 0 ? SKILL : 0.5);
  g.update();
  const ph = g.elimination.kind === 'playing' ? g.zombieObjective.phase : g.elimination.kind;
  if (ph === 'survive' && !r) r = { start: tick, ev: [], alive: [], why: {}, falls: [], zk: 0 };
  if (r && ph !== last) r.ev.push(`[${ph}${at()}]`);
  if (r && (tick - r.start) % 1200 === 0) { const l = [...g.players.values()].filter((p) => p.alive); r.alive.push(`${l.filter((p) => p.team === 0).length}/${l.filter((p) => p.team === 1).length}`); }
  if (r && ph === 'pause') { const w = g.elimination.winner; if (w === null) voids++; else wins[w]++; if (process.env.JSONL) console.log('JSON ' + JSON.stringify({ seed, winner: w, seconds: Number(at()), alive: r.alive, ev: r.ev, falls: r.falls.length, why: r.why, zombiesKilled: r.zk })); console.log(`s${seed} ${w === 0 ? 'SURVIVORS' : 'zombies'} ${at()}s alive ${r.alive.join(' ')} | ${r.ev.join(' ')} | falls ${r.falls.join(' ')} | ${JSON.stringify(r.why)} zombies killed ${r.zk}`); r = null; }
  last = ph;
}
if (r) {
  console.log(`s${seed} unfinished ${at()}s | ${r.ev.join(' ')}`);
  for (const p of g.players.values()) if (p.team === 0 && p.alive) console.log('  ', p.id, p.brain ? 'bot' : 'idle', [p.state.x | 0, p.state.y | 0, p.state.z | 0].join(','), JSON.stringify(g.escapeDeal?.jobs.get(p.id) ?? null).slice(0, 220));
}
console.log(`s${seed} ${map} survivors ${wins[0]} zombies ${wins[1]} in ${(tick / 60).toFixed(0)}s`);

if (process.env.HITS) console.log('hits', JSON.stringify(hits));
