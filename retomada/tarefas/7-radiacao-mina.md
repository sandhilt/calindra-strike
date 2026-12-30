# Stage 7c: radiation from the ceiling and the walls, the mine's lights and its water

First read `7-comum.md`. Rules: `retomada/regras/hazards.md` 3 and 4. Source: the drips, seeps and casks of the preview at the lines the rules name, `preview/v18-lights.js`, `preview/v18-sump.js`, `preview/v21-slime.js`.

1. Radiation drips from the ceiling underground (3.4). The server owns them for everybody: a few near each person below y -150, bounded for the whole map however many people there are. They fall, add dose, and leave a puddle that fades. Add them to `HazardDirector` and to `HazardRows`.
2. Drawing: the drop, the puddle, and the wall seeps with the liquid look of the Forja lava, as the owner asked. Check whether seeps and casks are already drawn (`base-hazard-*.ts`) before writing anything.
3. The text `Pingou radiação em você`, with the damage icon.
4. The mine's lights fail and blink (`base-scenery.ts` has flicker modes, find out which mine lamps use them) and match the preview. Everybody sees the same lamp fail: a function of the server clock.
5. The flooded parts of the mine and the water table: compare the preview's places with `BASE_HAZARDS.water`, add what is missing, and check that a person can dive through, runs out of air as in the rules, sees the view under water, and can always get out. The water surface must be drawn at rest too.
6. The scenario explorer's **perigos** row shows the drips.
Another agent is wiring the hazards into `client.ts` in another worktree, so keep your part in new modules and in the hazard views, and say in the report which calls the client must make.
