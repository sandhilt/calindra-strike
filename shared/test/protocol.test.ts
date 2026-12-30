import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MODE_RULES, respawnTicksOf, RESPAWN_OBJECTIVE_TICKS, RESPAWN_TICKS, GAME_MODES, PROTOCOL_VERSION, WEAPON, WEAPON_COUNT, BTN, BTN_MASK, RF_AIM, RF_GOLD, RF_JAM, RF_SHIELD, RF_SHIELD_UP, RF_ALIVE, RF_DUCK, RF_GROUND, RF_PRONE, RF_SLIDE, RF_SPRINT, RF_ZOOM, STANCE, hasEconomy, leanOfRow, parseClientMessage, sanitizeChat, sanitizeName, stanceFromFlags, NO_OUTFIT, OUTFITS } from '../src/index.ts';

it('uses protocol 66, whose tables hold the zombie maps and the realm and tool outfits', () => {
  assert.equal(PROTOCOL_VERSION, 66);
});

describe('buy messages', () => {
  it('accepts a buy of a sold weapon', () => {
    assert.deepEqual(parseClientMessage('{"t":"buy","weapon":2}'), { t: 'buy', weapon: 2 });
    assert.deepEqual(parseClientMessage('{"t":"buy","weapon":6}'), { t: 'buy', weapon: 6 });
    const pistol = { t: 'buy', weapon: WEAPON.DRAUPNIR };
    assert.deepEqual(parseClientMessage(JSON.stringify(pistol)), pistol);
  });

  for (const raw of [
    '{"t":"buy"}',
    '{"t":"buy","weapon":1}',
    '{"t":"buy","weapon":0}',
    JSON.stringify({ t: 'buy', weapon: WEAPON_COUNT }),
    '{"t":"buy","weapon":-1}',
    '{"t":"buy","weapon":2.5}',
    '{"t":"buy","weapon":"2"}',
  ]) {
    it(`rejects ${raw}`, () => {
      assert.equal(parseClientMessage(raw), null);
    });
  }

  it('flags the economy modes in the mode table', () => {
    assert.equal(MODE_RULES.ctf.economy, true);
    assert.equal(MODE_RULES.defuse.economy, true);
    assert.equal(MODE_RULES.almoco.economy, true);
    assert.equal(MODE_RULES.tdm.economy, false);
    assert.equal(MODE_RULES.carrapeta.economy, false);
    assert.equal(hasEconomy('ctf'), true);
    assert.equal(hasEconomy('tdm'), false);
  });
});

describe('parseClientMessage', () => {
  it('accepts a valid hello and input packet', () => {
    assert.partialDeepStrictEqual(parseClientMessage(JSON.stringify({ t: 'hello', v: 3, name: 'Gabi', color: 2, primary: 2 })), { t: 'hello', code: '' });
    const m = parseClientMessage(JSON.stringify({ t: 'in', c: [[1, 129, 0.5, -0.1, 0, 12345]] }));
    assert.deepEqual(m, { t: 'in', c: [{ seq: 1, buttons: 129, yaw: 0.5, pitch: -0.1, weapon: 0, interp: 12345 }] });
  });

  it('accepts a bare ready', () => {
    assert.deepEqual(parseClientMessage('{"t":"ready"}'), { t: 'ready' });
    assert.deepEqual(parseClientMessage('{"t":"active"}'), { t: 'active' });
  });

  for (const raw of [
    'not json',
    '[]',
    'null',
    '{"t":"nope"}',
    '{"t":"in","c":[]}',
    '{"t":"in","c":[[1,99999,0,0,0,0]]}',
    '{"t":"in","c":[[1,1,"NaN",0,0,0]]}',
    '{"t":"in","c":[[1,1,0,0,9,0]]}',
    '{"t":"in","c":[[1.5,1,0,0,0,0]]}',
    '{"t":"hello","v":3,"name":"x","color":99,"primary":2}',
    '{"t":"hello","v":3,"name":"x","color":1,"primary":5}',
    '{"t":"loadout","primary":6}',
    '{"t":"chat","text":""}',
    '{"t":"__proto__"}',
    '{"t":"ready","now":true}',
    '{"t":"active","x":1}',
  ]) {
    it(`rejects ${raw}`, () => {
      assert.equal(parseClientMessage(raw), null);
    });
  }

  it('accepts every button bit and rejects the next one', () => {
    assert.equal(BTN_MASK, Object.values(BTN).reduce((all, bit) => all | bit, 0));
    assert.partialDeepStrictEqual(parseClientMessage(JSON.stringify({ t: 'in', c: [[1, BTN.USE | BTN.FWD, 0, 0, 0, 0]] })), { t: 'in' });
    assert.equal(parseClientMessage(JSON.stringify({ t: 'in', c: [[1, BTN_MASK + 1, 0, 0, 0, 0]] })), null);
  });

  it('rejects oversized payloads and too many commands', () => {
    assert.equal(parseClientMessage('x'.repeat(5000)), null);
    const c = Array.from({ length: 13 }, (_, i) => [i, 0, 0, 0, 0, 0]);
    assert.equal(parseClientMessage(JSON.stringify({ t: 'in', c })), null);
  });
});

