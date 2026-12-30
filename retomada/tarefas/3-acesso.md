Read /home/sandhilt/.claude-work/plugins/cache/cursor-plugins/pstack/0.15.50/skills/poteto-mode/worker.md before anything else. Then read AGENTS.md in the worktree.

# Goal

The Base Militar (`base`, processo zumbi) has working doors, access cards, duct grilles, a blackout and called lifts, owned by the server and usable by people and bots. This task is the server side and the shared rules. The client drawing is a separate task.

Work only in /home/sandhilt/workspace/calindra-strike-zombie (branch feat/zombie-mode). Do not commit or push. No browser.

# What exists

- `shared/src/base/barriers.ts`: doors, shutters and grilles as pure functions (`useBarrier`, `stepBarrier`, `sealBarrier`, `barrierRows`, `barriersFromRows`). `shared/test/barriers.test.ts` shows how they behave. Use them, do not write them again.
- `MapDef.barriers` (`shared/src/maps/base/doors.ts`), `CollisionWorld.barriers` and `CollisionWorld.liftTrips` (setters), `CollisionWorld.cab(lift)`.
- `shared/src/lift.ts`: `Lift.called`, `LiftTrip`, `sendLift`, `parkedTrip`.
- `retomada/migracao.md`: the shape of the whole migration. `retomada/regras/access-power-defence.md` sections 1 to 5, 12, 13 and 15: exact numbers, places and Portuguese texts, as built in the approved preview.

# Build

1. `shared/src/base/access.ts` (pure): the four cards with their spots (rules file, section 3; put the places in `shared/src/maps/base/`), dealing them with an injected random, picking one up, which card a lift stop asks for (S3 yellow, S4 master, only going down, checked for the ride and also when somebody calls the cab from inside).
2. `shared/src/base/power.ts` (pure): power on or out, the 45 s blackout, the two power panels that end it. Nothing starts a blackout yet: expose `startBlackout`, later stages call it.
3. `server/src/base-director.ts`: owns barriers, lift trips, cards and power for one round. `reset(random)` at round start, `step(input)` once a tick, `use(player)` for USE, `snapshot()` for the wire. `Game` calls it only on maps with `barriers`, sets `world.barriers` and `world.liftTrips` before the commands of the tick are applied, and keeps its own rules. No `ws`, no clock, no `Math.random` in it.
4. One table of interactions in `shared/src/base/interactions.ts`: kind, place, reach, who may (person or zombie), and a function of the state that answers what USE would do now or null. The nearest applicable one wins. The server resolves USE with it and the client will show its prompt from the same function. Existing USE actions (reboot terminal, antidote, supplies) keep working and win when they are nearer. USE acts on the press (edge), not while held. Look at how `game.ts` already handles USE for the terminal and cabinets.
5. Lift buttons: the cab needs three orders: up one stop, down one stop, call it to my floor. The owner's rule: each key always does the same thing. Use new client messages validated in `protocol.ts` (`{ t: 'lift', order: 'up' | 'down' | 'call' }`), not `BTN` bits. Zombies are refused. No power, no orders; a cab on its way finishes its trip.
6. Zombies: a zombie clawing (FIRE) near a shut door or grille works on it (`stepBarrier`'s `clawing`). A zombie player using a lift is refused.
7. Bots: people-bots open doors and grilles on their path when they may, zombie-bots claw what blocks them. A bot that cannot open a door must not stand in front of it forever: path costs or a blocked edge, whatever is simplest in `nav.ts`/`bot.ts`. Bots ride a called lift only if people-bots, by sending it; otherwise they treat its edges as closed. `NavGrid` is built with every door open.
8. Wire: a snapshot field `ba` (only on a map with barriers): the barrier rows, the lift trips that are not parked, the cards still on the floor, the power timer. The player's own cards go in their own part of the snapshot only. Refusals and events (door broken, access denied with the card and where it was seen, blackout, power back) are events with ids and codes, never Portuguese text. Additive to protocol 64, documented in `docs/protocol.md`.
9. Dying drops the player's cards where they fell, so a round can always be finished. Leaving the game does the same.
10. Tests next to each layer (node:test, behaviour only): dealing, refusals, inside opens without a card, blackout and restore, lift orders and cards, zombies clawing with real commands, a bot getting through a door, cards dropped on death and on leaving, snapshot round trip, message validation.
11. Docs: `docs/game-modes.md` (Processo zumbi), `docs/maps.md`, `docs/protocol.md`, `docs/bots-and-mcp.md`, one bullet in `FORK_CHANGES.md` under today.

# Rules

Pure rules in `shared/`, no DOM or Node there. Server authoritative, client messages untrusted. `readonly`, discriminated unions, no `any`, no non-null `!` outside tests, no dead code, comments say why. English in code and docs. Other maps and modes must not change: `Game` skips all of this when the map has no barriers.

Check with `node --run typecheck` and `node --test --test-concurrency=3 <only files you touched or that cover your changes>`. Never the whole suite.

Final report, under 350 words: files, decisions you took, tests run with results, anything left out or that failed.
