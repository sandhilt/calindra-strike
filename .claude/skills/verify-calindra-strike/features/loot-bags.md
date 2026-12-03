# Loot bags in LMS and Gincana

The bags are not drawn yet, so this recipe checks the server and the wire. Start the isolated server with `GAME_MODES=lms GAME_MAPS=forja MATCH_SECONDS=180 WARMUP_MIN_PLAYERS=2` and run the doctor. Join with three players (bots drop bags when they fall but never take one, so the taker must be a player you drive).

Once a round is playing (`/status` shows `elimination.kind` playing), have one player fall to another. The victim leaves a bag where it fell: the next snapshot's `lb` holds one row `[id, x, y, z, w]` with `w` the victim's primary. Check it is absent when the round ends and when the server resets.

Stand the taker within 72 units of the bag, on the ground, and press USE once. The taker's own event stream carries one `take` event (`swap` 0 when the taker's primary matches the bag's gun, 1 when it swapped). Holding USE takes nothing more, and a second press within half a second takes nothing. Dead players and bots take nothing.

Check the MCP read of the same state with `get_state.loot` (`reachable` true within 72 units on the same floor) and `use` returning `took` or `interrupted`. Clean up with `down.sh`.
