# Stage 6 report: Base Militar rewards in MCP and `move_to` between storeys

## Files

Added:
- `tools/mcp/rewards.ts` — converts `rw` snapshot rows into `get_state.base.rewards` (omitting empty parts and returning `null` when empty), plus `reactorNeedleFor`, `needleInGreen`, and `rewardChoiceFor`.
- `server/test/nav-base-storey.test.ts` — verifies `NavGrid.standTarget` on Base Militar (`S1` at `(0, -200, 0)` despite the pillar blocking the closest column over `S2`), fallback to another floor in range (`Shopping`), and unchanged results on a single-storey map (`Escritório`).
- `tools/test/rewards.test.ts` — verifies `base.rewards` visibility/omission rules, `rewardChoice` agreement, zombie exclusion, `use` on a barracks locker, and `use({ green: true })` for the reactor needle (waiting outside green, pressing `BTN.USE` inside green, releasing on outcome, pressing immediately when already in green, timeout without pressing, game-end interruption, and error without an active needle).

Edited (minimal diffs, no reordering):
- `tools/mcp/base.ts` — accepts optional `rewardRows` and `zombie = false`, passes `zombie` to `useChoice` and `describeRewards`, and spreads `rewards` only when non-null.
- `tools/mcp/view.ts` — stores `m.rw` on `WorldView.rewards` and passes `v.rewards` and `v.match.mode === 'zumbi' && me?.[3] === ZOMBIE_TEAM` to `describeBaseState`.
- `tools/mcp/session.ts` — adds `'reward'` to `UseObjective`, optional `green = false` parameter to `GameSession.use`, `isZombie`, and `watchRewardUse`.
- `tools/mcp/tools.ts` — adds `green: { type: 'boolean' }` to `use` and updates its description.
- `server/src/nav.ts` — updates `NavGrid.standTarget` to prefer `this.nearest(x, y, z, y - 24)` when it lies within `NAV_SNAP_UNITS`, falling back to `this.nearest(x, y, z)`.
- `docs/play-with-ai.md` — documents `base.rewards` and `use({ green: true })`.
- `.claude/skills/play-calindra-strike/SKILL.md` and `skills/play-calindra-strike/SKILL.md` — identical byte-for-byte short section `### Base Militar: rewards and reactor needle`.

Not touched: `client/`, `server/src/game.ts`, `server/src/bot*.ts`, `shared/`, `FORK_CHANGES.md`.

## Decisions

1. **Visibility rules for `base.rewards`:**
   - `places`: only places that `USE` would answer right now within their shared reach/height limits (sorted by exact distance, matching `rewardChoice` tie-break order). Lockers/caches on cooldown, unavailable non-barracks/non-kit places during calm, distant boons, distant floor items, patient beds, and other players' dogs are excluded.
   - `buffs`: only the agent's own active buffs, in seconds left (0.1 s precision).
   - `carried`: only reactor items carried by the agent.
   - `reactor`: `state` (`calm` | `hot`) and `heat` (0.1 precision) when hot or heat > 0; `needle` (`station`, `position`, `green: { start, end }`, `hits`, `hitsNeeded`) only while the agent itself is the operator.
   - Zombies receive no `places`, `buffs`, `carried`, or `needle`.
   - Empty fields are omitted; when all fields are empty, `base.rewards` itself is omitted.

2. **Needle playability with `use`:**
   - The existing `use` tool cannot hit the green zone for two reasons: (a) `useObjective` rejected all calls in `zumbi` mode when no loot bag was in reach (`isEliminationMode('zumbi') === true`), and (b) `angularRate(heat, hits)` runs from `2.28` rad/s (`heat = 12, hits = 0`) to `4.3` rad/s (`heat = 100, hits = 2`), so at the middle of the bar the `REACTOR_ZONE = 0.2` crossing takes `93–175 ms` and the full accepting window including `REACTOR_GRACE_SECONDS = 0.1` (±100 ms) is only `293–375 ms` — shorter than a typical agent tool-call round-trip.
   - Added the minimal `green?: boolean` option to `use`. While waiting, `ActionOverlay.use` stays `false`; as soon as a snapshot (`20 Hz`, 50 ms) shows `needlePosition(phase)` inside `[green, green + REACTOR_ZONE]` (the visible green band, max step `~0.108 < 0.200` per snapshot at top speed), it sets `this.actions.use = true` to emit a normal fresh `BTN.USE` press through the same input path a person uses, with no privilege.

3. **`NavGrid.standTarget` across storeys:**
   - `standTarget` called plain `nearest(x, y, z)` (`minY = -Infinity`), which stops at the first search ring containing any node with `n.y <= y + 24`. If a pillar/wall/slab edge removed the asked storey from `r = 0` while the storey below remained open at `r = 0`, `standTarget` returned the storey below instead of the asked storey at `r = 1` within `NAV_SNAP_UNITS` (72 units).
   - Fixed by checking `this.nearest(x, y, z, y - 24)` first and using it when within `NAV_SNAP_UNITS`, otherwise falling back to `this.nearest(x, y, z)` (preserving `wrong-floor` behavior when the asked floor has no node in range and preserving `n.y <= y + 24` for `Forja` core tests).
   - Checked callers: `BotBrain.repath` and `BotBrain.pickShelter` already pass `minY = s.y - REACH_MAX_HEIGHT_UNITS` for ground starts and call `nearestOnFloor` for goals; `BotBrain.leaveLava` and `drop-spot.ts` call `nearest` directly; only `judgeMoveTo` (`tools/mcp/session.ts`) calls `standTarget`. Single-storey maps keep identical results.

## Tests run and result

No terminal tool was permitted in this environment, so no commands were run (no `npm test`, `npm run typecheck`, `git`, `ls`, `grep`, or `cp`). The lead should run:
- `node --run test` (especially `server/test/nav-base-storey.test.ts`, `server/test/nav-lift-exit.test.ts`, `tools/test/rewards.test.ts`, `tools/test/session.test.ts`, `tools/test/mcp-actions-cover.test.ts`, `tools/test/play-skill-copies.test.ts`)
- `node --run typecheck`

## What was not verified

- Runtime test execution and TypeScript typechecking (no shell available here).
- Byte-for-byte comparison via CLI between `.claude/skills/play-calindra-strike/SKILL.md` and `skills/play-calindra-strike/SKILL.md` (both received the exact same edit text).
- Live match / WebSocket server test of `use({ green: true })` against real snapshot timing, `Base Militar` latency, and `move_to` across all storeys.
- Conflict check against the concurrent `base.hazards` branch/edits (all edits to `tools/mcp/base.ts`, `tools/mcp/view.ts`, `tools/mcp/session.ts`, and `tools/mcp/tools.ts` were kept minimal and in place).
- `FORK_CHANGES.md` was left untouched (outside the kickoff scope; the lead can record the change when merging).
