# Stage 4, bots, second part: they must be able to finish the escape

Goal: on the Base Militar survivor bots win 25% to 60% of bot-only rounds by taking off, and no round stalls.

Read `AGENTS.md`, `docs/bots-and-mcp.md`, `retomada/tarefas/4-bots.md`, `server/src/bot-escape.ts`, and in `server/src/bot.ts` `startCardErrand`, `cardLockedFloors`, `escapeGoal`, the lift steps and the escort.

## What is known

`node retomada/tarefas/bot-rounds.mjs <seed> base safe` plays rounds where no survivor falls ill or dies. Without `safe` it is the real match. It prints milestones in seconds after the first zombie, who stood every 20 s, and each bot's job when a round is cut.

- In `safe`, 0 of 6 finished rounds reach take-off. They end by the 480 s clock with civilians still waiting. The first civilians board at 80 to 130 s, then hardly any. Fuel is poured by about 130 to 290 s.
- Bots with a `call-civilian` job on S3 or S4 walk about the ground floor for a long time. Those lifts ask for the yellow and the command card (see the cards table in `retomada/design.md`).
- Free bots with a `guard` job stand at (2300, 0, -520), far from the pad.
- The breakdown comes at 310 to 350 s, so a slow escape gets slower.
- In the real match survivors go from 5 to 1 between 100 and 200 s. On `servidores` the same script gives 8 wins in 18.
- Player `H` never moves, so there are four working survivors.

## Work, in this order

1. In `safe`: find why each civilian is not fetched, with a trace of one bot's trip, and fix the cause in the bots. Look at the whole trip: which card, where it lies, who fetches it, lift down, walk, call, lift up with the followers, stairs to the pad. Bots who hold a card go where it opens. Several civilians on one trip when they are on the way. If a rule or the map makes a trip impossible, stop and report it.
2. Goal of step 1: at least 8 of 10 `safe` rounds take off, most of them before 300 s.
3. Then the real match. Survivors equip on the way: they take the kit, the serum and the ammunition when near (`RewardsDirector.interactionFor`, `game.ts` already routes USE). They travel in pairs when they go underground. A guide defends its followers.
4. Only then tune, and only bot behaviour, bot skill in this mode and `ZOMBIE_*` or `INFECTION_*` values that apply to maps with `MapDef.escape`. The owner's rules do not change: every living civilian must board, the fuel, the breakdowns and the satellite as in the v23 table. `servidores` keeps 30% to 60%.
5. Tests: `server/test/bot-escape.test.ts` with pure cases for `escapeDemands` and `dealEscapeJobs`, and one scene for each cause you fixed.
6. Docs: `docs/bots-and-mcp.md`, `FORK_CHANGES.md`.

## Limits

- Work only in this worktree. Do not touch `client/`, `shared/src/maps/`, other worktrees. No commit, no push, no server, no browser.
- At most two match scripts at a time, `--test-concurrency=2`. A tick stays under 1 ms on average with 12 players.
- Write files as you go.
- Report: each cause with its fix, tables of `safe` and real rounds over at least 10 rounds with fresh seeds, the test output, and what you did not verify. A goal you did not reach is reported as not reached.
