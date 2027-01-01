import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WEATHER_VOLUME_MAX_DEFAULT } from '@calindra-strike/shared';
import { loadConfig, mapList, modeList } from '../src/config.ts';
import { Game } from '../src/game.ts';

const originalEnv = new Map<string, string | undefined>();

function stubEnv(name: string, value: string) {
  if (!originalEnv.has(name)) originalEnv.set(name, process.env[name]);
  process.env[name] = value;
}

afterEach(() => {
  for (const [name, value] of originalEnv) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  originalEnv.clear();
});

const base = { maxPlayers: 24, matchMs: 300_000, podiumMs: 5000, warmupMinPlayers: 2 };

describe('map and mode selection', () => {
  it('plays every compatible map and mode by default', () => {
    stubEnv('GAME_MODES', '');
    stubEnv('GAME_MODE', '');
    stubEnv('GAME_MAPS', '');
    const cfg = loadConfig();
    assert.deepEqual(cfg.modes, ['tdm', 'ffa', 'ctf', 'defuse', 'almoco', 'carrapeta', 'lms', 'gincana', 'zumbi']);
    const game = new Game({ ...base, modes: cfg.modes, maps: cfg.maps });
    assert.equal(game.combos.length, 46); // 6 maps x 7 modes, plus lunch and zombies on two maps each
    assert.deepEqual(game.combos.filter((combo) => combo.map === 6), [{ map: 6, mode: 'zumbi' }]);
    assert.deepEqual(new Set(game.combos.map((combo) => combo.mode)), new Set(['tdm', 'ffa', 'ctf', 'defuse', 'almoco', 'carrapeta', 'lms', 'gincana', 'zumbi']));
    assert.deepEqual(cfg.maps, []);
  });

  it('accepts any list of modes and maps', () => {
    assert.deepEqual(modeList('ffa, tdm', undefined), ['ffa', 'tdm']);
    assert.deepEqual(modeList(undefined, 'mixed'), ['tdm', 'ffa']); // older single setting still works
    assert.deepEqual(modeList(undefined, 'ffa'), ['ffa']);
    assert.deepEqual(modeList('all', undefined), ['tdm', 'ffa', 'ctf', 'defuse', 'almoco', 'carrapeta', 'lms', 'gincana', 'zumbi']);
    assert.deepEqual(mapList('escritorio'), ['escritorio']);
    assert.deepEqual(mapList('forja,escritorio,forja'), ['forja', 'escritorio']);
    assert.throws(() => modeList('tdm,zombies', undefined), /Invalid game mode: zombies/);
    assert.throws(() => mapList('dust2'), /Invalid map: dust2/);
  });

  it('rotates through exactly the chosen combinations, changing map every match', () => {
    const game = new Game({ ...base, modes: ['tdm', 'ffa'], maps: ['forja', 'escritorio'] });
    assert.deepEqual(game.combos.map((c) => `${c.mode}@${c.map}`), ['tdm@0', 'ffa@1', 'ffa@0', 'tdm@1']);
    const only = new Game({ ...base, modes: ['ffa'], maps: ['escritorio'] });
    assert.deepEqual(only.combos, [{ map: 1, mode: 'ffa' }]);
    assert.equal(only.map.id, 'escritorio');
    assert.equal(only.mode, 'ffa');
  });

  it('only offers configured combinations in the end-of-match vote', () => {
    const game = new Game({ ...base, modes: ['tdm', 'ffa'], maps: ['forja', 'escritorio'], random: () => 0.5 });
    game.join('A', 0, 2, () => {});
    game.join('B', 0, 2, () => {});
    (game as any).phaseEnds = game.now();
    game.update();
    const options = (game as any).voteOptions as { map: number; mode: string }[];
    assert.equal(options.length, 3);
    assert.equal(options.every((o) => o.mode === 'tdm' || o.mode === 'ffa'), true);
  });

  it('rejects unknown maps', () => {
    assert.throws(() => new Game({ ...base, maps: ['dust2'] }), /Unknown map: dust2/);
  });
});

it('configures the capture limit within 0..50', () => {
  stubEnv('CTF_CAPTURE_LIMIT', '');
  assert.equal(loadConfig().ctfLimit, 3);
  for (const value of [0, 3, 50]) {
    stubEnv('CTF_CAPTURE_LIMIT', String(value));
    assert.equal(loadConfig().ctfLimit, value);
  }
  for (const value of ['-1', '51', 'abc']) {
    stubEnv('CTF_CAPTURE_LIMIT', value);
    assert.throws(() => loadConfig(), /CTF_CAPTURE_LIMIT/);
  }
});

