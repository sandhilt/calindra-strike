# Stage 6, client, second half: put the rewards on the screen

Goal: a player on the Base Militar finds and uses what every room holds, and plays the reactor's needle.

Done already: the pure logic (`client/src/game/base/reward-{sync,prompts,texts}.ts`), the views (`client/src/game/render/base-rewards.ts`, seen in the scenario explorer), the server. The MCP side is with another agent. Read `AGENTS.md`, `retomada/tarefas/6-cliente.md`, and how the hazards were wired in `client/src/game/client.ts` (`onHazards`, `updateHazards`, `hazardPressLine`, `onHazardEvent`): follow the same shape.

1. `client.ts`: push `m.rw` into `RewardSync`, build and dispose `RewardsView` with the map, set its quality, update it each frame, clear it on a new round or map.
2. USE line: the needle first, then the nearest of base, escape, hazard and reward, a tie going to the earlier one, as `Game.useBase` does. Extend `pickUseLine` instead of adding a second picker, and delete `pickRewardPrompt` if nothing uses it.
3. The needle: a bar in the HUD with the green zone, the needle moving between snapshots and the hits so far, only for the one who plays it.
4. HUD: chips for the active buffs with the seconds left, the reactor's heat while hot, the item in hand. Nothing at rest.
5. Slot 1 reads empty while the survivor's `primary` is the hammer, and the objective line tells them to get armed in the barracks (`Equipe-se no alojamento`) until they hold a gun or the first zombie rises.
6. Events: notices from `rewardNotice`, sounds from the ones `Sfx` has, placed in the world and through `CrowdGate`. A soft chime when the hidden find is near.
7. Tests for what is pure. Docs: `docs/features.md`, `docs/game-modes.md`, `docs/maps.md`, the Status list of `docs/zombie-mode.md`, one bullet in `FORK_CHANGES.md` under 2026-12-29.

Limits: nothing in `server/`, `shared/` or `tools/`. No new light, nothing heavy on `performance`. Portuguese on the screen, English in code and docs. No commit, push, server or browser. Run the related tests with `--test-concurrency=2` and `node --run typecheck`. Report files, choices, real test output, and what you did not verify.
