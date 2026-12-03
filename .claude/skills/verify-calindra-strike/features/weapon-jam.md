# Weapon jams

Part 1 is server and sim only: the rule, the wire, the bots and the MCP. The client's jam animation, notice and sound come later, so a browser check cannot pass this feature yet. Say so in the report.

Start the isolated server with `WEAPON_JAM=1` (the default). Do not raise the chance through an env: the chance is `JAM_CHANCE_PER_SHOT` in `shared/src/constants.ts`, and only a test may change it.

- Run the tests that pin the rule: `node --test shared/test/weapon-jam.test.ts server/test/weapon-jam.test.ts server/test/bot-jam.test.ts tools/test/actions.test.ts tools/test/scene.test.ts`. They force a jam with a seed that rolls under the chance, so they are the proof of the rule itself.
- Server check with `WEAPON_JAM=0` and the same `MATCH_SECONDS`: a long `fire` burst from an MCP pilot never reports `you.jammed`. Then with `WEAPON_JAM=1`, a single pilot firing at a wall for a few thousand pulls should jam about once per 330 pulls. Read `get_state.you.jammed` and `you.jamRaps` after each burst. A jam is rare, so a clean run proves nothing: report the pull count.
- A jammed pilot clears itself: keep one `fire { ms: 1000 }` running while `you.jammed` is true and check `you.jamRaps` falls to 0 over about 36 commands, then the next shot leaves a `sounds` entry for your own gun (own shots are not reported there, so check the magazine instead).
- Bots: `node --run bots` against the sandbox. A bot that jams taps fire on its own, so its magazine should keep dropping after a jam and no bot should stay jammed for long.
- Respawn clears a jam: after a death, `you.jammed` is false.
- Not verifiable here: the jam sound, the notice and the animation (part 2), and anything in the 3D view (no WebGL in the MCP browser).