it('runs the buy menu by default and lets the operator switch it off, retime it or change the wallet', () => {
  for (const name of ['ZPC_ENABLED', 'ZPC_START', 'ZPC_CAP', 'ZPC_BUY_WINDOW_SECONDS', 'ZPC_BALANCE_SECONDS']) stubEnv(name, '');
  assert.deepEqual(loadConfig().zpc, { enabled: true, start: 800, cap: 16000, buyWindowMs: 30_000, balanceStepMs: 5000 });
  stubEnv('ZPC_ENABLED', '0');
  assert.equal(loadConfig().zpc.enabled, false);
  stubEnv('ZPC_ENABLED', 'yes');
  assert.throws(() => loadConfig(), /ZPC_ENABLED/);
  stubEnv('ZPC_ENABLED', '1');
  stubEnv('ZPC_BUY_WINDOW_SECONDS', '45');
  assert.equal(loadConfig().zpc.buyWindowMs, 45_000);
  stubEnv('ZPC_BUY_WINDOW_SECONDS', '0');
  assert.throws(() => loadConfig(), /ZPC_BUY_WINDOW_SECONDS/);
  stubEnv('ZPC_BUY_WINDOW_SECONDS', '');
  stubEnv('ZPC_BALANCE_SECONDS', '2');
  assert.equal(loadConfig().zpc.balanceStepMs, 2000);
  for (const bad of ['0', '61', '2.5', 'soon']) {
    stubEnv('ZPC_BALANCE_SECONDS', bad);
    assert.throws(() => loadConfig(), /ZPC_BALANCE_SECONDS/);
  }
  stubEnv('ZPC_BALANCE_SECONDS', '60');
  assert.equal(loadConfig().zpc.balanceStepMs, 60_000);
  stubEnv('ZPC_BALANCE_SECONDS', '');
  stubEnv('ZPC_START', '2000');
  assert.equal(loadConfig().zpc.start, 2000);
  stubEnv('ZPC_CAP', '1500');
  assert.throws(() => loadConfig(), /ZPC_START: 2000 is above ZPC_CAP \(1500\)/);
  stubEnv('ZPC_START', '');
  stubEnv('ZPC_CAP', '');
});

it('lets guns jam by default, and 0 turns it off', () => {
  stubEnv('WEAPON_JAM', '');
  assert.equal(loadConfig().weaponJam, true);
  stubEnv('WEAPON_JAM', '1');
  assert.equal(loadConfig().weaponJam, true);
  for (const value of ['0', 'false']) {
    stubEnv('WEAPON_JAM', value);
    assert.equal(loadConfig().weaponJam, false);
  }
  stubEnv('WEAPON_JAM', 'sometimes');
  assert.throws(() => loadConfig(), /WEAPON_JAM/);
});

it('keeps the shield on by default, and SHIELD_ENABLED=0 takes it out', () => {
  stubEnv('SHIELD_ENABLED', '');
  assert.equal(loadConfig().shield, true);
  for (const value of ['0', 'false']) {
    stubEnv('SHIELD_ENABLED', value);
    assert.equal(loadConfig().shield, false);
  }
  stubEnv('SHIELD_ENABLED', 'maybe');
  assert.throws(() => loadConfig(), /SHIELD_ENABLED/);
});

it('reads how long a dropped gun lies from LOOT_BAG_SECONDS', () => {
  stubEnv('LOOT_BAG_SECONDS', '');
  assert.equal(loadConfig().lootBagSeconds, 10);
  stubEnv('LOOT_BAG_SECONDS', '90');
  assert.equal(loadConfig().lootBagSeconds, 90);
  for (const bad of ['4', '601', '1.5', 'soon']) {
    stubEnv('LOOT_BAG_SECONDS', bad);
    assert.throws(() => loadConfig(), /LOOT_BAG_SECONDS/);
  }
});

it('keeps the combat log off unless COMBAT_LOG asks for it', () => {
  stubEnv('COMBAT_LOG', '');
  assert.equal(loadConfig().combatLog, false);
  stubEnv('COMBAT_LOG', '1');
  assert.equal(loadConfig().combatLog, true);
  stubEnv('COMBAT_LOG', '');
});

