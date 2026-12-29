Goal: design a new game mode and map for Calindra Strike (this repo). READ ONLY: do not edit, create or delete files, do not commit. Read AGENTS.md, docs/game-modes.md, docs/maps.md (Maps entry) and the code before answering.

The owner's request (Portuguese, verbatim): "modo zumbi, (processo zumbi) task manager force. objetivo de sobreviver e reiniciar o sistema, mapa com sistema de dutos e alarmes falando que o cachorro que come branch está solto. Tsunami de zumbis é o nome do outro time."

Fixed reading: survivors ("Task Manager Force") against the team "Tsunami de zumbis" (zombie processes). Survivors must survive and then reboot the system. New map with a crawlable/walkable duct system, and alarms announcing that the branch-eating dog is loose. UI text Portuguese, code English. No external assets.

Constraints: reuse the round, team, elimination, use-key and bot code in server/src/game.ts and server/src/bot.ts. Pure deterministic rules in shared/src/. Every team/mode-dependent path must be found. Player hulls: stand 72, crouch and prone 20, see shared/src/constants.ts and stance.ts. Bots use server/src/nav.ts grid.

Answer in at most 900 words, with file:line evidence:
1. The round as a discriminated union state machine: states, transitions, tick-order ties, disconnects, late joins, warmup, a lone human with bots.
2. Infection or not, how many zombies start, whether zombies respawn, zombie stats and weapon (existing hammer?), and why it is fair with 2, 4 and 10 players. Keep it small.
3. Reboot objective: where, how long, what interrupts it.
4. Every existing place that will break or misbehave with a new team mode whose sides are asymmetric (autobalance, realms names, buy menu, airdrops, loot, first blood, respawn, idle, spectators, bots, MCP). This list is the most valuable part.
5. Whether the nav grid can route bots through ducts of a given height, and the minimum duct size that works without changing nav.
6. Map layout sketch with coordinates for a compact server-room map.
7. The three biggest risks.
