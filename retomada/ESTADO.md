# State of the zombie port

Read this first to carry on, in any harness. Then run `git status` and `git log -5` in each worktree: they win over this file. Updated 2026-12-29, 21:30.

## Where things are

| Worktree | Branch | Holds |
| --- | --- | --- |
| `calindra-strike-zombie` | `feat/zombie-mode` | the mode, server, bots, client. This folder (`retomada/`) is the plan |
| `calindra-strike-zombie-map` | `feat/zombie-base-map` | the base's map, models, hazards and escape rules. Has all of `feat/zombie-mode` up to `77e46805` |
| `calindra-strike-fecha-negocio` | `feat/fecha-negocio` | the Fecha Negócio mode, with review findings open |

Do not touch `calindra-strike-integracao`: another harness works there. Nothing goes into `main` until the zombie port is finished. Pushing these three branches to `origin` as a backup is approved.

## Done

- Stages 1 and 2, and stage 3 (server, client, bots).
- On the map branch: vehicles, signs, lamps, the dog's cage and model, beams over the cards, places and models of the escape, rules of eleven hazards.

## In progress

- Codex writes `shared/src/base/helicopter.ts` and its test in the map worktree and reviews the other escape modules. Brief: `tarefas/4-helicoptero-codex.md`. If the file is missing and no Codex runs, a Haiku subagent redoes it.

- Haiku: escape director, `tarefas/4-servidor.md`, in this worktree.
- Haiku: hazard director, `tarefas/5-servidor.md`, in this worktree.
- agy: hazard views, `tarefas/5-visual.md`, in the map worktree.

## Next

1. Review what is in progress, commit it, bring both branches together.
2. Stage 4 (`tarefas/4-fuga.md`): director, snapshot, client, bots, MCP, docs.
3. Stages 5 to 8 (`migracao.md`). Then fix Fecha Negócio, delete `retomada/`, give each branch its protocol number, merge into `main`.

## How to check

`node --run typecheck`, then only the tests near the change. Bots alone on the base: `node retomada/tarefas/bot-matches.mjs <seed>` (50 s).
