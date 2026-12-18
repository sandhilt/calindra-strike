---
name: document-calindra-strike-feature
description: Document a new Calindra Strike feature in the project docs before considering it done. Use when adding a gameplay feature, control, mode, menu, setting, MCP tool or bot behaviour, or when a change is about to be committed without docs.
---

# Document every new feature

A feature that exists only in the code is not finished. Write the docs in the same change as the code, and do it before you call the work ready or commit it. Docs are in English (game UI text stays in Portuguese). Keep the same short style as the surrounding file, and label numbers that are guesses as tuning values.

Shipped behaviour is documented in `README.md` (a short overview), `AGENTS.md`, the player and operator files under `docs/` (`features.md`, `controls.md`, `hosting.md`, `play-with-ai.md`, `development.md`), the developer topic files under `docs/` (`debug-mode.md`, `weapons.md`, `game-modes.md`, `maps.md`, `bots-and-mcp.md`, `protocol.md`, `client.md`, indexed in `AGENTS.md`), `.env.example` and the skills below. `docs/superpowers/` holds only Superpowers design notes. Do not add a per-feature file or a separate notes file: extend the topic file that covers the feature, and add a new topic file only for a new subsystem, with its line in the `AGENTS.md` index.

## What to include

Say, as far as they apply:

- **What it is.** What the player, operator or agent can do now, in one or two sentences, next to the closest existing feature.
- **How to use it.** Controls, keys, menu entries, when it is available (lobby, match, podium, spectator).
- **Configuration.** New or changed env vars: name, default, range or units, and what `0` / empty means.
- **Impact.** What changes on the server, for MCP agents (`get_state`, new or changed tools, perception) and for bots (`BOT_FILL`, goals, radio, nav), if anything.

## Where to write it

Update every place that applies. Skip the rest.

| Audience | Where |
| --- | --- |
| Players (gameplay, controls, modes, graphics, sounds, menus) | `docs/features.md` (the feature list, by area) or `docs/controls.md` (keys, or a short section next to the closest one, as Graphics, Impact sounds, Weapon side and Watching a match already do). `README.md` stays a short overview: touch it only for a headline feature |
| Operators (env settings) | The Server settings table in `docs/hosting.md` (the short table in `README.md` lists only the main ones), a commented entry in `.env.example`, an explicit entry in `compose.yaml` (it does not pass the whole environment through) and a case in `server/test/config.test.ts`. Follow "Config comes from env" in `AGENTS.md` |
| Agents (MCP tools, `get_state` fields, how agents perceive the game) | `docs/play-with-ai.md`, the tool's own `description` in `tools/mcp/` (that is what agents read) and `.claude/skills/play-calindra-strike/SKILL.md`, copied over its plugin mirror `skills/play-calindra-strike/SKILL.md`. Then follow `update-calindra-strike-mcp`: the MCP runs from the working tree and there is no pin to bump, so the harness must reconnect the MCP or restart to load the change |
| Developers (hidden modes, scripts, tables others extend, rules a later change could break) | The topic file under `docs/` that covers it, next to the closest entry; only rules that cut across the whole codebase go in `AGENTS.md`, which stays under 150,000 characters |
| Verify recipes (user-facing behaviour an agent should prove in the sandbox) | A feature file under `.claude/skills/verify-calindra-strike/features/`, linked from that folder's `README.md` |
| How to play or host | The matching skill in `skills/` (`play-calindra-strike`, `host-calindra-strike`, combat, navigation, vs-bots, skydive-airdrops) when the change alters those instructions. `play-calindra-strike` is one text served from two paths, so copy it over `.claude/skills/play-calindra-strike/SKILL.md` |

Special cases already have a home: radio lines in "Radio lines (Calindra menu)" in `docs/development.md`, sound packs in "Sound packs" there, maps in **Maps** in `docs/maps.md`, surfaces and impact sounds in `docs/client.md`, protocol versions in `docs/protocol.md`, and graphics cost in "Keep the performance tier light" in `AGENTS.md`.

## When it is done

Do not commit or call the feature ready until the docs in this change match the behaviour. If you cannot document it yet, the feature is not finished.
