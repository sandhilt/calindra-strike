# Calindra Strike

Browser FPS with Counter-Strike 1.6 style gameplay for the Calindra office. Authoritative Node.js WebSocket server plus a Vite + Three.js client. See `README.md` for the short overview and `docs/features.md`, `docs/controls.md` and `docs/hosting.md` for gameplay, controls, server settings and hosting.

## Layout

npm workspaces, TypeScript (ESM), Node >= 22.

| Path | Purpose |
| --- | --- |
| `shared/` | Deterministic code used by both sides: movement (`sim.ts`, `physics.ts`), weapons, maps, protocol |
| `server/` | WebSocket server, match lifecycle (`game.ts`), bots (`bot.ts`, `nav.ts`), rate limiting, env config |
| `client/` | Rendering, prediction, input, HUD and menus |
| `tools/` | Dev bots (`bots.ts`) and perf bench (`bench.ts`) |

## Commands

```bash
npm install
node --run dev:server     # game server on :7350
node --run dev:client     # Vite dev server
node --run test           # node --test (shared + server tests)
node --run typecheck      # tsc for shared (+ tests), server, client and tools
node --run build:client
node --run start:server   # production-style start, no build step
node --run bots           # dev bots against a running server
node --run bench          # tick budget with bots
```

Run `node --run test` and `node --run typecheck` before finishing a change.

To see a change working in the real app, use the project skill `.claude/skills/verify-calindra-strike` (isolated server + client, doctor, dev bots, feature map). The MCP browser has no WebGL, so the in-game 3D view and HUD cannot be verified there; the skill says how to prove the server side instead.

## Debug mode

Enter the Konami code (`↑ ↑ ↓ ↓ ← → ← → B A`) in the lobby outside a text field. The **modo** row switches between the first-person weapon viewer and a free-flight scenario explorer. Both run without joining a match. The full guide (URL parameters, the headless Chromium harness recipe, every panel row and where the code lives) is `docs/debug-mode.md`. Every weapon, skin and weapon-specific state must be reachable there, and a change to a weapon model or animation is checked there before it is called done.

## Node standard library first

Server, shared code, tests and tools use only what Node (>= 24) ships, plus the exceptions below. Before adding a package or a hand-rolled helper, check whether Node already has it.

- **Run TypeScript natively.** `node file.ts` strips types, there is no `tsx`, bundler or build step for the server. Only erasable syntax is allowed (`erasableSyntaxOnly` is on for shared, server and tools): no `enum`, `namespace` or constructor parameter properties (`constructor(private x: T)`); declare the field and assign it. Keep `.ts` extensions in relative imports.
- **Tests use `node:test` and `node:assert/strict`**, not vitest/jest. Run with `node --run test` (`node --test`). Use `assert.partialDeepStrictEqual` instead of `toMatchObject`, and restore `process.env` in `afterEach` when a test changes it. Shared float helpers live in `shared/test/helpers.ts`.
- **Prefer built-ins:** `node:`-prefixed imports, `util.parseArgs` for CLI args, `--env-file-if-exists` for `.env`, `node --watch` for dev reload, global `fetch`, `WebSocket` (client), `performance.now()`, `structuredClone`, `crypto.randomUUID()`, `AbortSignal.timeout()`, `timingSafeEqual`, `Array#toSorted`, `Object.groupBy`, `Set` methods.
- **Allowed exceptions** (justify any new one in the PR):
  - `ws`: Node has a WebSocket client but no server. It is the only runtime dependency of the server.
  - `typescript` and `@types/*`: type checking only, never executed at runtime.
  - `vite`, `three` and the `@fontsource` packages: browser client bundling and rendering, outside the Node std scope.
- The Docker image copies the sources and runs `server/src/index.ts` directly; keep it free of a build stage.

## Design: clean architecture, clean code, patterns

Prefer these when writing or changing code. Apply them to the code you touch, do not rewrite unrelated files for style.

**Dependency rule.** Dependencies point inward only:

```
client ─┐
        ├─► shared   (domain: simulation, weapons, maps, protocol; imports nothing else)
server ─┘
tools ──► server, shared
```

- `shared/` is the domain core. It must not import from `server/` or `client/`, and must not touch Node or DOM APIs, sockets, timers or `process`.
- `server/` and `client/` never import each other. Anything both need goes into `shared/`.
- Keep I/O at the edges. `Game` (`server/src/game.ts`) is the application layer: it takes plain callbacks and options (`send`, `random`, config) and knows nothing about `ws` or `http`. `server/src/index.ts` is the adapter and composition root: HTTP, WebSocket, origin checks, rate limits, signal handling, and wiring `Config` into `Game`. New transport concerns go there, new game rules go in `Game` or `shared/`.
- Inject what makes code non-deterministic or hard to test (random source, clock, config, send callbacks) through constructors or options, as `GameOptions.random` already does, instead of reaching for globals. Read `process.env` only in `server/src/config.ts`.
- Parse and validate at the boundary (`parseClientMessage`, `loadConfig`), then pass typed values inward. Inner code does not re-validate.

