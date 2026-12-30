# Stage 5, client: the hazards in a match

Goal: a player on the Base Militar sees, hears and survives the hazards, and understands what is hurting them.

Do this after `4-cliente.md` is committed: it touches the same files. Follow `client/src/game/base/escape-sync.ts` and the way it is wired.

Server side, done: snapshot `hz` (`readHazards(rows, map.hazards)` in `shared/src/base/hazard-wire.ts`), event `{ k: 'hazard', ev: HazardEvent }`, `harm.cause` and `kill.env` with the hazard causes, `PlayerState.pace` (the client already walks with it). Views, done: `HazardsView` (`render/base-hazards.ts`), driven in `client/src/debug/scenario-hazards.ts`.

1. `hazard-sync.ts`: rows to `HazardPictures`. Ages run on between snapshots from the server clock, so nothing jumps.
2. Rubble goes into `setHulks` together with the escape's solids. One place builds that list, in the order of `Game.syncEscape`.
3. Prompts from `hazardChoice` by the same nearest rule as `Game.useBase`: base, then escape, then hazards, each only when nearer.
4. Notices with the texts of `retomada/regras/hazards.md`, verbatim. The countdown to a sealed room, and the seconds left inside one.
5. HUD: air while under water, radiation dose and cold above zero, as small meters that hide at rest. An icon for each new `harm` cause in the existing table, and words for the kill feed.
6. Sounds made at runtime, with the existing crowd rule: Geiger clicks by dose rate, fire, sprinklers, rushing water, rumble, arc, hiss, thunder at the strike, mine beep and blast.
7. A shake of the view in the quake, off under reduced motion.
8. MCP: `get_state.base.hazards` (what runs, where, how far, the way out of a sealed room), the `use` tool's description, both copies of the play skill.
9. Docs: `docs/features.md`, `docs/game-modes.md`, `docs/play-with-ai.md`, `FORK_CHANGES.md`.

Limits as in `4-cliente.md`. Nothing heavy on `performance`.
