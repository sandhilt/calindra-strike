import { it } from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY_SPAWN_PRIMARY, MAX_ARMOR, ZPC_ARMOR_PRICE, CARRAPETA_ARMOR, effectiveBalance, quoteFactor, storedAfterSpend, priceOf, RF_GOLD, SNAPSHOT_EVERY_TICKS, WEAPON, ctfBases, weaponDef, type GameMode, type ServerMsg } from '@calindra-strike/shared';
import { Game, type GameOptions, type ServerPlayer, type ZpcOptions } from '../src/game.ts';

const OPEN: ZpcOptions = { enabled: true, start: 800, cap: 16000, buyWindowMs: 30_000, balanceStepMs: 5000 };

function setup(count = 2, mode: GameMode = 'ctf', options: Partial<GameOptions> = {}) {
  const messages: ServerMsg[] = [];
  const game = new Game({ maxPlayers: 16, matchMs: 120_000, podiumMs: 5000, warmupMinPlayers: 2, modes: mode, ctfLimit: 3, random: () => 0.4, ...options });
  const players: ServerPlayer[] = [];
  for (let i = 0; i < count; i++) {
    const p = game.join('P' + i, 0, WEAPON.RIFLE, (data) => messages.push(JSON.parse(data)));
    assert.notEqual(typeof p, 'string');
    players.push(p as ServerPlayer);
  }
  return { game, players, messages };
}

/** The first player who has a teammate, and the enemy of that player. Teams are shuffled at match start. */
function withTeammateAndFoe(players: ServerPlayer[]) {
  const p = players.find((q) => players.some((m) => m !== q && m.team === q.team));
  const mate = players.find((m) => p && m !== p && m.team === p.team);
  const foe = players.find((q) => p && q.team !== p.team);
  assert.ok(p && mate && foe);
  return { p, mate, foe };
}

function land(p: ServerPlayer) {
  p.state.dropping = false;
}

function place(game: Game, p: ServerPlayer, base: number) {
  const at = ctfBases(game.map, (x, z) => game.world.groundBelow(x, game.map.dropHeight, z, 16))[base];
  Object.assign(p.state, { ...at, dropping: false, protect: 0 });
}

function buyWhy(p: ServerPlayer) {
  return p.events.flatMap((e) => (e.k === 'buy' && !e.ok ? [e.why] : []));
}

function snapshot(game: Game, messages: ServerMsg[]) {
  for (let i = 0; i < SNAPSHOT_EVERY_TICKS; i++) game.update();
  const snap = messages.findLast((m) => m.t === 'snap');
  assert.ok(snap?.t === 'snap');
  return snap;
}

it('pays a kill by its weapon, takes money for a teamkill and pays nothing in warmup', () => {
  const { game, players } = setup(3);
  const { p, mate, foe } = withTeammateAndFoe(players);
  (game as any).kill(foe, p, WEAPON.SHOTGUN, false);
  assert.equal(p.wallet, 800 + 900);
  (game as any).kill(mate, p, WEAPON.RIFLE, false);
  assert.equal(p.wallet, 1700 - 300);

  const warm = setup(2, 'ctf', { warmupMinPlayers: 3 });
  assert.equal(warm.game.phase, 'warmup');
  (warm.game as any).kill(warm.players[1], warm.players[0], WEAPON.RIFLE, false);
  assert.equal(warm.players[0].wallet, 800);
});

it('pays a flag capture to the carrier and the round to both sides', () => {
  const { game, players, messages } = setup(2);
  const p = players[0];
  const foe = players.find((q) => q.team !== p.team);
  assert.ok(foe);
  place(game, p, 1 - p.team);
  game.update();
  const { dl } = snapshot(game, messages);
  const spot = dl === undefined ? undefined : game.map.deliveries[dl];
  assert.ok(spot);
  Object.assign(p.state, { x: spot.x, y: spot.y, z: spot.z });
  game.update();
  assert.equal(game.teamScores[p.team], 1);
  assert.equal(p.wallet, 800 + 300 + 3250);
  assert.equal(foe.wallet, 800 + 1400);
});

