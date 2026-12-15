import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EXTRA_AIRDROP_WEAPONS, LEGENDARIES, WEAPON, type WeaponId } from '@calindra-strike/shared';
import { Game } from '../src/game.ts';

type Mode = 'ffa' | 'carrapeta';

function setup(mode: Mode = 'ffa', roll = 0.5) {
  let value = roll;
  const game = new Game({ maxPlayers: 8, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 2, modes: mode, maps: ['forja'], requireReady: false, random: () => value });
  for (const name of ['A', 'B']) game.join(name, 0, WEAPON.RIFLE, () => {});
  const state = game as unknown as { phase: string; nextAirdropAt: number; nextExtraAirdropAt: number; airdrops: { w: WeaponId; extra?: true }[] };
  const setRoll = (r: number) => { value = r; };
  return { game, state, setRoll };
}

const FAR = Number.MAX_SAFE_INTEGER;

describe('extra airdrops', () => {
  it('fall on a clock of their own, with any gun the legendaries leave out', () => {
    const { game, state } = setup();
    state.phase = 'live';
    state.nextAirdropAt = FAR;
    state.nextExtraAirdropAt = game.now();
    game.update();
    assert.equal(state.airdrops.length, 1);
    assert.equal(state.airdrops[0].extra, true);
    assert.ok(EXTRA_AIRDROP_WEAPONS.includes(state.airdrops[0].w));
  });

  it('start 20 seconds after the first regular airdrop of a match', () => {
    const { game, state } = setup();
    game['startMatch']();
    assert.equal(state.nextExtraAirdropAt - state.nextAirdropAt, 20_000);
  });

  it('are capped at two at a time, and the regular airdrops keep falling beside them', () => {
    const { game, state } = setup();
    state.phase = 'live';
    state.nextAirdropAt = FAR;
    for (let i = 0; i < 4; i++) {
      state.nextExtraAirdropAt = game.now();
      game.update();
      // far enough apart that the 200 unit spacing never refuses the next point
      state.airdrops.forEach((d, at) => { Object.assign(d, { x: at * 1000, z: 0 }); });
    }
    assert.equal(state.airdrops.filter((d) => d.extra).length, 2, 'two extras at most');
    state.nextAirdropAt = game.now();
    game.update();
    assert.equal(state.airdrops.filter((d) => !d.extra).length, 1, 'the regular one is not held back by the extras');
  });

  it('never leave the regular airdrop short of its two: extras do not count against it', () => {
    const { game, state } = setup();
    state.phase = 'live';
    state.nextExtraAirdropAt = FAR;
    for (let i = 0; i < 3; i++) {
      state.nextAirdropAt = game.now();
      game.update();
      state.airdrops.forEach((d, at) => { Object.assign(d, { x: at * 1000, z: 0 }); });
    }
    assert.equal(state.airdrops.filter((d) => !d.extra).length, 2);
  });

  it('never carry the Azeitadora or a legendary, in any mode and on any roll', () => {
    for (const mode of ['ffa', 'carrapeta'] as const) {
      for (let r = 0; r < 1; r += 0.01) {
        const { game, state } = setup(mode, r);
        state.phase = 'live';
        state.nextAirdropAt = FAR;
        state.nextExtraAirdropAt = game.now();
        game.update();
        const w = state.airdrops[0].w;
        assert.notEqual(w, WEAPON.MGL);
        assert.equal(LEGENDARIES.includes(w), false, `roll ${r}`);
      }
    }
  });
});

describe('regular airdrops', () => {
  it('are the legendaries and, outside Carrapeta Dourada, now and then the Azeitadora, as before', () => {
    for (let r = 0; r < 1; r += 0.01) {
      const { game, state } = setup('ffa', r);
      state.phase = 'live';
      state.nextAirdropAt = game.now();
      state.nextExtraAirdropAt = FAR;
      game.update();
      const w = state.airdrops[0].w;
      assert.ok(w === WEAPON.MGL || LEGENDARIES.includes(w), `roll ${r} gave ${w}`);
    }
  });

  it('are only the legendaries in Carrapeta Dourada, never the Azeitadora', () => {
    for (let r = 0; r < 1; r += 0.01) {
      const { game, state } = setup('carrapeta', r);
      state.phase = 'live';
      state.nextAirdropAt = game.now();
      state.nextExtraAirdropAt = FAR;
      game.update();
      assert.ok(LEGENDARIES.includes(state.airdrops[0].w), `roll ${r}`);
    }
  });
});
