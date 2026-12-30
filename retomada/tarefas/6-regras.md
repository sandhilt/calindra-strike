# Stage 6, rules and server: gear, benefits, finds, the dog, patients and the reactor

Goal: every room of the Base Militar is worth a visit in processo zumbi. This task writes the pure rules, their places and one server class. It does not touch `game.ts`: the wiring comes after.

Read: `AGENTS.md`, `retomada/regras/access-power-defence.md` sections 10, 11 and 12, `retomada/regras/escape.md` section 11, the owner's decisions in `retomada/design.md` ("Every room with a card holds something important", "Different guns", "Patients", "The reactor reacts", "Reactor", and what it says of the barracks), and as the style to follow `shared/src/base/hazard-wire.ts`, `shared/src/base/hazard-interactions.ts`, `server/src/hazard-director.ts`, `shared/src/maps/base/hazards.ts` with their tests. The game's guns are in `shared/src/weapons.ts` (`WEAPON`).

## Files

1. `shared/src/maps/base/rewards.ts`: `BASE_REWARDS` (type `BaseRewards`): gun lockers with their weapon ids, caches, nooks, the eight beds, the reactor's core, the being's tank, boron and reagent. Prove in a test that a person fits within reach of each place and that it lies inside the map (use `CollisionWorld`, as `shared/test/base-hazards-map.test.ts` does).
2. Pure modules in `shared/src/base/`: `gear.ts` (lockers and caches), `buffs.ts`, `boons.ts` (hidden finds), `companion.ts` (the dog), `patients.ts`, `reactor.ts`.
3. `shared/src/base/rewards-wire.ts` (`rewardRows`, `readRewards`) and `shared/src/base/rewards-interactions.ts` (`rewardChoice(places, world, user, rival)`, same shape as `hazardChoice`).
4. `server/src/rewards-director.ts`: `RewardsDirector` with `reset(random)`, `step(input)`, `use(player, rival)`, `interactionFor(player, rival)`, `forget(id)`, `snapshot()`. `step` answers `{ events, harm, orders }`. It imports no `Game` and reads no clock.
5. Tests next to each layer.

## From one player to many

- Guns: a locker hands its gun to whoever asks and holds the next one after 20 s (tuning). Nothing is left in exchange. The order for the game is `{ kind: 'arm', target, weapon }`.
- Caches refill after their cooldown for everybody. Buffs belong to one player and end when they fall ill or die.
- Orders for the game: `arm`, `cure`, `heal`, `vest`, `blackout`, `leak-room`. Questions the game asks: `damageShare(id)`, `takenShare(id)`, `immune(id)`, `paceShare(id)`, `turretsCool()`.
- One hidden find at a time in the base, at least 350 units from every survivor when it appears. It expires only while nobody is within 300 units.
- The dog follows the one who found it. It bites zombies near them, and nobody is credited. No path search: it keeps its last clear straight line, and it returns beside its friend when it is over 500 units away or on another floor. Line of sight comes in as a function.
- Patients are drawn once a round and are scenery only.
- The reactor waits until 120 s after the first zombie and never starts twice within 130 s. Its needle runs on server ticks and is sent as its phase, so every client draws the same needle. A press is judged at the tick the server gets it, with 100 ms of grace on both edges of the green zone (tuning). Anyone may carry an item, one person plays each of the two steps at a time, and an item falls where its carrier fell. While somebody plays, heat climbs at the rule's slower rate.
- Nothing of this runs in the calm, except lockers and caches in the barracks, where everybody gets equipped.
- Numbers of the preview stay unless this file says otherwise, and each guess is labelled as a tuning value.

## Limits

- Work in this worktree. Do not edit `server/src/game.ts`, `bot.ts`, `client/`, existing rule modules, or other worktrees. In `shared/src/index.ts` add only your export lines, and in `shared/src/maps/types.ts` and `shared/src/maps/base/index.ts` only the field `rewards`.
- English code, no Portuguese texts: the client writes the words from codes. No enum, no constructor parameter properties, no non-null `!` outside tests.
- No commit, no push, no server, no browser. Write files as you go, so a stopped run leaves something useful.
- Check with your own test files and `node --run typecheck` (errors in `client/src/game/render/base-escape-scene.ts` are not yours).
- Report: files, signatures, decisions the brief left open, the cost of one `step` with 20 players, what you did not verify, and any place of the preview that is not reachable.