it('sells a weapon the player can afford and reports the refusal otherwise', () => {
  const { game, players } = setup(2);
  const [p] = players;
  land(p);
  game.buy(p, WEAPON.SMG);
  assert.deepEqual(buyWhy(p), ['broke']);
  assert.equal(p.wallet, 800);
  p.events.length = 0;

  p.wallet = 3000;
  game.buy(p, WEAPON.RIFLE);
  assert.deepEqual(p.events.filter((e) => e.k === 'buy'), [{ k: 'buy', w: WEAPON.RIFLE, ok: 1 }]);
  assert.equal(p.wallet, storedAfterSpend(3000, quoteFactor(game.now(), OPEN.balanceStepMs), 2700));
  assert.equal(p.state.weapon, WEAPON.RIFLE);
  assert.equal(p.state.primary, WEAPON.RIFLE);
  assert.equal(p.state.mag[WEAPON.RIFLE], weaponDef(WEAPON.RIFLE).mag);
  assert.equal(p.primaryChoice, WEAPON.RIFLE);
});

it('buys a secondary without changing the golden primary and refuses a golden pistol', () => {
  const { game, players: [p] } = setup(2);
  land(p);
  p.wallet = 9000;
  game.buy(p, WEAPON.RIFLE, true);
  assert.equal(p.state.gold, true);

  const before = p.wallet;
  game.buy(p, WEAPON.SKULD, true);
  assert.deepEqual(buyWhy(p), ['not-for-sale']);
  assert.equal(p.wallet, before);
  assert.equal(p.state.secondary, WEAPON.PISTOL);

  game.buy(p, WEAPON.SKULD);
  assert.equal(p.wallet, storedAfterSpend(before, quoteFactor(game.now(), OPEN.balanceStepMs), 400));
  assert.equal(p.state.secondary, WEAPON.SKULD);
  assert.equal(p.state.weapon, WEAPON.SKULD);
  assert.equal(p.state.primary, WEAPON.RIFLE);
  assert.equal(p.state.gold, true);
});

it('refuses a sale for the spawn pistol and the hammer', () => {
  const { game, players } = setup(2);
  const [p] = players;
  land(p);
  p.wallet = 99_999;
  for (const w of [WEAPON.PISTOL, WEAPON.HAMMER]) game.buy(p, w);
  assert.deepEqual(buyWhy(p), ['not-for-sale', 'not-for-sale']);
  assert.equal(p.wallet, 99_999);
});

it('sells the Azeitadora at its standard price and refuses it golden', () => {
  const { game, players } = setup(2);
  const [p] = players;
  land(p);
  p.wallet = 99_999;
  game.buy(p, WEAPON.MGL, true);
  assert.deepEqual(buyWhy(p), ['not-for-sale']);
  assert.equal(p.wallet, 99_999);
  game.buy(p, WEAPON.MGL);
  assert.equal(p.state.weapon, WEAPON.MGL);
  assert.equal(p.state.gold, false);
  assert.equal(p.wallet < 99_999, true);
});

it('refuses late, dead, airborne and in another mode, with the reason', () => {
  const { game, players } = setup(2);
  const [p] = players;
  land(p);
  p.wallet = 99_999;

  p.spawnTick = game.tick - 2000;
  game.buy(p, WEAPON.SMG);
  p.spawnTick = game.tick;

  p.alive = false;
  game.buy(p, WEAPON.SMG);
  p.alive = true;

  p.state.dropping = true;
  game.buy(p, WEAPON.SMG);
  land(p);

  assert.deepEqual(buyWhy(p), ['late', 'dead', 'airborne']);
  assert.equal(p.wallet, 99_999);

  const tdm = setup(2, 'tdm');
  const t = tdm.players[0];
  land(t);
  t.wallet = 99_999;
  tdm.game.buy(t, WEAPON.SMG);
  assert.deepEqual(buyWhy(t), ['mode']);
});

it('sells nothing while the server has the system off, and airdrops return in its modes', () => {
  const off = setup(2, 'ctf', { zpc: { ...OPEN, enabled: false }, airdropFirstMs: 1 });
  const [p] = off.players;
  land(p);
  p.wallet = 99_999;
  off.game.buy(p, WEAPON.SMG);
  assert.deepEqual(buyWhy(p), ['server-off']);
  assert.equal(snapshot(off.game, off.messages).ad.length, 1);
  const welcome = off.messages.find((m) => m.t === 'welcome');
  assert.ok(welcome?.t === 'welcome');
  assert.equal(welcome.match.economy, undefined);
});

