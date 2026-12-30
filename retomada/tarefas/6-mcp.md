# Stage 6, agents: the rewards in the MCP, and `move_to` between storeys

Goal: an agent playing the Base Militar perceives and uses what a person can, and walks to the right storey.

Read `AGENTS.md`, `docs/bots-and-mcp.md` (move_to snap, MCP senses), `tools/mcp/base.ts`, `tools/mcp/view.ts`, `tools/mcp/tools.ts`, `tools/test/base-prediction.test.ts`, and the rewards' rules in `shared/src/base/` (search `rewardChoice`, `readRewards`).

1. New file `tools/mcp/rewards.ts`: turns the snapshot's `rw` rows into `get_state.base.rewards`: the nearest places that USE would answer with distance and what they give, active buffs with seconds left, what the agent carries, the reactor's heat and, while the needle runs, its position, the green zone and the hits. Only what a person in the same place could see or hear. Leave out empty parts.
2. Connect it with the fewest lines possible in the existing files. Another agent is adding `base.hazards` to the same places, so keep your edits small and do not reorder anything.
3. The needle must be playable: say whether the existing `use` tool can hit the green zone given the delay of a call. If it cannot, add the smallest option to `use` that waits for the zone within a time limit. It must press through the same input a person uses, with no privilege.
4. `move_to` to a point on an upper or lower storey answers the storey below, because `NavGrid.standTarget` (`server/src/nav.ts`) uses plain `nearest`. Fix it at the cause, so the storey nearest to the asked height wins. Bots call the same grid, so check every caller and keep their results on maps with one storey.
5. Tests in `tools/test/` and `server/test/`: one on the Base Militar for the storey, one for `base.rewards`, one for the needle.
6. Text: the description of `use`, `docs/play-with-ai.md`, and one short section in `.claude/skills/play-calindra-strike/SKILL.md`, copied byte for byte to `skills/play-calindra-strike/SKILL.md`.

Limits: edit nothing in `client/`, nor `server/src/game.ts`, `server/src/bot*.ts`, `shared/`. Do not commit, push, start a server or a browser. English code and docs. If a command is denied, go on and say so.

End with a report in `retomada/tarefas/6-mcp-relatorio.md`: files, decisions, tests run with their result, what you did not verify.
