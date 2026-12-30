# Stage 4, server: the escape director

Goal: on the Base Militar, survivors of processo zumbi leave by helicopter. The pure rules exist in `shared/src/base/`. This task joins them into one server class, its USE table and its wire format. It does not touch `game.ts`: the wiring comes after.

Read: `AGENTS.md`, `retomada/tarefas/4-fuga.md` (wins over the rest), `retomada/regras/escape.md`, `server/src/base-director.ts` and `shared/src/base/interactions.ts` (the style to follow), and the modules `turrets, code-red, satellite, aircraft, civilians, helicopter-supplies` in `shared/src/base/`, with their places in `shared/src/maps/base/escape.ts` (`MapDef.rescue`).

`shared/src/base/helicopter.ts` is being written by Codex in `../calindra-strike-zombie-map` (brief `4-helicoptero-codex.md`). Do everything else first. When that file exists, copy it and its test here and join it. If it does not exist when the rest is done, say so in the report and stop there; do not write your own.

## Files

1. `shared/src/base/escape-interactions.ts`: what USE does for one person at an escape place, nearest first, same shape as `useChoice`, with the same `rival` distance. Places: turret console (toggle), jammed turret (restart), Code Red post, satellite, part, fuel tank (fill), can on the floor (take), pad (repair, pour, last call, in that order of need), civilian (call). The client and the bots ask the same function, so it reads only state that is on the wire.
2. `shared/src/base/escape-wire.ts`: `escapeRows(state)` and `readEscape(rows, defs)`, compact rows both ways, only what is not at rest. Everything the views need: turret yaw, pitch, heat, jam, live; consoles; Code Red cooldown and alarm; satellite; parts and cans (floor place or carrier id); fuel percent; civilians (place, status, guide); helicopter; crashes; flyovers. Round positions to integers and angles to 2 decimals. A round at rest costs one short row.
3. `server/src/escape-director.ts`: `EscapeDirector` owns the states. `reset(random)`, `step(input)`, `use(player, rival)`, `interactionFor(player, rival)`, `leave(id, at)` (death or leaving: drops part and can, frees the guide), `snapshot()`, and the read-only views the bots need. It imports no `Game`, reads no clock and takes `random` as an argument.
4. Tests: `shared/test/base-escape-interactions.test.ts`, `shared/test/base-escape-wire.test.ts` (round trip), `server/test/escape-director.test.ts`.

`step` answers `{ events, harm, orders }`:
- `events`: typed events for the wire, codes and numbers only.
- `harm`: `{ target: number, damage, cause }[]`. The game applies it. Turret damage, crash impact, wreck fire and the helicopter's blast come out here, never as a change to a player.
- `orders`: what other systems must do, for instance `{ kind: 'shut-grilles' }` from Code Red. The base director executes it.

Player ids are numbers in the game and strings in the rules: convert in one place.

## Rules for the match

- Nothing breaks, falls or fails before the first zombie rises (`active: false`).
- Turrets shoot only zombies who are awake. The caller gives `hasLineOfSight`.
- Turret targets come from every living zombie, person or bot alike.
- One satellite user at a time. One part and one can per person.
- Everything a carrier holds falls where they stood.
- 60 ticks a second, up to 20 players: no allocation storm. Measure one `step` with 20 players and 8 turrets and report it.

## Ground rules

- Work in `/home/sandhilt/workspace/calindra-strike-zombie`. Another agent writes the hazard director there: do not touch `server/src/hazard-director.ts`, `shared/src/base/hazard-*` or `shared/src/base/hazards/`. In `shared/src/index.ts` add only your own export lines.
- Do not edit the finished rule modules. If one has a bug, write a failing case in the report.
- No commit, no push, no server, no browser. Do not touch other worktrees.
- Write files as you go, so a stopped run leaves something useful.
- Check with your own test files (`node --test <files>`) and `node --run typecheck`.
- Report: files, signatures, choices the brief left open, the measured cost, what you did not verify.