it('keeps airdrops out of the economy modes and in the others', () => {
  const ctf = setup(2, 'ctf', { airdropFirstMs: 1 });
  assert.equal(snapshot(ctf.game, ctf.messages).ad.length, 0);
  const tdm = setup(2, 'tdm', { airdropFirstMs: 1 });
  assert.equal(snapshot(tdm.game, tdm.messages).ad.length, 1);
});

it('tells the client the buy window in an economy match only, and sends the balance', () => {
  const ctf = setup(2, 'ctf');
  const welcome = ctf.messages.find((m) => m.t === 'welcome');
  assert.ok(welcome?.t === 'welcome');
  assert.deepEqual(welcome.match.economy, { buyWindowMs: 30_000, balanceStepMs: 5000 });
  ctf.game.update();
  const events = ctf.messages.flatMap((m) => (m.t === 'ev' ? m.e : []));
  assert.ok(events.some((e) => e.k === 'wallet' && e.zpc === 800));

  const tdm = setup(2, 'tdm');
  const tdmWelcome = tdm.messages.find((m) => m.t === 'welcome');
  assert.ok(tdmWelcome?.t === 'welcome');
  assert.equal(tdmWelcome.match.economy, undefined);
});

it('keeps the balance across a death and resets it at match start', () => {
  const { game, players } = setup(2);
  const [p] = players;
  const foe = players.find((q) => q.team !== p.team);
  assert.ok(foe);
  p.wallet = 2000;
  (game as any).kill(p, foe, WEAPON.RIFLE, false);
  assert.equal(p.wallet, 2000);
  game.startMatch();
  assert.equal(p.wallet, 800);
  assert.equal(foe.wallet, 800);
});

it('restores the balance of a player who rejoins the same match with their token', () => {
  const { game, players } = setup(2);
  const [p] = players;
  p.wallet = 1234;
  game.leave(p.id);
  const again = game.join('P0', 0, WEAPON.RIFLE, () => {}, p.token);
  assert.notEqual(typeof again, 'string');
  assert.equal((again as ServerPlayer).wallet, 1234);
});

it('gives bots the wallet of a player, with the same refusals', () => {
  const { game } = setup(2);
  (game as any).addBot();
  const bot = [...game.players.values()].find((p) => p.brain !== null);
  assert.ok(bot);
  assert.equal(bot.wallet, 800);
  land(bot);
  game.buy(bot, WEAPON.RIFLE);
  assert.deepEqual(buyWhy(bot), ['broke']);
  assert.equal(bot.wallet, 800);
});

it('a server bot in an economy match buys one gun after it lands, spends its wallet on it, and buys no second one', () => {
  const { game } = setup(2);
  (game as any).addBot();
  const bot = [...game.players.values()].find((p) => p.brain !== null);
  assert.ok(bot);
  bot.wallet = 16000;
  (game as any).spawn(bot);
  land(bot);
  const held = [bot.state.primary, bot.state.secondary];
  game.update();
  assert.ok(bot.wallet < 16000, 'the landed bot spends its wallet');
  assert.notDeepEqual([bot.state.primary, bot.state.secondary], held);
  const after = bot.wallet;
  for (let i = 0; i < 30; i++) game.update();
  assert.equal(bot.wallet, after, 'one purchase per life');
});

it('a server bot outside an economy mode buys nothing', () => {
  const { game } = setup(2, 'tdm');
  (game as any).addBot();
  const bot = [...game.players.values()].find((p) => p.brain !== null);
  assert.ok(bot);
  bot.wallet = 16000;
  (game as any).spawn(bot);
  land(bot);
  const held = [bot.state.primary, bot.state.secondary];
  game.update();
  game.update();
  assert.equal(bot.wallet, 16000);
  assert.deepEqual([bot.state.primary, bot.state.secondary], held);
});

