# State of the zombie port

Read this first to carry on, in any harness. Then run `git status` and `git log -5` in each worktree: they win over this file. Updated 2026-12-29, 22:45.

## Where things are

| Worktree | Branch | Holds |
| --- | --- | --- |
| `calindra-strike-zombie` | `feat/zombie-mode` | the mode, server, bots, client. This folder (`retomada/`) is the plan |
| `calindra-strike-zombie-map` | `feat/zombie-base-map` | the base's map, models, hazards and escape rules. Has all of `feat/zombie-mode` |
| `calindra-strike-fecha-negocio` | `feat/fecha-negocio` | the Fecha Negócio mode, with review findings open |

Do not touch `calindra-strike-integracao`: another harness works there. Nothing goes into `main` until the zombie port is finished. Pushing these three branches to `origin` as a backup is approved.

## Done

- Stages 1 and 2, and stage 3 (server, client, bots).
- On the map branch: vehicles, signs, lamps, the dog's cage and model, beams over the cards, places and models of the escape, rules of eleven hazards.

## In progress

- The escape runs on the server, on both branches.
- Haiku: client of the escape, `tarefas/4-cliente.md`, in the map worktree.
- Haiku: bots of the escape, `tarefas/4-bots.md`, in the map worktree.

- Stage 5: director, views and the **perigos** row are committed, and the hazards run in a match on the server (`Game.stepHazards`). Missing: the client in a match (draw from `hz`, prompts from `hazardChoice`, rubble in `setHulks`, notices, sounds, air and dose on the HUD), bots that avoid them, drips from the ceiling, the reactor's leak.

## Next

1. Review what is in progress, commit it, bring both branches together.
2. Stage 4 (`tarefas/4-fuga.md`): director, snapshot, client, bots, MCP, docs.
3. Stages 5 to 8 (`migracao.md`): main took protocol 65, so use 66 and 67. Then fix Fecha Negócio, delete `retomada/`, give each branch its protocol number, merge into `main`.

## How to check

`node --run typecheck`, then only the tests near the change. Bots alone on the base: `node retomada/tarefas/bot-matches.mjs <seed>` (50 s).
