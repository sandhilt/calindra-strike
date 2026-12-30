# Fix what the server review of the Base Militar found

Goal: a round of processo zumbi on the Base Militar has no dead end and no leftover state before players test it.

Read `AGENTS.md` and `retomada/tarefas/revisao-servidor.md` (Portuguese). Fix findings 2, 4, 5, 6, 7, 8 and 9. Finding 1 waits for the merge into main, which renumbers the protocol. Finding 3 is fixed in another worktree.

Decisions:

- 2: picking up a part while carrying another swaps them: the carried one lands where the person stands. The prompt must say so: change the shared choice in the way the client can read, and name the text in the report. Do not edit `client/`.
- 4: going back to warmup or to another map resets all the directors and their collision, on every path (everybody leaves, match ends, map changes).
- 5: somebody fallen in the infection takes no harm from the base, whatever the cause.
- 6: a frozen zombie does nothing: no door, no civilian, no bite.
- 7: the locker cures a cough from contamination as well as the scratch meter. A cough from a bite stays as it is. Read what `docs/game-modes.md` promises first, and keep Sala de Servidores unchanged.
- 8: no hazard answers USE before the first zombie rises. The server refuses, and `hazardChoice` or its state lets the client hide the prompt.
- 9: a leaver's queue exists only during the escape, and the cans in a round have a limit named in a constant.

First write the failing test for each one, next to its neighbours in `server/test/` or `shared/test/`, then fix at the cause. Update the docs a fix changes and add one bullet to `FORK_CHANGES.md` under 2026-12-29. Do not touch `client/`, `tools/` or `server/src/bot*.ts`. No commit, push, server or browser.

Run only the related tests with `--test-concurrency=3`, and `node --run typecheck`. End with a report: each finding, the cause, the fix, the test, and what you did not verify.
