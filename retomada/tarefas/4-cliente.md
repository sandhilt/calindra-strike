# Stage 4, client: the player sees and works the escape

Goal: a survivor on the Base Militar can call the helicopter, keep it working, bring the civilians and leave, knowing at each moment what is missing.

The server side runs: snapshot field `es` (`EscapeRows`, read with `readEscape(rows, map.rescue)` in `shared/src/base/escape-wire.ts`), the escape events in `GameEvent` (`EscapeEvent`, field `k`), the private event `harm`, and `env` on `kill`. The views exist and are not connected: `TurretsView` (`client/src/game/render/base-turrets.ts`), the helicopter and wrecks (`base-helicopter.ts`), `EscapePropsView` (`base-escape-props.ts`). `client/src/debug/scenario-escape.ts` shows how each is built and updated. Follow the way stage 3 was done: `client/src/game/base/{sync,texts,prompts,blackout}.ts` and where `client.ts` calls them.

Read: `AGENTS.md`, `retomada/tarefas/4-fuga.md`, `retomada/regras/escape.md` (Portuguese texts, sounds), `docs/client.md`.

## What to do

1. `client/src/game/base/escape-sync.ts`: rows to view, positions and turret angles interpolated between snapshots, ticks to seconds. It gives the world the hulks (`CollisionWorld.setHulks(view.solids)`) for the client's prediction, on every snapshot, as `sync.ts` does with doors. Reset on a new round and on leaving the map.
2. Draw it: turrets with shots and smoke, consoles, Code Red posts, dish, tanks, cans, parts, helicopter with its rotor starting and stopping gradually, wrecks, flyovers. The views build only on a map with `rescue`. Quality changes and `dispose` reach them.
3. Civilians: the game's own `Avatar` in lab coats (`uniforms.ts`), walking when they move, standing when they wait, hidden once aboard or lost.
4. Prompts: the nearest place across `useChoice` (base) and `escapeChoice` (escape), in the same order the server uses in `Game.useBase`: the terminal's distance limits both, and the escape wins only when nearer than the base's choice. What a prompt needs must be on the wire.
5. One HUD line for survivors saying the next missing thing, in this order: reboot, call the helicopter (Code Red), satellite down, repair with which part, fuel percent, civilians left, board. During the last call it counts the seconds. Zombies do not see it.
6. Notices and sounds for the events, through the existing notice, radio line and `Sfx` paths. All sound is synthesized at runtime. A crowd rule: the same sound at most a few times a second, quieter with distance.
7. `harm`: a small icon and word for the cause near the health bar for 1.5 s. Causes: turret, crash, fire, blast. Make it a table, since stage 5 adds more.
8. Kill feed: `env` names what killed the victim.
9. MCP: `get_state.base.escape` with what is missing, the nearest USE place and what is carried (`tools/mcp/base.ts`), the description of the `use` tool, and the play skill in both copies.
10. Docs in the same change: `docs/features.md`, `docs/controls.md`, `docs/game-modes.md` (a topic "Escape by helicopter" next to the base topic), `docs/play-with-ai.md`, `docs/debug-mode.md` if the explorer changes, and one line in `FORK_CHANGES.md`.

## Limits

- Game text in Portuguese, code, comments and docs in English.
- No light, no shadow pass, nothing heavy on `performance`: a profile column, never a branch on the tier name.
- Client logic that can be pure is pure and tested in `client/test/`. Test at least the sync, the HUD line and the prompt order.
- Work in `/home/sandhilt/workspace/calindra-strike-zombie-map`. Others work there: agy writes `client/src/game/render/base-hazard*.ts`, a Haiku edits `server/src/bot.ts` and the bots' part of `game.ts`. Do not touch those files.
- No commit, no push, no server, no browser: the main session looks at it in the browser.
- Write files as you go. Check with your tests and `node --run typecheck` (ignore errors in `base-hazard*.ts`).
- Report: files, what each number of the list got, what you left out, what you did not verify.
