# Stage 4, bots: survivors leave by helicopter

Goal: survivor bots finish a round on the Base Militar alone. Today they walk to the pad and wait there, and nobody ever leaves, because the round is now won at the take-off.

Read: `AGENTS.md`, `retomada/tarefas/4-fuga.md`, `docs/bots-and-mcp.md` (the topics on processo zumbi and the Base Militar), `server/src/bot.ts` (`pickProcessGoal`, `BaseSystems`, `doorStep`, `errandStep`, `liftStep`), `server/src/escape-director.ts` (`state`, `places()`, `interactionFor`), `shared/src/base/escape-interactions.ts`, and `Game.zombieBotEnv`, `Game.runBots`, `Game.useBase`.

## What to do

1. `BotEnv.escape`: a read-only view of the escape (the `EscapeDirector` fits an interface you write next to `BaseSystems`).
2. One pure function that answers what is missing now and one that deals the jobs, one bot per job, nearest first, stable from tick to tick (a bot keeps its job until it is done or impossible). Put them in a new file `server/src/bot-escape.ts`. Jobs: Code Red, satellite, part, repair, fuel can (fill, carry, pour), civilians, press for the last call. A person already doing a job counts as doing it.
3. Before the reboot, after the first zombie rises: one bot raises Code Red, since the helicopter needs time, and the others hold the terminal as today. After the reboot the jobs run and the free bots guard the pad.
4. Civilians underground: walk to them with the doors, cards and lifts the bots already use, call them, and go back to the pad at a pace they can follow. A guide must not leave them behind at a shaft: wait at the arrival floor and call the cab. If a civilian cannot be reached within a minute, try another, and come back later.
5. The last call is pressed when nothing is missing. All living survivor bots stand on the pad then.
6. An overheated turret in the way of a bot with nothing else to do gets restarted.
7. Bots press USE once and wait, as `press` does. The satellite needs two presses at the peaks of the signal: a bot hits them with a small error, not perfectly.
8. Zombie bots also claw civilians when one is nearer than any survivor.

## Proof

`server/test/bot-escape.test.ts` for the pure functions and a few short scenes. Then whole matches: `node retomada/tarefas/bot-matches.mjs <seed>` is in `../calindra-strike-zombie/retomada/tarefas/` and in this worktree. Run at least six seeds, two at a time. Goal: survivors win between 25% and 60% of the rounds, by take-off, and no round stalls. Tune the bots, never the rules. Report the table.

## Limits

- Work in `/home/sandhilt/workspace/calindra-strike-zombie-map`. Others work there: agy writes `client/src/game/render/base-hazard*.ts`, a Haiku writes the client. Edit only `server/src/bot.ts`, `server/src/bot-escape.ts`, the bots' part of `server/src/game.ts`, their tests and `docs/bots-and-mcp.md`.
- A step with 20 players stays under 1 ms on average. Report the ms per tick the match script prints.
- No commit, no push, no server, no browser. Write files as you go.
- If a rule module has a bug, write the failing case in the report. Do not edit it.