**Clean code.**
- Names say what and why, not how. A function does one thing at one level of abstraction; split `Game` methods that mix rules, scoring and broadcasting rather than adding another branch.
- No magic numbers: tuning values go in `shared/src/constants.ts` or `weapons.ts` with a unit in the name or a comment (ms, units/s).
- Make illegal states unrepresentable: discriminated unions for messages and phases, `readonly` fields, `as const` tables. Avoid `any`, non-null `!` and type assertions outside tests.
- Early returns over deep nesting; no flag arguments; no dead code or commented-out code; comments explain why, not what.
- Small, pure functions in `shared/` first (they are trivially testable), side effects in thin wrappers. New behavior comes with a test next to the layer it lives in.

**Design patterns: use them when they remove a real problem, not by default.**
- *Strategy / table-driven* over long `switch` or `if` chains on mode, weapon or map (game modes, weapon definitions and map registry are already data-driven, extend those tables).
- *Factory / builder* for constructing maps and entities (`MapBuilder`), keeping construction separate from use.
- *Adapter / ports* around external things (sockets, clock, randomness) so the core stays testable with fakes.
- *Observer / callbacks* for events leaving the core (kills, loot, phase changes) instead of the core calling transport code.
- *State machine* for match phases (warmup, live, podium): explicit states and transitions, no scattered booleans.
- Prefer composition over inheritance. Do not add layers, interfaces or abstract classes with a single implementation and no seam to test against.

## Conventions and gotchas

Rules that apply everywhere:

- **Shared code is deterministic.** Client prediction and the server run the same simulation from `shared/`. Do not add randomness, wall-clock time or environment-specific behavior there; use the seeded spread helpers. A change to movement or weapons affects both sides and needs a test in `shared/test/`.
- **Server is authoritative.** Hit detection is lag-compensated hitscan (rewind up to 250 ms) at a 60 Hz tick. Never trust client-reported damage or positions.
- **Protocol changes:** edit `shared/src/protocol.ts`, the server handler in `server/src/index.ts` / `game.ts`, and the client message handling in `client/src/game/client.ts` (`net.ts` is transport only, the handshake is in `client/src/main.ts`). Bump `PROTOCOL_VERSION` in `shared/src/constants.ts` for incompatible changes: anything the client predicts or draws from its own copy of the map or tables (solids, plant discs, climate pools, weapon rows, packed state layout) must match the server. Additive fields need no bump. Keep message validation strict, the server treats every client message as untrusted. The current version and its history are in `docs/protocol.md`; add the new version there.
- **Maps** live in `shared/src/maps/` and are built with `builder.ts`. Adding or changing one: follow **Maps** in `docs/maps.md` (registration, speakers and music, `maps.test.ts`, the map x mode count in `server/test/config.test.ts`, nav grid, landing and `sealOutside` rules).
- **No external game assets.** Models, textures and sounds are generated at runtime. The only bundled files are the brand images in `client/public/brand` (the logo PNGs and `cover.jpg`, the project poster used at the top of the README, as the share preview `og:image` and as the lobby backdrop, `.lobby-cover`, whose mask cuts out the wordmark printed on the poster) and the `@fontsource` fonts. The sole operator-supplied game asset exception is optional station music under `client/public/music/`. The repository bundles no tracks, and missing files leave speakers silent. Do not add copyrighted or third-party game assets to the repository. The one outside drawing is the GitHub mark in the lobby (an Octicons path, MIT), whose notice ships in `client/public/third-party-notices.txt`; a new outside icon needs its notice there too.
- **Config comes from env** (`server/src/config.ts`). A new setting also needs `.env.example`, the Server settings table in `docs/hosting.md` (and the short one in `README.md` when it is a main setting), an explicit entry in `compose.yaml` (it does not pass the whole environment through) and a case in `server/test/config.test.ts`. Every setting the server or the client build reads is listed in `.env.example`, legacy and build-time ones (`GAME_MODE`, `VITE_GAME_SERVER`) as comments; keep it complete.
- **Backend URL:** the client picks it at build time with `VITE_GAME_SERVER` (`client/src/config.ts`); the CSP `connect-src` in `vercel.json` must agree with it.
- **Hosting and secrets stay out of the repo.** No production URLs, credentials or operator instructions; `.env` files are git-ignored except `.env.example`.
- Game UI text is mostly Portuguese (a few terms such as kills and headshot stay in English); code, comments, commits and docs are in English.

