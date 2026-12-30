# Stage 4: eight defects in the escape rules

Found by Codex's review on 2026-12-29. Fix each in `../calindra-strike-zombie-map`, each with a test that fails first. Keep every exported name and signature: new inputs are optional fields. The numbers are in `regras/escape.md` and `regras/access-power-defence.md`.

1. `civilians.ts`: a follower crosses a lift shaft without the cab. New optional input `cabs: readonly { minX, maxX, minZ, maxZ, y, moving }[]`. A follower whose next trail point enters a shaft waits at its edge until the cab stands at their floor, then steps in. Inside, their height is the cab's. They walk out only where the cab stands at the floor of the rest of the trail. So the guide can go ahead and call the cab, which brings them. The guide riding along with them works too. The teleport rule must not drop somebody riding a cab.
2. `aircraft.ts`: the 420 units from a player hold in the desert too, and a desert site is at most 900 units outside the wall, corners included.
3. `satellite.ts`: locking an axis restarts the sweep, so the second lock needs its own peak. A weak attempt restarts it as well.
4. `turrets.ts`: range is horizontal distance.
5. `helicopter-supplies.ts`: nobody ends with two cans, and a pour that finds the tank full keeps its can and answers `cancelled`.
6. `helicopter-supplies.ts`: somebody not `able` cannot take, fill or pour.
7. `aircraft.ts`: wreck fire is a 110 unit sphere round the wreck and burns survivors only.
8. `civilians.ts`: 150 ticks of biting are enough. Count ticks, not seconds in floats.
