# Stage 7b: zombies that talk, and the desert's weather

First read `7-comum.md`.

1. Zombie talk. Rules: `retomada/regras/escape.md` 15, and the ZTALK code in the preview. All 26 dialogues and 8 reactions, verbatim. The server picks one pair and one conversation for the whole map and sends short codes, and the clients draw the bubble and make the babble voice, quieter with distance. Real players who are zombies can be in a pair like bots. It works on every map of processo zumbi. Nobody hears or reads it through a floor.
2. Weather of the Base Militar. The map has no `weather` today. Add a `desert` pool to `WEATHER_POOLS` with the climates of `retomada/design.md` (clear, rain, storm, snow that builds up on the ground, sandstorm, fog) and give it to the map. The preview's hail, radioactive rain and dust devils (`preview/v21-sky.js`) come too when an existing climate can carry them, otherwise report what they would need. Check that rain, snow and lightning stay out of every room, the bunker and the underground, that the round's calm start stays a clear day (`design.md`), and that turrets, satellite and lightning rod already react (`Game.baseAir`, `turretSightShare`).
3. The scenario explorer shows each climate on the base.
