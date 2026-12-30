# Stage 6, client: the rewards in a match

Goal: a player on the Base Militar finds and uses what every room holds, and plays the reactor's needle.

Do this after `5-cliente.md` is committed: it touches the same files. Follow the hazards' sync and its wiring.

Server side, done: snapshot `rw` (`readRewards(rows, map.rewards)`), event `{ k: 'reward', ev: RewardEvent }`, `harm.cause` and `kill.env` with `dog`. People start with the sidearm alone (`primary` is the hammer).

1. Draw: guns in the lockers (the game's own weapon models, gone while restocking), caches, the hidden find with a soft glow, boron and reagent, the being in its tank, the reactor's core glowing with the heat, patients on the first beds, the dog (`base-dog.ts`) following its friend with a smooth blend.
2. Prompts from `rewardChoice`, by the same order as `Game.useBase`: the needle first, then the nearest of the four tables.
3. The needle: a bar with the green zone, the hits, and the needle moved by the server's phase between snapshots.
4. HUD: active buffs as small chips with the seconds left, the reactor's heat while hot, what the viewer carries. Hidden at rest.
5. Slot 1 reads empty while `primary` is the hammer, for survivors only.
6. Notices with the texts of `retomada/regras/access-power-defence.md` 10 and `escape.md` 11, verbatim. The find chimes softly when near.
7. MCP: `get_state.base.rewards`, the `use` tool's description, both copies of the play skill, and a way to play the needle.
8. Docs: `docs/features.md`, `docs/game-modes.md`, `docs/maps.md`, `docs/play-with-ai.md`, `FORK_CHANGES.md`.

Limits as in `4-cliente.md`.