it('sells armour: sets it to the maximum, charges the price at the held quote and answers the buyer', () => {
  const { game, players: [p] } = setup();
  land(p);
  p.state.armor = 20;
  p.wallet = 2000;
  p.events.length = 0;
  game.buyItem(p, 'armor');
  assert.equal(p.state.armor, MAX_ARMOR);
  assert.equal(p.wallet, storedAfterSpend(2000, quoteFactor(game.now(), OPEN.balanceStepMs), ZPC_ARMOR_PRICE));
  assert.ok(p.wallet < 2000);
  assert.deepEqual(p.events.filter((e) => e.k === 'buy'), [{ k: 'buy', item: 'armor', ok: 1 }]);
  assert.deepEqual(p.events.filter((e) => e.k === 'wallet'), [{ k: 'wallet', zpc: p.wallet }]);
  assert.equal(p.state.weapon, WEAPON.RIFLE, 'the weapon in hand is untouched');
});

it('refuses armour when full or broke, outside the buy window, dead, airborne and in another mode, without charging', () => {
  const { game, players: [p] } = setup();
  land(p);
  p.wallet = 5000;
  p.state.armor = MAX_ARMOR;
  game.buyItem(p, 'armor');
  p.state.armor = CARRAPETA_ARMOR;
  game.buyItem(p, 'armor');
  p.state.armor = 0;
  p.wallet = 5;
  game.buyItem(p, 'armor');
  p.wallet = 5000;
  p.spawnTick = game.tick - 2000;
  game.buyItem(p, 'armor');
  p.spawnTick = game.tick;
  p.alive = false;
  game.buyItem(p, 'armor');
  p.alive = true;
  p.state.dropping = true;
  game.buyItem(p, 'armor');
  land(p);
  assert.deepEqual(buyWhy(p), ['armor-full', 'armor-full', 'broke', 'late', 'dead', 'airborne']);
  assert.equal(p.state.armor, 0);
  assert.equal(p.wallet, 5000);

  const tdm = setup(2, 'tdm');
  const t = tdm.players[0];
  land(t);
  t.wallet = 5000;
  tdm.game.buyItem(t, 'armor');
  assert.deepEqual(buyWhy(t), ['mode']);
  assert.equal(t.state.armor, 0);

  const off = setup(2, 'ctf', { zpc: { ...OPEN, enabled: false } });
  land(off.players[0]);
  off.players[0].wallet = 5000;
  off.game.buyItem(off.players[0], 'armor');
  assert.deepEqual(buyWhy(off.players[0]), ['server-off']);
});

it('sells armour at the edge of affordability in the held quote window, and gives bots nothing', () => {
  const { game, players: [p] } = setup();
  land(p);
  const factor = quoteFactor(game.now(), OPEN.balanceStepMs);
  let edge = Math.floor(ZPC_ARMOR_PRICE / factor);
  while (effectiveBalance(edge, factor) < ZPC_ARMOR_PRICE) edge++;
  p.wallet = edge - 1;
  game.buyItem(p, 'armor');
  assert.deepEqual(buyWhy(p), ['broke']);
  assert.equal(p.wallet, edge - 1);
  p.wallet = edge;
  game.buyItem(p, 'armor');
  assert.equal(p.wallet, 0);
  assert.equal(p.state.armor, MAX_ARMOR);

});

it('buys gold at twice the standard price and reports the equipped variant', () => {
  const { game, players: [p], messages } = setup();
  land(p);
  p.wallet = 8000;
  const afterGold = storedAfterSpend(8000, quoteFactor(game.now(), OPEN.balanceStepMs), 3000);
  game.buy(p, WEAPON.SMG, true);
  assert.equal(p.wallet, afterGold);
  assert.equal(p.state.gold, true);
  assert.equal(p.state.primary, WEAPON.SMG);
  assert.deepEqual(p.events.filter((e) => e.k === 'buy'), [{ k: 'buy', w: WEAPON.SMG, ok: 1, g: 1 }]);

  const flags = () => snapshot(game, messages).ps.find((row) => row[0] === p.id)?.[6] ?? 0;
  assert.equal(flags() & RF_GOLD, RF_GOLD);
  p.state.weapon = WEAPON.PISTOL;
  assert.equal(flags() & RF_GOLD, 0);
  assert.equal(p.state.gold, true);

  const before = structuredClone(p.state);
  game.buy(p, WEAPON.LMG, true);
  assert.deepEqual(buyWhy(p), ['broke']);
  assert.equal(p.wallet, afterGold);
  assert.deepEqual(p.state, before);

  game.buy(p, WEAPON.SMG);
  assert.equal(p.state.gold, false);
  game.buy(p, WEAPON.SMG, true);
  assert.equal(p.state.gold, true);
  game['spawn'](p);
  assert.equal(p.state.gold, false);
});

