# Stage 7d: small looks of the Base Militar that were left behind

Goal: the real map loses nothing the owner approved in the preview.

Compare the preview (`retomada/preview/base3d.html`, sources beside it) with the real map (`shared/src/maps/base/`, `client/src/game/render/base-scenery.ts`, `base-cards.ts`, `base-vehicles.ts`, and the doors' view, which you find by searching the client for `barriers`). Bring over, in new modules under `client/src/game/render/`:

1. Door panels: the small light of each panel (green open, red shut or card needed, blinking when somebody is refused, off in a blackout).
2. The stutter of the lamps when the power goes and when it comes back, as in section 4.2 and 4.3 of `retomada/regras/access-power-defence.md`.
3. S2's nitrogen rooms: pipes with frost, valves, gauges, the striped tank bases and cooling units (`v21-cryo.js`, `v22-cryo.js`).
4. The barracks' furniture (`preview/dorm`, `v22-dorm.js`): map table, notice board, washstand, card table, footlockers, kit pile, bunks.

Check first whether each is already there, and say so. Furniture people can bump into needs a solid, which lives in `shared/src/maps/base/`: do not add solids. Draw only what stands against a wall or inside an existing solid, and list what would need one.

Limits: do not edit `client.ts`, `game.ts`, `hud.ts`, `base-scenery.ts` or `base-hazard-*.ts` (other agents hold them), only say which calls to add. No external assets, no coplanar faces, merged geometry, no new light on any tier. English code. No commit, no push, no server, no browser. Tests like `client/test/base-hazards-view.test.ts`. End with a report in `retomada/tarefas/7-detalhes-relatorio.md`: files, signatures, the calls to add, draw calls, what you did not verify.
