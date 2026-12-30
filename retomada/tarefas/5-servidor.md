# Stage 5, server: the hazard director

Goal: the Base Militar is dangerous by itself in processo zumbi. The pure rules of eleven hazards exist in `shared/src/base/hazards/`, and their places in `shared/src/maps/base/hazards.ts` (`BASE_HAZARDS`). This task joins them into one server class and its wire format. It does not touch `game.ts`: the wiring comes after.

Read: `AGENTS.md`, `retomada/regras/hazards.md` (numbers, schedules, sections 14 to 17 for how systems meet), the owner's decisions on hazards in `retomada/design.md`, `server/src/base-director.ts` (the style to follow) and every module in `shared/src/base/hazards/` with its test.

## Files

1. `shared/src/base/hazard-wire.ts`: `hazardRows(state)` and `readHazards(rows, places)`, compact rows both ways, only what is not at rest. Water level must be exact, because the client predicts `wadeSpeed` from it.
2. `shared/src/base/hazard-interactions.ts`: what USE does at a breaker, the flood valve or any other place the rules name, nearest first, same shape as `useChoice` in `interactions.ts`, with `rival`.
3. `server/src/hazard-director.ts`: `HazardDirector` owns the states. `reset(random)`, `step(input)`, `use(player, rival)`, `interactionFor(player, rival)`, `forget(id)`, `snapshot()`. It imports no `Game`, reads no clock and takes `random` as an argument.
4. Tests: `shared/test/base-hazard-wire.test.ts`, `shared/test/base-hazard-interactions.test.ts`, `server/test/hazard-director.test.ts`.

`step` answers `{ events, harm, orders }`:
- `events`: typed events for the wire, codes and numbers only.
- `harm`: `{ target: number, damage, cause }[]`, applied by the game. `cause` is what the damage icon shows.
- `orders`: what other systems must do: `blackout`, `seal-room`, `open-room`, `contaminate` (the person starts to cough), `freeze`.

## Rules for the match

- Nothing happens in the calm. Hazards start after the first zombie rises.
- One schedule for the round, drawn from the injected random. Keep the preview's gaps, and never start two of the big ones (quake, lava, flood, fire seal) in the same second. Quake and lava may overlap.
- A blackout can start by itself: `retomada/regras/access-power-defence.md` has the numbers.
- Hazards hurt zombies too where the rules say so. Nobody is credited.
- People and bots are treated alike.
- Rubble is a set of fixed boxes with an index, on or off.
- 60 ticks a second, up to 20 players. Measure one `step` with 20 players and everything active, and report it.

## Ground rules

- Work in `/home/sandhilt/workspace/calindra-strike-zombie`. Another agent writes the escape director there: do not touch `server/src/escape-director.ts`, `shared/src/base/escape-*` or `shared/src/base/helicopter.ts`. In `shared/src/index.ts` add only your own export lines.
- Do not edit the finished rule modules. If one has a bug, write a failing case in the report.
- No commit, no push, no server, no browser. Do not touch other worktrees.
- Write files as you go, so a stopped run leaves something useful.
- Check with your own test files (`node --test <files>`) and `node --run typecheck`.
- Report: files, signatures, choices the brief left open, the measured cost, what you did not verify.