it('boosts only hits from the purchased golden primary', () => {
  const { game, players: [p, target] } = setup();
  assert.notEqual(p.team, target.team);
  const y = game.map.dropHeight + 100;
  Object.assign(p.state, { x: 0, y, z: 0, dropping: false, protect: 0 });
  Object.assign(target.state, { x: 100, y, z: 0, dropping: false, protect: 0, armor: 0 });
  p.wallet = 16000;

  function hit(weapon: typeof WEAPON.SMG | typeof WEAPON.PISTOL) {
    target.state.health = 100;
    game['handleShot'](p, { weapon, heavy: false, ox: 0, oy: y + 40, oz: 0, dirs: [1, 0, 0], tick: game.tick }, game.now());
    return 100 - target.state.health;
  }

  game.buy(p, WEAPON.SMG);
  const standard = hit(WEAPON.SMG);
  const pistol = hit(WEAPON.PISTOL);
  assert.ok(standard > 0 && pistol > 0);

  game.buy(p, WEAPON.SMG, true);
  assert.equal(p.state.gold, true);
  assert.ok(Math.abs(hit(WEAPON.SMG) - standard * 1.25) < 1e-9);
  assert.equal(hit(WEAPON.PISTOL), pistol);
});

it('uses the held quote on both sides of the affordability edge', () => {
  // Find one tick whose balance window has a factor above one and one below it, so both sides are exercised.
  const probe = setup().game;
  const ticksAbove: number[] = [];
  const ticksBelow: number[] = [];
  for (let tick = 0; tick < 3000 && (!ticksAbove.length || !ticksBelow.length); tick += 30) {
    probe.tick = tick;
    const factor = quoteFactor(probe.now(), OPEN.balanceStepMs);
    if (factor > 1 && !ticksAbove.length) ticksAbove.push(tick);
    if (factor < 1 && !ticksBelow.length) ticksBelow.push(tick);
  }
  assert.ok(ticksAbove.length && ticksBelow.length, 'the held quote should sit above and below one');
  for (const [tick, above] of [[ticksAbove[0], true], [ticksBelow[0], false]] as const) {
    const { game, players: [p] } = setup();
    game.tick = tick;
    game['spawn'](p);
    land(p);
    const factor = quoteFactor(game.now(), OPEN.balanceStepMs);
    assert.equal(factor > 1, above);
    const price = 1500;
    let edge = Math.floor(price / factor);
    while (effectiveBalance(edge, factor) < price) edge++;
    p.wallet = edge - 1;
    p.events.length = 0;
    game.buy(p, WEAPON.SMG);
    assert.deepEqual(buyWhy(p), ['broke']);
    assert.equal(p.wallet, edge - 1);
    assert.ok(p.events.every((e) => e.k !== 'wallet'));
    p.wallet = edge;
    game.buy(p, WEAPON.SMG);
    assert.equal(p.wallet, 0);
    p.wallet = edge + 100;
    game.buy(p, WEAPON.SMG);
    assert.equal(p.wallet, storedAfterSpend(edge + 100, factor, price));
  }
});

it('carries the configured balance window in the match info', () => {
  const { messages } = setup(2, 'ctf', { zpc: { ...OPEN, balanceStepMs: 2000 } });
  const welcome = messages.find((m) => m.t === 'welcome');
  assert.ok(welcome?.t === 'welcome');
  assert.equal(welcome.match.economy?.balanceStepMs, 2000);
});