describe('sanitizers', () => {
  it('strips control, bidi and markup characters from names', () => {
    assert.equal(sanitizeName('  <b>Gabi</b>‮\u0000  '), 'bGabib');
    assert.equal(sanitizeName('José Ação'), 'José Ação');
    assert.equal(sanitizeName('a'.repeat(40)).length, 16);
    assert.equal(sanitizeName('Z͓͑͒algo'), 'Zalgo');
  });

  it('keeps chat readable but bounded', () => {
    assert.equal(sanitizeChat('gg wp!! 🔥'), 'gg wp!! 🔥');
    assert.equal(sanitizeChat('a\nb\tc'), 'abc');
    assert.equal(sanitizeChat('x'.repeat(500)).length, 100);
  });
});

it('validates spectator joins and team choices', () => {
  const hello = { t: 'hello', v: 8, name: 'Viewer', color: 0, primary: 2 };
  assert.partialDeepStrictEqual(parseClientMessage(JSON.stringify(hello)), { spectate: false });
  assert.partialDeepStrictEqual(parseClientMessage(JSON.stringify({ ...hello, spectate: true })), { spectate: true });
  assert.equal(parseClientMessage(JSON.stringify({ ...hello, spectate: 1 })), null);
  for (const team of [0, 1]) assert.deepStrictEqual(parseClientMessage(JSON.stringify({ t: 'watch', team })), { t: 'watch', team });
  for (const team of [-1, 2, '0', null, 0.5]) assert.equal(parseClientMessage(JSON.stringify({ t: 'watch', team })), null);
});

it('accepts only the payload-free spray message', () => {
  assert.deepEqual(parseClientMessage('{"t":"spray"}'), { t: 'spray' });
  for (const raw of [
    '{"t":"spray","p":[0,0,0]}',
    '{"t":"spray","junk":null}',
    '{"t":["spray"]}',
    '["spray"]',
  ]) assert.equal(parseClientMessage(raw), null);
});

describe('remote player rows', () => {
  it('reads the stance from the flags, prone before crouch', () => {
    assert.equal(stanceFromFlags(RF_ALIVE), STANCE.STAND);
    assert.equal(stanceFromFlags(RF_ALIVE | RF_DUCK), STANCE.CROUCH);
    assert.equal(stanceFromFlags(RF_ALIVE | RF_PRONE), STANCE.PRONE);
    assert.equal(stanceFromFlags(RF_PRONE | RF_DUCK | RF_SLIDE), STANCE.PRONE);
    assert.equal(stanceFromFlags(RF_SPRINT | RF_SLIDE | RF_GROUND), STANCE.STAND);
  });

  it('gives every row flag its own bit', () => {
    const bits = [RF_DUCK, RF_ALIVE, RF_GROUND, RF_ZOOM, RF_PRONE, RF_SPRINT, RF_SLIDE, RF_AIM, RF_GOLD, RF_JAM, RF_SHIELD, RF_SHIELD_UP];
    assert.equal(new Set(bits).size, bits.length);
    assert.equal(bits.reduce((all, bit) => all | bit, 0), bits.reduce((all, bit) => all + bit, 0));
  });

  it('treats a row without the lean field as not leaning', () => {
    assert.equal(leanOfRow([1, 0, 0, 0, 0, 0, RF_ALIVE, 2]), 0);
    assert.equal(leanOfRow([1, 0, 0, 0, 0, 0, RF_ALIVE, 2, -0.45]), -0.45);
  });
});

