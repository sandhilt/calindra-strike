# Eu Entrego deliveries

Start the verification sandbox with `GAME_MODES=ctf GAME_MAPS=shopping MATCH_SECONDS=180` and join with two players on opposite teams.

1. Check both players see the same named destination in the HUD and that the matching floor ring and **ENTREGUE AQUI** label appear in the scene.
2. Take the rival backpack on the Mirante. Visit your own base and confirm the score stays the same. With your backpack home, walk into the current destination and confirm the team gains a point.
3. Check the new destination differs from the last one, the feed announces it once, and the beacon moves. Reconnect a spectator and confirm the current destination appears from the snapshot.
4. On the wire, capture the `dl` snapshot index before and after scoring and the `delivery` event. The Get State MCP tool reports the same destination under `ctf.delivery`.