it('turns friendly fire on only when the operator asks for it', () => {
  stubEnv('FRIENDLY_FIRE', '');
  assert.equal(loadConfig().friendlyFire, false);
  for (const value of ['0', 'false']) {
    stubEnv('FRIENDLY_FIRE', value);
    assert.equal(loadConfig().friendlyFire, false);
  }
  for (const value of ['1', 'true', 'TRUE']) {
    stubEnv('FRIENDLY_FIRE', value);
    assert.equal(loadConfig().friendlyFire, true);
  }
  stubEnv('FRIENDLY_FIRE', 'yes');
  assert.throws(() => loadConfig(), /FRIENDLY_FIRE/);
});

it('kicks unready and idle players by default and lets the operator turn each off or retime it', () => {
  stubEnv('READY_KICK', '');
  stubEnv('READY_KICK_SECONDS', '');
  stubEnv('IDLE_KICK', '');
  stubEnv('IDLE_KICK_SECONDS', '');
  stubEnv('IDLE_KICK_WARMUP_SECONDS', '');
  assert.equal(loadConfig().readyKickMs, 180_000);
  assert.equal(loadConfig().idleKickMs, 60_000);
  assert.equal(loadConfig().idleKickWarmupMs, 300_000);
  stubEnv('READY_KICK_SECONDS', '45');
  stubEnv('IDLE_KICK_SECONDS', '120');
  assert.equal(loadConfig().readyKickMs, 45_000);
  assert.equal(loadConfig().idleKickMs, 120_000);
  stubEnv('READY_KICK', '0');
  stubEnv('IDLE_KICK_WARMUP_SECONDS', '600');
  assert.equal(loadConfig().idleKickWarmupMs, 600_000);
  stubEnv('IDLE_KICK', 'false');
  assert.equal(loadConfig().readyKickMs, 0);
  assert.equal(loadConfig().idleKickMs, 0);
  assert.equal(loadConfig().idleKickWarmupMs, 0);
  stubEnv('READY_KICK', '1');
  for (const [name, value] of [['READY_KICK_SECONDS', '4'], ['READY_KICK_SECONDS', '601'], ['READY_KICK', 'yes']]) {
    stubEnv(name, value);
    assert.throws(() => loadConfig(), new RegExp(name));
    stubEnv(name, name === 'READY_KICK' ? '1' : '20');
  }
  stubEnv('IDLE_KICK', '1');
  for (const value of ['9', '3601']) {
    stubEnv('IDLE_KICK_SECONDS', value);
    assert.throws(() => loadConfig(), /IDLE_KICK_SECONDS/);
  }
});

it('configures the radio spam guard', () => {
  for (const name of ['RADIO_COOLDOWN_SECONDS', 'RADIO_MAX_PER_WINDOW', 'RADIO_WINDOW_SECONDS']) stubEnv(name, '');
  assert.deepEqual(loadConfig().radio, { cooldownMs: 1_500, maxPerWindow: 3, windowMs: 10_000 });
  stubEnv('RADIO_COOLDOWN_SECONDS', '2.5');
  stubEnv('RADIO_MAX_PER_WINDOW', '0');
  stubEnv('RADIO_WINDOW_SECONDS', '30');
  assert.deepEqual(loadConfig().radio, { cooldownMs: 2_500, maxPerWindow: 0, windowMs: 30_000 });
  for (const [name, value] of [['RADIO_COOLDOWN_SECONDS', '-1'], ['RADIO_COOLDOWN_SECONDS', 'x'], ['RADIO_MAX_PER_WINDOW', '1.5'], ['RADIO_WINDOW_SECONDS', '0']]) {
    stubEnv(name, value);
    assert.throws(() => loadConfig(), new RegExp(name));
    stubEnv(name, '');
  }
});

it('configures the objective modes respawn wait in seconds within 1..60', () => {
  stubEnv('RESPAWN_OBJECTIVE_SECONDS', '');
  assert.equal(loadConfig().objectiveRespawnMs, 12_000);
  for (const [value, ms] of [['1', 1_000], ['20', 20_000], ['60', 60_000]] as const) {
    stubEnv('RESPAWN_OBJECTIVE_SECONDS', value);
    assert.equal(loadConfig().objectiveRespawnMs, ms);
  }
  for (const value of ['0', '61', 'abc']) {
    stubEnv('RESPAWN_OBJECTIVE_SECONDS', value);
    assert.throws(() => loadConfig(), /RESPAWN_OBJECTIVE_SECONDS/);
  }
  stubEnv('RESPAWN_OBJECTIVE_SECONDS', '');
});