describe('respawn time by mode', () => {
  it('keeps the quick respawn in the deathmatches and waits longer in every objective mode', () => {
    assert.equal(respawnTicksOf('ffa'), RESPAWN_TICKS);
    assert.equal(respawnTicksOf('tdm'), RESPAWN_TICKS);
    for (const mode of GAME_MODES.filter(mode => MODE_RULES[mode].objective)) assert.equal(respawnTicksOf(mode), RESPAWN_OBJECTIVE_TICKS, mode);
    assert.ok(RESPAWN_OBJECTIVE_TICKS > RESPAWN_TICKS);
  });

  it('lets the operator change only the objective modes wait', () => {
    assert.equal(respawnTicksOf('ctf', 7), 7);
    assert.equal(respawnTicksOf('almoco', 7), 7);
    assert.equal(respawnTicksOf('tdm', 7), RESPAWN_TICKS);
    assert.equal(respawnTicksOf('ffa', 7), RESPAWN_TICKS);
  });
});

it('accepts an armour buy request with no weapon or gold and nothing else', () => {
  assert.deepEqual(parseClientMessage('{"t":"buy","item":"armor"}'), { t: 'buy', item: 'armor' });
  for (const bad of [
    { t: 'buy', item: 'helmet' }, { t: 'buy', item: 2 }, { t: 'buy', item: null }, { t: 'buy', item: ['armor'] },
    { t: 'buy', item: '__proto__' }, { t: 'buy', item: 'armor', weapon: 2 }, { t: 'buy', item: 'armor', gold: true },
  ]) assert.equal(parseClientMessage(JSON.stringify(bad)), null, JSON.stringify(bad));
});

it('accepts only boolean gold values on buy requests', () => {
  for (const gold of [true, false]) {
    const message = { t: 'buy', weapon: 2, gold };
    assert.deepEqual(parseClientMessage(JSON.stringify(message)), message);
  }
  for (const gold of [null, 1, 0, 'true', [], {}]) {
    assert.equal(parseClientMessage(JSON.stringify({ t: 'buy', weapon: 2, gold })), null);
  }
  assert.equal(parseClientMessage('{"t":"buy","weapon":1,"gold":true}'), null);
});

describe('hello outfit', () => {
  const hello = { t: 'hello', v: PROTOCOL_VERSION, name: 'Ana', color: 1, primary: WEAPON.RIFLE };
  it('defaults to no outfit when the field is absent', () => {
    assert.partialDeepStrictEqual(parseClientMessage(JSON.stringify(hello)), { outfit: NO_OUTFIT });
  });
  it('keeps every outfit id of the table', () => {
    for (let id = 0; id < OUTFITS.length; id++) {
      assert.partialDeepStrictEqual(parseClientMessage(JSON.stringify({ ...hello, outfit: id })), { outfit: id });
    }
  });
  it('rejects an id outside the table or of the wrong type, like a bad colour', () => {
    for (const outfit of [OUTFITS.length, -1, 1.5, 'frog', null, true]) {
      assert.equal(parseClientMessage(JSON.stringify({ ...hello, outfit })), null, JSON.stringify(outfit));
    }
  });
});

describe('the base lift order from a client', () => {
  it('accepts the three orders and nothing else', () => {
    for (const order of ['up', 'down', 'call']) {
      assert.deepEqual(parseClientMessage(`{"t":"lift","order":"${order}"}`), { t: 'lift', order });
    }
    for (const bad of ['{"t":"lift","order":"sideways"}', '{"t":"lift"}', '{"t":"lift","order":"up","floor":3}', '{"t":"lift","order":2}']) {
      assert.equal(parseClientMessage(bad), null, bad);
    }
  });
});
