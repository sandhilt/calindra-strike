# Stage 6, client, first half: the rewards' pure modules

Goal: a player on the Base Militar finds and uses what every room holds. This half writes the logic with no drawing and no wiring, so the second half only connects it.

Read `AGENTS.md`, `retomada/tarefas/6-cliente.md`, and the pattern to copy: `client/src/game/base/escape-{sync,prompts,texts}.ts` with `client/test/escape-{sync,prompts}.test.ts`. The rules are in `shared/src/base/` (search `rewardChoice`, `readRewards`, `RewardEvent`), and the server that sends them is `server/src/rewards-director.ts` and `Game.useBase` in `server/src/game.ts`.

Write, all new files:

1. `client/src/game/base/reward-sync.ts`: holds the last `rw` snapshot rows read with `readRewards`, takes reward events, resets on a new round or map, and moves the reactor's needle between snapshots from the server's phase. No clock inside: take `now` as an argument.
2. `client/src/game/base/reward-prompts.ts`: the line to show for USE, from `rewardChoice`, with its distance so the caller can compare it with the other tables. The reactor's needle comes first, as in `Game.useBase`.
3. `client/src/game/base/reward-texts.ts`: notices for every `RewardEvent`, Portuguese, verbatim from `retomada/regras/access-power-defence.md` section 10 and `retomada/regras/escape.md` section 11. Where a text is missing there, write one in the same style and list it in the report. The switch over events must be exhaustive for the type checker.
4. Data for the HUD: active buffs with whole seconds left, the reactor's heat while hot, what the viewer carries. Empty at rest.
5. `client/test/reward-{sync,prompts,texts}.test.ts`, behaviour only.

Limits: do not edit any existing file. Reuse what `shared` exports, copy no rule or number from it. Do not use DOM or Three.js. English code, Portuguese UI. No commit, push, server or browser. Run your tests with `node --test client/test/reward-*.test.ts` and `node --run typecheck`.

End with a report: files, exported signatures, the calls the second half must add and where, texts you wrote yourself, what you did not verify.