it('configures the debug defusion plant timeout in seconds within 0..3600 and lets the operator turn it off', () => {
  stubEnv('DEFUSE_PLANT_TIMEOUT_SECONDS', '');
  assert.equal(loadConfig().plantTimeoutMs, 60_000);
  for (const [value, ms] of [['0', 0], ['90', 90_000], ['3600', 3_600_000]] as const) {
    stubEnv('DEFUSE_PLANT_TIMEOUT_SECONDS', value);
    assert.equal(loadConfig().plantTimeoutMs, ms);
  }
  for (const value of ['-1', '3601', 'abc']) {
    stubEnv('DEFUSE_PLANT_TIMEOUT_SECONDS', value);
    assert.throws(() => loadConfig(), /DEFUSE_PLANT_TIMEOUT_SECONDS/);
  }
  stubEnv('DEFUSE_PLANT_TIMEOUT_SECONDS', '90');
  stubEnv('DEFUSE_PLANT_TIMEOUT', '0');
  assert.equal(loadConfig().plantTimeoutMs, 0);
  stubEnv('DEFUSE_PLANT_TIMEOUT', '1');
  assert.equal(loadConfig().plantTimeoutMs, 90_000);
  stubEnv('DEFUSE_PLANT_TIMEOUT', 'yes');
  assert.throws(() => loadConfig(), /DEFUSE_PLANT_TIMEOUT/);
});

it('configures the debug defusion round limit within 0..50', () => {
  stubEnv('DEFUSE_SCORE_LIMIT', '');
  assert.equal(loadConfig().defuseLimit, 5);
  for (const value of [0, 5, 50]) {
    stubEnv('DEFUSE_SCORE_LIMIT', String(value));
    assert.equal(loadConfig().defuseLimit, value);
  }
  for (const value of ['-1', '51', 'abc']) {
    stubEnv('DEFUSE_SCORE_LIMIT', value);
    assert.throws(() => loadConfig(), /DEFUSE_SCORE_LIMIT/);
  }
});

it('validates the death banner duration in seconds', () => {
  stubEnv('DEATH_BANNER_SECONDS', '');
  assert.equal(loadConfig().deathBannerMs, 8000);
  for (const value of [1, 120]) {
    stubEnv('DEATH_BANNER_SECONDS', String(value));
    assert.equal(loadConfig().deathBannerMs, value * 1000);
  }
  for (const value of ['0', '121', '2.5', 'long']) {
    stubEnv('DEATH_BANNER_SECONDS', value);
    assert.throws(() => loadConfig(), /DEATH_BANNER_SECONDS/);
  }
});

it('validates the Carrapeta pickup timeout in seconds', () => {
  stubEnv('CARRAPETA_PICKUP_TIMEOUT_SECONDS', '');
  assert.equal(loadConfig().carrapetaPickupTimeoutSeconds, 20);
  for (const value of [5, 300]) {
    stubEnv('CARRAPETA_PICKUP_TIMEOUT_SECONDS', String(value));
    assert.equal(loadConfig().carrapetaPickupTimeoutSeconds, value);
  }
  for (const value of ['4', '301', '5.5', 'soon']) {
    stubEnv('CARRAPETA_PICKUP_TIMEOUT_SECONDS', value);
    assert.throws(() => loadConfig(), /CARRAPETA_PICKUP_TIMEOUT_SECONDS/);
  }
});

describe('weather volume ceiling', () => {
  it('defaults to the tuned ceiling and accepts the whole 0 to 100 range', () => {
    stubEnv('WEATHER_VOLUME_MAX', '');
    assert.equal(loadConfig().weatherVolumeMax, WEATHER_VOLUME_MAX_DEFAULT);
    for (const v of ['0', '100']) {
      stubEnv('WEATHER_VOLUME_MAX', v);
      assert.equal(loadConfig().weatherVolumeMax, Number(v));
    }
  });

  it('rejects a value out of range or not a whole percent', () => {
    for (const v of ['-1', '101', '2.5', 'loud']) {
      stubEnv('WEATHER_VOLUME_MAX', v);
      assert.throws(() => loadConfig(), /WEATHER_VOLUME_MAX/, v);
    }
  });
});

describe('team deathmatch kill limit', () => {
  it('ends a TDM match at 120 kills unless TDM_SCORE_LIMIT says otherwise', () => {
    if (!originalEnv.has('TDM_SCORE_LIMIT')) originalEnv.set('TDM_SCORE_LIMIT', process.env.TDM_SCORE_LIMIT);
    delete process.env.TDM_SCORE_LIMIT;
    assert.equal(loadConfig().tdmLimit, 120);
    assert.equal(new Game({ ...base, modes: ['tdm'], maps: ['forja'] }).tdmLimit, 120);
  });
});
