# Stage 4: the escape

Goal: on the Base Militar, survivors of processo zumbi leave by helicopter. They reboot the system, call the helicopter with Code Red, keep it working and fuelled, bring the civilians, and take off. Turrets hold the horde back meanwhile.

Exact numbers, places and Portuguese texts: `retomada/regras/escape.md` and sections 6 to 9 and 15 of `access-power-defence.md`. What follows wins over them.

## What changes because it is a match and not one player

| System | In the match |
| --- | --- |
| Clocks | Every timer runs on the server tick from the first rise. Nothing breaks, falls or fails in the calm |
| Code Red | Three posts, after the first zombie rises, 150 s cooldown shared by everybody. Shuts all grilles (not one with somebody in it), cools and arms all turrets, calls the helicopter when there is none |
| Turrets | Zombies only, never people. A zombie player is a target like a bot. Damage goes through the normal damage path of `Game`, credited to nobody. Line of sight uses `CollisionWorld.trace`, so shut doors stop it |
| Reboot | Stays as the mode has it: hold USE 3 s, broken by release, leaving or being hurt. Refused in a blackout |
| Helicopter | One for the round, states as in the rules. A blast hurts everybody near, on both sides |
| Parts | Each on the floor or carried by one player, who drops it on death or leaving. A used part is dealt again |
| Fuel | Starts at 70 %, one can fills it. A can is carried by one player and dropped on death. It never drains |
| Satellite | Down blocks the call and the order waits for it. One player aligns it at a time |
| Civilians | Eight. Each follows the survivor who called. A follower whose guide dies, falls or leaves waits where they are. Lost ones do not count any more |
| Boarding | USE at the pad with the system rebooted, helicopter ready, fuel 100 and every living civilian aboard opens the last call: 10 s (tuning) |
| Take-off | At the end of the last call, survivors within the pad's reach leave. The team wins if at least one does. If nobody stands there, the call is off and can be made again |
| Falling aircraft | One schedule for the round, seeded by the injected random. The rescue helicopter never falls on its first landing |

`stepZombieObjective`'s escape phase now ends at the take-off, not on reaching the point. A map with an `escape` and no helicopter keeps the old rule.

## Shape

Pure modules in `shared/src/base/`: `turrets.ts`, `code-red.ts`, `helicopter.ts` (with parts and fuel), `satellite.ts`, `civilians.ts`, `aircraft.ts`. Places in `shared/src/maps/base/`. Each has a state, a `step...` and events, and a test. The director owns them, their uses join the interaction table, their state joins the snapshot in compact rows sent only when there is something to say. Wrecks and the parked helicopter are solids both sides know: a barrier-like box with an index, never a free box from the server.

## Bots

Survivor bots: after the reboot go for what is missing, one bot per job (Code Red, part, repair, can, satellite, civilians), then to the pad. Without this no bot round is ever won on the base. Zombie bots also hunt civilians.

## Client

Turrets, consoles, helicopter with its rotor starting and stopping gradually, dish, tanks, can, parts, civilians in lab coats (`uniforms.ts`), wrecks with grey, then black, then white smoke. Prompts and the HUD line of what is missing. Sounds: turret, rotor, alarm, radio lines on screen. Nothing heavy on `desempenho`.