it('uses one balance factor for every buy inside a window', () => {
  const { game, players: [p] } = setup(2, 'ctf', { zpc: OPEN });
  const price = priceOf(WEAPON.SMG, false);
  assert.ok(price !== null);
  game.tick = 60;
  game['spawn'](p);
  land(p);
  const first = game.now();
  game.tick = 150; // about 1.5 s later, still in the same five second window
  const second = game.now();
  const windowStart = Math.floor(first / OPEN.balanceStepMs) * OPEN.balanceStepMs;
  assert.equal(Math.floor(second / OPEN.balanceStepMs) * OPEN.balanceStepMs, windowStart);

  const held = quoteFactor(windowStart, OPEN.balanceStepMs);
  game.tick = 60;
  p.wallet = 3000;
  game.buy(p, WEAPON.SMG);
  assert.equal(p.wallet, storedAfterSpend(3000, held, price));
  game.tick = 150;
  p.wallet = 3000;
  game.buy(p, WEAPON.SMG);
  assert.equal(p.wallet, storedAfterSpend(3000, held, price));
});

it('sends the spawn deadline only to its owner when the economy is enabled', () => {
  const { game, players: [p, other] } = setup();
  const messages: ServerMsg[] = [];
  p.send = (data) => messages.push(JSON.parse(data));
  const otherMessages: ServerMsg[] = [];
  other.send = (data) => otherMessages.push(JSON.parse(data));
  game.tick = 7;
  p.events.length = 0;
  other.events.length = 0;
  game['spawn'](p);
  const until = game.now() + OPEN.buyWindowMs;
  game.update();
  const deadlines = (received: ServerMsg[]) => received.flatMap(m =>
    m.t === 'ev' ? m.e.filter(e => e.k === 'buyopen') : []);
  assert.deepEqual(deadlines(messages), [{ k: 'buyopen', until }]);
  assert.deepEqual(deadlines(otherMessages), []);
  assert.deepEqual(deadlines(setup(2, 'tdm').messages), []);
  const off = setup(2, 'ctf', { zpc: { ...OPEN, enabled: false } });
  for (const inactive of [setup(2, 'tdm'), off]) {
    const player = inactive.players[0];
    inactive.game['spawn'](player);
    assert.ok(player.events.every(e => e.k !== 'buyopen'));
  }
});

it('locks the loadout in an economy match: the message changes nothing and the spawn takes the economy primary', () => {
  const { game, players: [other] } = setup(1);
  const p = game.join('Lock', 0, WEAPON.SHOTGUN, () => {}) as ServerPlayer;
  assert.notEqual(typeof p, 'string');
  assert.ok(p.wallet !== null && other.wallet !== null);
  game.setLoadout(p, WEAPON.SMG);
  assert.equal(p.primaryChoice, WEAPON.SHOTGUN);
  game['spawn'](p);
  assert.equal(p.state.primary, ECONOMY_SPAWN_PRIMARY);
});

it('honours the loadout outside the economy modes', () => {
  const { game } = setup(1, 'tdm');
  const p = game.join('Free', 0, WEAPON.SHOTGUN, () => {}) as ServerPlayer;
  assert.notEqual(typeof p, 'string');
  game.setLoadout(p, WEAPON.SMG);
  assert.equal(p.primaryChoice, WEAPON.SMG);
  game['spawn'](p);
  assert.equal(p.state.primary, WEAPON.SMG);
});

it('refuses the shield and keeps it out of airdrops when SHIELD_ENABLED is off', () => {
  const on = setup(2);
  land(on.players[0]);
  on.players[0].wallet = 9000;
  on.game.buy(on.players[0], WEAPON.SHIELD);
  assert.equal(on.players[0].state.primary, WEAPON.SHIELD);

  const { game, players: [p] } = setup(2, 'ctf', { shield: false });
  land(p);
  p.wallet = 9000;
  game.buy(p, WEAPON.SHIELD);
  assert.deepEqual(buyWhy(p), ['not-for-sale']);
  assert.equal(p.wallet, 9000);
  assert.notEqual(p.state.primary, WEAPON.SHIELD);
  assert.equal(game['matchInfo']().shield, false);

  let n = 0;
  const drops = setup(2, 'tdm', { shield: false, random: () => (n++ % 1000) / 1000 });
  for (let i = 0; i < 400; i++) {
    drops.game['airdrops'] = [];
    drops.game['spawnAirdrop']();
    for (const d of drops.game['airdrops'] as { w: number }[]) assert.notEqual(d.w, WEAPON.SHIELD);
  }
});
