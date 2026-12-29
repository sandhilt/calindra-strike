# Stage 3, client: play the base's doors, cards, power and lifts

The server owns everything already: `server/src/base-director.ts`, `shared/src/base/*`, snapshot fields `ba` and `bc`, events `door`, `power`, `denied`, `refused`, client message `lift`. Read those, `docs/protocol.md` and `retomada/regras/access-power-defence.md` (exact Portuguese texts).

1. **Prediction first.** On each snapshot turn `ba` into `CollisionWorld.barriers` (`barriersFromRows`) and `CollisionWorld.liftTrips` (default `parkedTrip`), with server ms turned into ticks as `liftTick` does. A client without it walks into a door the server opened. Prove it with a test that runs `applyCmd` on both sides through an opening door and a called cab and gets the same positions.
2. **Doors on screen.** `world.setBarriers(states, serverTick, powered)` each frame, next to `world.update`.
3. **Called cab on screen.** `props.ts` poses the cab from the free-running schedule (`liftCab(schedule, tick)`). On a map with called lifts pose it from its trip, doors included. Other maps stay as they are.
4. **Depth.** `client.ts` clamps ground heights with `Math.max(0, groundBelow(...))` (bodies, debris and others), which lifts bodies out of the underground. Use the map's lowest floor instead. Look for every other place that takes y 0 as the lowest ground (shadows, effects, sounds, HUD floor name, minimap) and fix those that show in the base.
5. **Prompts.** The line comes from `useChoice`, the same table the server resolves USE with. Texts exactly as in the rules. When a card is missing the player must learn which card, its colour and where it was last seen. The key shown is the player's own binding. The reboot terminal, antidotes and loot keep their prompts, nearest wins.
6. **Lift keys.** Up, down and call are three actions in `client/src/game/bindings.ts`, remappable, each with its own key that always does the same thing (owner's rule), free in the default map. They send `{ t: 'lift', order }`. The HUD in the cab shows the floor, the keys and why a ride is refused. `tools/test/mcp-actions-cover.test.ts` needs an MCP tool for them: add `lift` to `tools/mcp/` (order up, down, call), with `get_state` telling cards held, cards lying near, power, nearest door and lift, and the tool descriptions, `docs/play-with-ai.md` and BOTH copies of the play skill.
7. **Cards.** A small HUD row of the cards held (blue, red, yellow, master: colour and name, never colour alone). Cards on the floor drawn small, flat, with a cheap glow, no light.
8. **Blackout.** While `ba.p` is above zero: lights and glows go down, emergency red stays, one short notice when it goes and when it returns. Nothing heavy on `desempenho`.
9. **Sounds.** Door slide, fire shutter, grille, card accepted, card denied, power down, power up, lift motor: synthesized as in `sfx.ts`, positional, quiet.
10. Docs: `docs/features.md`, `docs/controls.md`, `docs/game-modes.md`, `docs/protocol.md` (take out the note that the client does not apply `ba`) and `FORK_CHANGES.md`.

New logic goes in pure modules with tests (`client/src/game/base/...`), `client.ts` only wires. It has 3800 lines already.
