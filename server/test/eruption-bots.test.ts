import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TICK_RATE, WEAPON, getMaps, mulberry32, underFlood, type GameEvent, type MapDef } from '@calindra-strike/shared';
import { Game } from '../src/game.ts';

const forja = getMaps().find((map) => map.id === 'forja-vulcao') as MapDef;

/** Ten bots fight for 150 s on the Forja: Vulcão with the volcano running. Counts the lava deaths and the bot-seconds on the flood floor. */
function botMatch(seed: number, modes: 'ffa' | 'tdm') {
  const seconds = 150;
  const game = new Game({
    maxPlayers: 24, matchMs: seconds * 1000, podiumMs: 15_000, warmupMinPlayers: 2, maps: ['forja-vulcao'], modes,
    botFill: 10, botSkill: 0.5, random: mulberry32(seed),
  });
  let lavaDeaths = 0;
  let floodSeconds = 0;
  let botsOnFloor = 0;
  game.join('Observer', 0, WEAPON.RIFLE, (data) => {
    const m = JSON.parse(data) as { t: string; e?: GameEvent[] };
    if (m.t !== 'ev') return;
    for (const e of m.e ?? []) if (e.k === 'kill' && (e as { lava?: 1 }).lava === 1) lavaDeaths++;
  });
  for (let t = 0; t < seconds * TICK_RATE; t++) {
    game.update();
    const eruption = game['eruption'];
    if (eruption.kind !== 'flood') continue;
    floodSeconds += 1 / TICK_RATE;
    for (const p of game.players.values()) {
      if (p.brain && p.alive && !p.state.dropping && underFlood(eruption, p.state.y)) botsOnFloor++;
    }
  }
  return { lavaDeaths, floodSeconds, botSecondsOnFloor: botsOnFloor / TICK_RATE, forja: forja.id };
}

describe('bots during the volcano', () => {
  it('leave the floor for a standing place above the flood, so few die in the lava', (t) => {
    let deaths = 0;
    let floods = 0;
    for (const modes of ['ffa', 'tdm'] as const) {
      for (const seed of [1, 2, 3, 4]) {
        const r = botMatch(seed, modes);
        t.diagnostic(`${modes} seed ${seed}: ${r.lavaDeaths} lava deaths, ${r.botSecondsOnFloor.toFixed(1)} bot-seconds on the flood floor, flood ${r.floodSeconds} s`);
        deaths += r.lavaDeaths;
        floods += r.floodSeconds;
      }
    }
    assert.ok(floods > 0, 'a flood ran in the matches');
    assert.ok(deaths <= 2, `${deaths} bots died in the lava over 8 matches`);
  });
});