Subsystem detail lives in `docs/`. Before changing a subsystem, read its file:

- [`docs/debug-mode.md`](docs/debug-mode.md) — read before changing a weapon model, skin, reload or fire animation, where the gun sits in the view, or the weapon viewer and scenario explorer (Konami code, `?viewer` URLs, the headless Chromium harness recipe).
- [`docs/weapons.md`](docs/weapons.md) — read before changing movement, stances, guns, ADS and scopes, jams, the shield, the buy and loadout menus, airdrops or weapon models. Topics: Stances and movement, Aim down sights (ADS), Scope lens camera, Weapon jams, Loadout and buy menus, Burst and suppressed weapons, Dual pistols, Ammo indicator, Revolver, Kill feed weapon icons, Airdrop pool, Tactical shield, Coplanar weapon faces, Uniforms, Visible vest.
- [`docs/game-modes.md`](docs/game-modes.md) — read before changing a game mode, its HUD, banners, economy, rounds or spectator and death cameras. Topics: Team realms, Every mode explains itself, Event banners, First blood, Hora de almoçar, Eu Entrego, Entrega Expressa, Backpack weight, Carrapeta Dourada, ZupoCoin economy (ZPC), Elimination modes, Zombie process, Elimination spectator tools, Tab board spectators, Debug defusion laptop, Death camera, Debug defusion death camera.
- [`docs/zombie-mode.md`](docs/zombie-mode.md) — read before changing zombie process, Sala de Servidores or Base Militar. It records what the owner decided and what is only tuning.
- [`docs/maps.md`](docs/maps.md) — read before changing a map, props, scenery, lifts, supplies, speakers and music, the day cycle or the weather; read **Maps** there before adding a map. Topics: Day cycle, Gale call, Weather, Store signs, Store screens, Glow and lamps, Meeting rooms and the toy train, Mall promotions and recycling, Props and scenery, Store staff, Security cameras, Ad screens, Water, Ambient motion tiers, Speakers and music, Shopping floors, Debug defusion bases, Glass lifts, Supply stands, Seasonal variants, Natal string lights, Map lights and halos, Forja: Vulcão and lava, Forja furniture and the Vulcão red, Maps, Coplanar map faces.
- [`docs/bots-and-mcp.md`](docs/bots-and-mcp.md) — read before changing server bots, the MCP pilot (`tools/mcp/`), `move_to`, spawn scoring or what agents perceive. Topics: move_to snap, Spawn scoring, MCP senses, Bot temper, Untouchable players are not bot targets, Bots hold fire into walls, Bot hammer and routes, Bot elimination rounds, Bots in zombie process, Bot interiors and the bot report.
- [`docs/protocol.md`](docs/protocol.md) — read before changing `shared/src/protocol.ts`, the packed state, snapshot rows or events; it holds the full `PROTOCOL_VERSION` history. Topics: Protocol changes.
- [`tools/video/README.md`](tools/video/README.md) — read before changing the release video engine or authoring episodes under `tools/video/`. Agents and other harnesses start at [`tools/video/AGENTS.md`](tools/video/AGENTS.md). Its [`PREFERENCES.md`](tools/video/PREFERENCES.md) holds how the videos should look and sound, and only `tools/video/game/` may import the game.
- [`docs/client.md`](docs/client.md) — read before changing key bindings, radio lines, sound packs, sprays, impact surfaces, the lobby, the graphics benchmark or the ray tracing levels. Topics: Remappable controls, Radio lines, Sound packs, Rainbow sprays, Surfaces and impact sounds, Lobby fullscreen, Graphics benchmark.

## Keep the performance tier light

The `desempenho` tier exists for weak machines (integrated graphics, old laptops). Never add a heavy feature to it.

- **Off by default.** A new visual or audio feature that costs frame time, draw calls, fill rate, memory or extra scene passes (post-processing, extra lights or shadows, more particles, bigger render targets, reflections, ray-marched passes) is a column in `QualityProfile` in `client/src/game/render/quality.ts`, on only for the tiers that can afford it, and always `false` or zero for `performance`. Say in a comment which tiers have it, as `fx.sparkle` and `lightRt` do (high only).
- **Not a branch on the tier name.** Read the profile, so the decision stays in the table.
- **Gate it at the source.** The cost must not be paid when the tier is off: do not build the objects, render targets or passes, rather than hiding their output. A feature that needs hardware support (WebGL 2, float targets) also checks the card, and falls back when it throws.
- **Test it.** Add a case next to `only the high tier sparkles` in `client/test/` asserting which tiers have it, so a later change cannot switch it on for `performance`.
- **Cheap is allowed.** Gameplay, sound, text and small effects that cost almost nothing run on every tier, as the impact sounds do. When unsure, measure on the performance tier or leave it off.

