# Stages 5 and 6, bots: avoid hazards and use the rooms

Goal: survivor bots live through the hazards and equip as people do. Zombie bots do not walk into what freezes them.

After `4-bots.md` is merged. Read only the public queries of `HazardDirector` and `RewardsDirector`, through `BotEnv`.

1. Leave a room that is about to seal. If shut in, take the duct.
2. Go around lava, flood, mines, live cables, fallen rubble and strong radiation: add their cost to the route, do not teach each one apart.
3. Equip: go to the nearest barracks locker or kit in the calm. When this works, `Game.startsUnarmed` applies to bots too.
4. Take ammunition, serum or vest when near and useful. Play the reactor with an error rate that depends on the bot's skill.
5. Bot matches: survivors win 25% to 60% of rounds.
