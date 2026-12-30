# Moving the military base from the 3D preview into the game

The preview (`preview/base3d.html`) is one player in one browser. In the game the server owns every rule, `shared/` holds the pure timelines, and the client only draws. Owner, 2026-12-29: move everything, with Codex, agy and Haiku subagents, and document it.

Each stage leaves the mode playable, with tests, docs, `FORK_CHANGES.md` and its own commits.

| Stage | What | State |
| --- | --- | --- |
| 1 | The base as a real map (`base`): surface, bunker, ducts, S1 to S4, mine. Lifts on the server clock. Leaving = reaching the helipad after the reboot | done, seen in the explorer by day and night |
| 2 | How a round opens: scattered on foot on a lovely day, one player falls ill and turns, the horde follows, night falls and stays | done, not yet seen in a browser |
| 3 | Barriers and power: doors, hatches, fire shutters, panels, blackout, called lift, zombies cannot ride it. Cards come here too, since the doors need them | server done (`base-director.ts`) and doors drawn. In progress: client (`tarefas/3-cliente.md`) and bots |
| 4 | The escape: turrets, Code Red, helicopter, parts, fuel, satellite, civilians | brief in `tarefas/4-fuga.md`. Rules of all but the helicopter done in `shared/src/base/`. In progress: places on the map, models, helicopter rules. Then the director, snapshot, client and bots |
| 5 | Hazards: short circuit, radiation spill, flood and diving, quake, lava, shock, duct events, mines, lightning, nitrogen, falling aircraft, contamination, damage icons | rules of flood, fire seal, quake, lava, radiation and shock in progress |
| 6 | Cards, equipment, guns and rewards, hidden finds, patients, the reactor game | |
| 7 | Looks and sound: models, vehicles, signs, weather pool, station, two-way radio and interference, zombie talk, fly-overs | |
| 8 | Bots for all of it, MCP tools and `get_state`, play skill and its mirror, player docs | |

## Shape

- `shared/src/maps/base/`: the map, one file per area. Places that rules need are fields of `MapDef`, never numbers repeated in the server.
- `shared/src/base/`: one pure module per system. Each has a state type (a discriminated union), a `step...(state, input, tick)` that answers the next state and its events, and a test. Randomness comes in as an argument.
- `server/src/base-director.ts`: owns the state of all systems, steps them once a tick and turns their events into damage, messages and snapshot fields. `Game` calls it and keeps its own rules.
- Everything a player does at a place (doors, panels, fuel, repair, cards) is one table of interactions: place, reach, hold time, who may, prompt. USE picks the nearest one that applies.
- What blocks movement and can change (doors, hatches, shutters, rubble) is a barrier with a fixed box and an index. The snapshot carries which ones are open, and `CollisionWorld` parks the open ones, as it does with lift doors.

## Oracle

`oracle/solids.json` and `oracle/layout.json` are exported from the approved preview (v23). `node retomada/oracle/compare.mjs base` compares the built map with it on a voxel grid.

`regras/` holds the exact numbers and behaviour of each system, read from the preview code.

## Decisions where the preview and the design differ

- The reboot is held for 3 s and starts again when released or hurt, as the mode already does. The preview's single press is dropped.
- One life a round, as the mode already does. The preview's respawn in the bunker is dropped.
- The base ends by its 8 minute clock. The escape needs the reboot first.
- Everything that breaks starts whole again each round: doors, lifts, fires, leaks and floods. The preview carried them over.
- Nothing breaks during the calm.

## Found on the way

- `move_to` at the terminal's own point answers the storey below (`NavGrid.standTarget` uses plain `nearest`). Fix it with the MCP work of stage 8.
- Survivor bots reboot the base but do not leave by the helipad within a minute. Check it in stage 4.
- The vehicle gates are fixed and shut. They open when the desert around the base becomes playable, with the mines of stage 5.
