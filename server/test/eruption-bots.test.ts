import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TICK_RATE, WEAPON, floodReaches, getMaps, mulberry32, type GameEvent, type MapDef } from '@calindra-strike/shared';
import { Game } from '../src/game.ts';

const forja = getMaps().find((map) => map.id === 'forja-vulcao') as MapDef;
export const MODES = ['ffa', 'tdm', 'defuse', 'lms', 'ctf'] as const;
export const SEEDS = [1, 2, 3, 4];

/**
 * Ten bots play 150 s on the Forja: Vulcão with the volcano running. `damage` off skips the lava burns, so the bots that
 * would die stay on the floor and their time there counts; with it on, the deaths count.
 */
export function botMatch(seed: number, mode: (typeof MODES)[number], damage: boolean) {
  const seconds = 150;
  const game = new Game({
    maxPlayers: 24, matchMs: seconds * 1000, podiumMs: 15_000, warmupMinPlayers: 2, maps: ['forja-vulcao'], modes: mode,
    botFill: 10, botSkill: 0.5, random: mulberry32(seed),
  });
  if (!damage) game['burnInLava'] = () => {};
  let lavaDeaths = 0;
  let floodSeconds = 0;
  let botSecondsOnFloor = 0;
  let maxBotsOnFloor = 0;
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
    let onFloor = 0;
    for (const p of game.players.values()) {
      if (p.brain && p.alive && !p.state.dropping && floodReaches(forja, eruption, game.tick, p.state)) onFloor++;
    }
    botSecondsOnFloor += onFloor / TICK_RATE;
    maxBotsOnFloor = Math.max(maxBotsOnFloor, onFloor);
  }
  return { lavaDeaths, floodSeconds, botSecondsOnFloor, maxBotsOnFloor };
}

describe('bots during the volcano', () => {
  it('leave the floor for a standing place above the flood, so few die in the lava (damage on, five modes, four seeds)', (t) => {
    let deaths = 0;
    let floods = 0;
    for (const mode of MODES) {
      for (const seed of SEEDS) {
        const r = botMatch(seed, mode, true);
        t.diagnostic(`${mode} seed ${seed}: ${r.lavaDeaths} lava deaths, flood ${r.floodSeconds.toFixed(0)} s`);
        deaths += r.lavaDeaths;
        floods += r.floodSeconds;
      }
    }
    assert.ok(floods > 0, 'a flood ran in the matches');
    assert.ok(deaths <= 2, `${deaths} bots died in the lava over ${MODES.length * SEEDS.length} matches`);
  });

  it('spend little time on the flood floor (damage off, so the time counts to the end)', (t) => {
    let bot = 0;
    let flood = 0;
    for (const mode of MODES) {
      for (const seed of SEEDS) {
        const r = botMatch(seed, mode, false);
        t.diagnostic(`${mode} seed ${seed}: ${r.botSecondsOnFloor.toFixed(1)} bot-seconds on the floor, at most ${r.maxBotsOnFloor} at once`);
        bot += r.botSecondsOnFloor;
        flood += r.floodSeconds;
      }
    }
    assert.ok(flood > 0);
    assert.ok(bot / flood < 2, `${(bot / flood).toFixed(2)} bots on the flood floor on average`);
  });
});
