Read AGENTS.md first and follow it, then docs/maps.md in full. You work in the git worktree at the current directory, branch feat/zombie-mode. Edit files here only. Do NOT commit, push, or touch other worktrees.

GOAL: stage A of a zombie mode (retomada/design.md): add the map "Sala de Servidores" (id `servidores`), a data centre with a duct system people walk through, with a central reboot terminal. Only the map now. Add no game mode, no protocol message, no speech.

Inputs: retomada/proposta-codex-astra.md section 5-6, retomada/proposta-agy-neon.md section 5-6 (two layout proposals), retomada/conferencia-haiku.md (corrections).

LAYOUT (settled in outline, you own the details)
- Bounds about X +-1152, Z +-960, multiples of 48, point-symmetric for the two teams, open to the sky for the glider drop, sealOutside and roof clips so nobody lands outside or gets stuck on top.
- Centre: a glass-walled core room with four doorways and a solid reboot terminal desk at the origin. MapDef gets an optional `terminal` ({x,y,z}); only this map sets it.
- Server rack rows forming aisles, cable trays, a cooling plant corner, a raised catwalk with stairs. Cover breaks long lines; no sightline longer than about 1400 units through the core.
- DUCTS: a connected network of solid sheet-metal tunnels with an inside of 96 x 96, on the 48 grid so bots route through them: a perimeter run on each side, branches into the aisles and to the catwalk level, at least 8 mouths. MapBuilder.duct() is non-solid, so build walls and roof from solid boxes, with a new small builder method if it removes repetition. Every duct has two or more exits: no dead ends to camp in. Mark mouths with a grille frame. Optional MapDef `ductMouths` ({x,y,z,yaw}) lists them; the zombie spawn will use it.
- Alarm beacons: a prop with a red lens, at least 4, static for now (no light source), cheap on every tier. Their positions are readable by the client later.
- Everything the registry and tests expect: flag bases, sites for both teams, 6 to 10 mirrored deliveries, supplies, airdrop points, semantic landmarks, speakers and a station following the neighbours, plaques in Portuguese with server-room jokes. No food court.
- Protocol version: a new map changes nothing for the old ones, but follow what docs/protocol.md says about maps. If a bump is needed, use 64 and say in the history that 63 is the Fecha Negócio mode on another branch.
- Docs in the same change: docs/maps.md, docs/features.md, .env.example/hosting if maps are listed, FORK_CHANGES.md under 2026-12-29 following .claude/skills/record-fork-changes/SKILL.md. Update the map x mode count in server/test/config.test.ts and other tests pinned to the map list.

PROVE IT: tests that (1) the server NavGrid (server/src/nav.ts) routes between both bases, every delivery, site, supply, duct mouth and the terminal; (2) a walk exists that stays inside the ducts between at least two pairs of mouths; (3) a standing player fits through every duct (shared simulation, walked with real commands); (4) the existing maps, landing, coplanar-face and deliveries tests pass. Then run bots with tools/bot-floors.ts on this map for tdm, ctf, defuse, lms and gincana with 8 bots, 120 s, 1 seed, and report stuck counts next to the Escritório's.

STYLE: no dead code, no `any`, no non-null `!` outside tests, comments say why, no new dependency, no external assets, nothing heavy on the performance tier.
LIMITS: other agents share this machine. Never run the whole suite; only files that cover what you touched, --test-concurrency=3, plus the typecheck. No browsers or dev servers.
FINAL MESSAGE (under 400 words): files changed, an ASCII plan, measured numbers, test commands with results, deviations, what you could not verify (you cannot see the 3D view).