## Document every new feature

Whenever you add a feature, document it in the same change. A feature that is only in the code is not finished. Follow `skills/document-calindra-strike-feature/SKILL.md` for where to write, what to include, and when it is done.

- **Players.** Gameplay, controls, modes, graphics tiers, sounds and menus go in `docs/features.md` (the feature list), `docs/controls.md` (keys, graphics and menus) or a settings table. `README.md` stays a short overview, so add a line there only for a headline feature.
- **Settings.** A new env setting also follows "Config comes from env" above.
- **Agents.** A new MCP tool, a new field in `get_state` or a change in how agents perceive the game goes in `docs/play-with-ai.md`, in the tool's own `description` (that is what agents read) and in `.claude/skills/play-calindra-strike/SKILL.md`, copied over its plugin mirror `skills/play-calindra-strike/SKILL.md`. The MCP runs from this working tree (`.mcp.json`), so there is no pin: follow the `update-calindra-strike-mcp` skill and keep every MCP file inside the project. A new input bit in `BTN` (`shared/src/constants.ts`) needs its MCP tool in the same change: `tools/test/mcp-actions-cover.test.ts` maps every `BTN` key to a tool or to the pilot, and fails the tests (and the typecheck) when a key is missing or names a tool that does not exist. The same file maps every remappable `ActionId` (`client/src/game/bindings.ts`), so a key that is not a button bit, such as spray or the wheel, cannot ship browser-only either. The wheel order lives in `cycleWeaponSlot` (`shared/src/sim.ts`), which the client and the `cycle_weapon` tool both call.
- **Developers.** A hidden mode, a script, a table others extend (surfaces, radio lines, maps) or a rule a future change could break goes in the topic file under `docs/` that covers it (see the index under "Conventions and gotchas"), next to the closest entry. Only a rule that cuts across the whole codebase goes in `AGENTS.md` itself. Keep `AGENTS.md` under 150,000 characters (it is loaded into every agent session); detail belongs in `docs/`.
- Say what it does and where it lives, in the same short style as the rest, and keep numbers that are guesses labelled as tuning values.

## Playing the game (agents)

- For tips on how to play (MCP tools, tactics, chat and personas, team callouts, naming), consult the project skill `.claude/skills/play-calindra-strike/SKILL.md`. Gameplay instructions live only there, not in this file. The plugin serves the same text from `skills/play-calindra-strike/SKILL.md`: the two files are one skill, so copy the one you edit over the other, which `tools/test/play-skill-copies.test.ts` checks. When you play and learn something new (a tool behaviour, a map pattern, a tactic that worked or failed), merge it into that file instead of writing a new notes file, and keep the existing sections, so the next agent that plays can use it.
- Run the verification server (`verify-calindra-strike`) only to test a change. Do not play on it, because the MCP connection points at the main server on port 7350.

## Survive an interrupted session

A session can stop at any moment: out of tokens, a reboot, the harness closed or its context summarized. Work so that the next session, in this harness or another, can continue from disk alone.

- **Handoff note.** Before multi-step or delegated work, write `.handoff/<task>.md` in the main checkout (git-ignored, one file per task, so parallel sessions do not overwrite each other). From a worktree the main checkout is the parent of `git rev-parse --path-format=absolute --git-common-dir`.
- **What it holds.** The goal in the user's words, branches and worktrees, what is done, in progress and next, the commands that verify it, the agents and servers you started, and questions waiting for the user. Update it after each stage, not at the end.
- **Commit each stage** in the task's worktree. A delegate that cannot commit hands back to the lead, who commits at once.
- **Nothing needed to resume lives only** in a temp or scratchpad folder, a harness variable or the chat: a reboot clears them. Put delegate briefs in the note.
- **On start,** read `.handoff/` and check it against git, the note may be stale. An approval to push or delete written in a note does not carry over, ask again.
- **Delete the note** once the task is merged.

## Git

- `origin` is the `sandhilt` fork, `upstream` is `gabriel-accetta/calindra-strike`.
- **Worktrees go in `.worktrees/`** of the main checkout (git-ignored), never in a sibling folder: from the main checkout, `git worktree add .worktrees/<name> -b <branch>`. Run `npm install` inside the new worktree before any test: without its own `node_modules`, Node walks up and loads the packages of the main checkout. Remove it with `git worktree remove` once the branch is merged.
- Default branch is `main`. Commit messages are short, imperative, in English.
- Record every change in `FORK_CHANGES.md`, the history of this fork against `upstream`, in the same change. Read and follow `.claude/skills/record-fork-changes/SKILL.md`.
