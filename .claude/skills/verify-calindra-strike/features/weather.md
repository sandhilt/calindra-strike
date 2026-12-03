# Forja weather

The climate of the Forja is a look and a sound, and the rules are pinned by the tests below. The look, the particles and the sound are proven in the scenario explorer, not the MCP browser (no WebGL there), and the motion and the sound need a person to judge them.

- Run the tests that pin the schedule, the lightning and the thunder, the grade and the particle tiers: `node --test shared/test/weather.test.ts client/test/weather-motion.test.ts client/test/weather-look.test.ts client/test/weather-particles.test.ts client/test/day-look.test.ts tools/test/weather-state.test.ts`.
- Look at each climate: open `?viewer&weather=<id>` (the ids are `clear`, `overcast`, `rain`, `storm`, `snow`, `gale`, `sleet`, `fog`, `embers`) under headless Chromium with software GL (the harness recipe in AGENTS.md). The scenario explorer opens on the Forja in that climate. Open each picture and describe what it shows: rain streaks, snow, fog distance, embers, a lightning frame. The gale's dust is faint in a still frame (thin grey-tan streaks, a slight haze), so judge its motion in the explorer; overcast, rain and storm read greyer and darker than clear, the storm darkest.
- Lightning frame: `?viewer&weather=storm&flash=1` holds a flash, so the picture is taken during the lit part of a strike.
- Particles: on the performance tier (`?viewer&weather=rain`, then **gráficos** to desempenho in the explorer panel) no streaks, flakes, dust or embers are drawn; the grade and the fog stay.
- Debug path: Konami in the lobby, then **modo** to **cenário**, the map to Forja, then the **clima** row (**segue o relógio** or a climate). On a non-weather map the row does nothing and says it only applies on the Forja.
- MCP: on a Forja match, `get_state.weather` gives the climate `id` and `label`, `next`, `blend` and `visibilityUnits`. It is `null` on the other maps. The climate follows the server clock, so two reads a few minutes apart can differ.
- Not verifiable here: the motion of the particles, the lightning's pulse and the sound (the rain and wind bed, the thunder's pan and delay). Ask the user to judge them.
