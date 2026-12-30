# Stage 7: rules for every part

Bring what the approved preview does into the real game. The preview is `retomada/preview/base3d.html` (v23) with its sources beside it, and `retomada/regras/*.md` says what each thing does with line numbers. Port it: the texts are verbatim, the numbers stay, the sounds use the same synthesis. `retomada/design.md` holds the owner's decisions and wins over the code. Read `AGENTS.md` and the `docs/` file of each subsystem you touch.

- Many players: what everybody must agree on (a conversation, a drop that hurts, the weather) is decided once by the server or by a pure function of the server clock. What is only heard or seen by one person stays in their client.
- Pure rules in `shared/`, with tests. The director pattern (`HazardDirector`) for state on the server. No external assets, sounds made at runtime. Portuguese game text, English code and docs.
- Nothing heavy on the `performance` tier: costs are columns of `QualityProfile`.
- New modules hold the work. In `client.ts`, `game.ts`, `audio.ts`, `protocol.ts` and `hud.ts` add only small wiring, in blocks of their own, because other agents edit them in other worktrees and everything is merged later.
- No PROTOCOL_VERSION change: write what you added in `docs/protocol.md`.
- Stay in your worktree. No commit, no push, no browser, no server left running. `--test-concurrency=2` at most, and only the related tests plus `node --run typecheck`.
- Write files as you go. Documentation and one line in `FORK_CHANGES.md` in the same change.
- Report: each numbered item done or not, files, real test output, choices the brief left open, what you did not verify.
