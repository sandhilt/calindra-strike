# Fecha Negócio: fix the review findings and tune the mode

Goal: the VIP mode (`feat/fecha-negocio`, worktree `calindra-strike-fecha-negocio`) is correct, both sides win their share of rounds, and it is ready to merge.

Read: `AGENTS.md`, the mode's section in `docs/game-modes.md`, `IDEIA-FECHA-NEGOCIO.md` and any notes in the worktree. Line numbers below are from commit `dac31f07`.

## Findings, each with a failing test first

1. Bots get stuck on the upper floors of the Shopping (`server/src/bot.ts` 799, 937-943, 1009-1031, 1278-1285). Reproduce with bot-only matches on both Shopping maps, find the cause, fix it there.
2. `fillBots` can remove the bot that is the live VIP (`server/src/game.ts` 1322-1326). Never pick the VIP while the round plays.
3. The VIP's suit replaces the player's outfit for good (`client/src/game/client.ts` 1324, `render/avatar.ts`). The outfit returns when the turn ends.
4. A reconnect resets `vipTurns` (`server/src/game.ts` 1172-1176), so somebody can be the VIP twice in a row. Keep the count with the token.
5. `dealBanner` can show an undefined title.
6. `perceive` hides the VIP from an omniscient agent.
7. The round-end sound reuses another mode's. Check that it fits what happened and that the text and the sound agree.

## Tuning

- Rivals do not know where the VIP is at all times: they learn it by sight and sound like any enemy.
- Rivals do not land near the escort's base.
- The VIP bot waits about 3 s for its escort before it leaves.
- `DEAL_EXIT_MIN_SHARE` between 0.75 and 0.8.
- Signing holds 3 to 5 s, with a clock of 45 to 60 s.
- Target: with bots only, each side wins 40% to 60% of the rounds on every map, over at least 60 rounds a map. Report the table before and after. Run at most two matches at a time.

## Limits

- Work only in `/home/sandhilt/workspace/calindra-strike-fecha-negocio`. Other agents work in other worktrees on the same machine: `--test-concurrency=2` at most.
- Do not merge `main`, do not change the protocol number, do not delete the idea file.
- No commit, no push, no server, no browser. Write files as you go.
- Docs, `FORK_CHANGES.md` and tests in the same change. `node --run typecheck` and the tests near the change pass.
- Report: each finding with its cause and its test, the tables, what you did not verify.
