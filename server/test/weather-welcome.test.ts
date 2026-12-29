import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WEAPON, WEATHER_VOLUME_MAX_DEFAULT } from '@calindra-strike/shared';
import { Game, type GameOptions } from '../src/game.ts';

const base = { maxPlayers: 16, matchMs: 120_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'ctf' as const, random: () => 0.4 };

/** The weather ceiling a new player's welcome carries, and a spectator's. */
function welcomeWeather(options: Partial<GameOptions>): { player: unknown; spectator: unknown } {
  const game = new Game({ ...base, ...options });
  const toPlayer: string[] = [];
  const toSpectator: string[] = [];
  game.join('P0', 0, WEAPON.RIFLE, (data) => toPlayer.push(data));
  game.spectate('S0', (data) => toSpectator.push(data));
  const welcomeOf = (sent: string[]) => sent.map((d) => JSON.parse(d)).find((m) => m.t === 'welcome');
  return { player: welcomeOf(toPlayer)?.weatherVolumeMax, spectator: welcomeOf(toSpectator)?.weatherVolumeMax };
}

describe('weather ceiling in the welcome', () => {
  it('carries the operator setting to players and spectators', () => {
    assert.deepEqual(welcomeWeather({ weatherVolumeMax: 30 }), { player: 30, spectator: 30 });
  });

  it('sends the default when the game was given no setting', () => {
    assert.deepEqual(welcomeWeather({}), { player: WEATHER_VOLUME_MAX_DEFAULT, spectator: WEATHER_VOLUME_MAX_DEFAULT });
  });
});
