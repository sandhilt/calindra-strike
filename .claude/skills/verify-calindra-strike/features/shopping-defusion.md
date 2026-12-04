# Shopping debug defusion

Run Shopping Valhalla in debug defusion mode. Use a browser with WebGL for the visual checks.

- Find the laptop and its crate at the attacking team’s Mirante base. Take the laptop and head to a ground-floor plant disc (A or B of the defending team, each inside a "Sala de reuniões" under the food court deck) by the escalators or glass lift.
- While carrying the laptop, check that the HUD names A and B, that both red rings lie flat on the floor of the two meeting rooms, one in each, centred on the walkway between the doors (none in the atrium or on the fountain), and that both maps, Shopping and Natal, show the same two rings. Open `?viewer&mode=defuse&map=shopping` for the overview; the food court deck hides the ring under it from straight above, so fly to that ring (**voar**) to see it.
- Plant inside either circle. Press E just outside the ring, in the doorway, in the atrium beside the room's wall or on the deck above and check that planting is refused. Check that the desk sits where the plant finished, that the planter steps clear of the desk and that the feed and `get_state.bomb.siteLabel` show the letter used.
- Watch the laptop during a plant. The deploy terminal and progress bar should give way to the “prod caiu” countdown. The 0%, 50%, and 100% planting frames are also available at `/laptop-preview.html#plantando` on the client dev server.
- Defuse and confirm that the laptop returns to the new attacking team’s Mirante base and both rings move to the other defending half.
- For a server-only check, run `node --test server/test/defuse.test.ts server/test/bot-defuse.test.ts server/test/nav.test.ts server/test/nav-frozen.test.ts shared/test/shopping-offices.test.ts`. The tests cover the plant at A and B on both Shopping maps, desk exit, defuse, respawn keep-out and live bots.

## Forja and Escritório

- Open the scenario explorer with `?viewer&mode=defuse&map=forja` and `?viewer&mode=defuse&map=escritorio`. Both labeled rings should be visible in the opening overview. Use **ir até o objetivo** for a close view of the laptop.
- In a match, take the laptop and check that the HUD names A and B. Plant at either site and check that the feed and `get_state.bomb.siteLabel` show its letter. After the round, check that both entries in `bomb.sites` move to the other defending half.
