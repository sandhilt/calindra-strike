# Shopping debug defusion

Run Shopping Valhalla in debug defusion mode. Use a browser with WebGL for the visual checks.

- Find the laptop and its crate at the attacking team’s Mirante base. Take the laptop and head to the ground-floor fountain by the escalators or glass lift.
- While carrying the laptop, check that the HUD site marker sits above the fountain column and that the red ring follows the inside of the basin at the walking height.
- Jump into the basin and plant inside the circle while wading in Shopping or standing on the lower ice in Natal. Press E on the rim or on the deck above and check that planting is refused. Check that the desk sits where the plant finished and that the planter steps clear of the desk and fountain solids.
- Watch the laptop during a plant. The deploy terminal and progress bar should give way to the “prod caiu” countdown. The 0%, 50%, and 100% planting frames are also available at `/laptop-preview.html#plantando` on the client dev server.
- Defuse and confirm that the laptop returns to the new attacking team’s Mirante base and the site stays at the fountain.
- For a server-only check, run `node --test server/test/defuse.test.ts server/test/bot-defuse.test.ts server/test/nav.test.ts server/test/nav-frozen.test.ts`. The tests cover the basin plant, desk exit, defuse, respawn keep-out and live bots.

## Forja and Escritório

- Open the scenario explorer with `?viewer&mode=defuse&map=forja` and `?viewer&mode=defuse&map=escritorio`. Both labeled rings should be visible in the opening overview. Use **ir até o objetivo** for a close view of the laptop.
- In a match, take the laptop and check that the HUD names A and B. Plant at either site and check that the feed and `get_state.bomb.siteLabel` show its letter. After the round, check that both entries in `bomb.sites` move to the other defending half.
