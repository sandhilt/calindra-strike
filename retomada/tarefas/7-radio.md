# Stage 7a: the radio and the music of the base

First read `7-comum.md`. Rules: `retomada/regras/escape.md` 12, 13 and 14. Source: `retomada/preview/v16-extra.js`, `preview/radio/`, `preview/air/voice.txt`, `preview/sfx/sfx.js`, and the interference code at the lines the rules name.

1. The base's own station, "Rádio Quarentena": `STATIONS`, `SONGS`, `SPEAKER_SPOTS`, from `preview/radio/song-entry.ts`, with speakers drawn on the map. Silent in a blackout, and lower while the two-way radio talks. Follow **Speakers and music** in `docs/maps.md`. `tools/test` has a speaker coverage test.
2. The two-way radio with the support desk: every CALLS and ALERT line, the synthetic voice under static, the caption with who speaks, the pacing. The conversation is the same for everybody.
3. Interference: its level for each player, the dip, the static, the garbled caption, the RFI_CALLS.
4. The two field radios: a prompt and a press, by the same nearest rule as `Game.useBase`. They call another helicopter when the pad is empty and it is not the first one, else they talk to support. The helicopter's request must go through `EscapeDirector` and its satellite rule.
5. One voice at a time, so more players never make more noise.
