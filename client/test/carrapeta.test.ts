import { CARRAPETA_BANNERS } from '../src/game/carrapeta.ts';
import { ICONS } from '../src/ui/icons.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { carrapetaEnemies, WEAPON, weaponDef, type CarrapetaSnapshot } from '@calindra-strike/shared';
import { carrapetaFeed, carrapetaRole, carrapetaStatus, compareScoreRows, weaponAmmo } from '../src/game/carrapeta.ts';

test('the feed names the holder on a take, reroll, and loss', () => {
  assert.equal(carrapetaFeed('take', 'Lia'), 'Lia · Está tudo azeitado');
  assert.equal(carrapetaFeed('reroll', 'Lia'), 'Lia · Está tudo azeitado');
  assert.equal(carrapetaFeed('lose', 'Lia'), 'Lia · avinagrou');
});

test('the objective HUD uses server deadlines for the hold, reroll and frenzy timers', () => {
  const dropped = { kind: 'dropped', x: 0, y: 0, z: 0, rerollAtMs: 4000, frenzyUntilMs: 6000 } as const;
  const name = (id: number) => `jogador ${id}`;
  assert.equal(carrapetaStatus(dropped, 2500, name), 'no chão · sorteio em 2 s · Batata quente 4 s');
  assert.equal(carrapetaStatus(dropped, 7000, name), 'no chão · sorteio em 0 s');
  const held = { kind: 'held', holder: 2, sinceMs: 100, frenzyUntilMs: 0 } as const;
  assert.equal(carrapetaStatus(held, 7000, name), 'jogador 2 · avinagra em 39 s');
  assert.equal(carrapetaStatus({ ...held, frenzyUntilMs: 9500 }, 7000, name), 'jogador 2 · avinagra em 39 s · Batata quente 3 s');
  assert.equal(carrapetaStatus(held, 47_000, name), 'jogador 2 · avinagra em 0 s');
  assert.equal(carrapetaStatus({ kind: 'none', frenzyUntilMs: 0 }, 0, name), 'aguardando sorteio');
});

test('the role badge shows who the local player can kill', () => {
  const open = { side: 'attack', label: 'pode matar', goal: 'cada um por si' };
  const held: CarrapetaSnapshot = { kind: 'held', holder: 2, sinceMs: 100, frenzyUntilMs: 0 };
  assert.equal(carrapetaRole(null, 1, 0), null);
  assert.deepEqual(carrapetaRole({ kind: 'none', frenzyUntilMs: 0 }, 1, 0), open);
  assert.deepEqual(carrapetaRole({ kind: 'dropped', x: 0, y: 0, z: 0, rerollAtMs: 4000, frenzyUntilMs: 0 }, 1, 0), open);
  assert.deepEqual(carrapetaRole(held, 2, 0), open);
  assert.deepEqual(carrapetaRole(held, 1, 0), {
    side: 'defend', label: 'só o portador', goal: 'o time faz a força',
  });
  const viewerIds = [1, 2, 3, 4];
  assert.deepEqual(
    viewerIds.map(id => carrapetaRole(held, id, 0)?.side === 'attack'),
    viewerIds.map(id => carrapetaEnemies({ kind: 'held', holder: held.holder, sinceTick: 6 }, id, id)),
  );
});

test('the role badge carries a standing Batata Quente tag, with no seconds, only while the frenzy runs', () => {
  const held: CarrapetaSnapshot = { kind: 'held', holder: 2, sinceMs: 100, frenzyUntilMs: 9500 };
  for (const now of [0, 4000, 9499]) {
    assert.equal(carrapetaRole(held, 1, now)?.event, 'Batata Quente');
    assert.deepEqual({ ...carrapetaRole(held, 1, now) }, { ...carrapetaRole(held, 1, 0) });
  }
  assert.equal(carrapetaRole(held, 1, 9500)?.event, undefined);
  assert.equal(carrapetaRole({ ...held, frenzyUntilMs: 0 }, 2, 0)?.event, undefined);
});

test('the ammo HUD halves capacity in frenzy and only the Azeitadora has infinite reserve', () => {
  const mag: number[] = [];
  const reserve: number[] = [];
  mag[WEAPON.MGL] = 6;
  reserve[WEAPON.MGL] = 12;
  mag[WEAPON.PISTOL] = 1;
  reserve[WEAPON.PISTOL] = 7;
  const mgl = weaponDef(WEAPON.MGL);
  const ammo = { mag, reserve, halvedAmmo: false, infiniteMgl: false };
  assert.deepEqual(weaponAmmo(ammo, mgl, false), { mag: 6, reserve: 12, capacity: null });
  ammo.infiniteMgl = true;
  assert.deepEqual(weaponAmmo(ammo, mgl, false), { mag: 6, reserve: '∞', capacity: null });
  ammo.halvedAmmo = true;
  assert.deepEqual(weaponAmmo(ammo, mgl, false), { mag: 3, reserve: '∞', capacity: 3 });
  mag[WEAPON.MGL] = 1;
  assert.deepEqual(weaponAmmo(ammo, mgl, false), { mag: 1, reserve: '∞', capacity: 3 });
  const pistol = weaponDef(WEAPON.PISTOL);
  assert.equal(weaponAmmo(ammo, pistol, false).reserve, 7);
  assert.equal(weaponAmmo(ammo, pistol, true).reserve, '∞');
});

test('Carrapeta standings rank by points and preserve kill order for modes without points', () => {
  const hunter = { id: 1, points: 0, kills: 15, deaths: 3 };
  const holder = { id: 2, points: 10, kills: 0, deaths: 1 };
  assert.deepEqual([hunter, holder].sort(compareScoreRows), [holder, hunter]);
  assert.ok(compareScoreRows({ ...hunter, points: undefined }, { ...holder, points: undefined }) < 0);
});

test('the Batata Quente banners show the potato and the others keep the golden top', () => {
  assert.equal(CARRAPETA_BANNERS.on.icon, 'batata');
  assert.equal(CARRAPETA_BANNERS.off.icon, 'batata');
  assert.equal(CARRAPETA_BANNERS.take.icon, 'carrapeta');
  for (const banner of Object.values(CARRAPETA_BANNERS)) assert.match(ICONS[banner.icon], /^<svg viewBox="0 0 64 64"/);
});
