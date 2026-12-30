Read AGENTS.md first and follow it, then docs/game-modes.md, docs/protocol.md, docs/bots-and-mcp.md, docs/maps.md (Maps section). You work in the git worktree at the current directory, branch feat/fecha-negocio. Edit files here only. Do NOT commit, push, or touch other worktrees.

GOAL: ship "Fecha Negócio", the CS 1.6 assassination mode (as_) with a Calindra theme. One team escorts the client (the VIP) on foot from their base to the signing room; the other team makes the deal fall through. The owner's draft is IDEIA-FECHA-NEGOCIO.md (Portuguese). Its open decisions are settled below.

DESIGN (settled; report a flaw instead of silently deviating)

Mode id `negocio`, label "fecha negócio". MODE_RULES: teams true, killScore false, objective true, economy true, loot 'round'. It is a one-life-per-round mode: `isEliminationMode('negocio')` is true, and it reuses the `elimination` round state, roundEntry (30 s late join), round watching, fallen fading, idle and bounds rules. Review every use of isEliminationMode; where a rule is about "last one standing" and not "one life per round", branch through a table or a small function, not scattered `mode ===`.

1. Pure rules: new shared/src/deal.ts, tests in shared/test/deal.test.ts, constants in constants.ts with units.
   - `DealRound { escort: 0|1; vip: number; exit: number }`.
   - `pickVip(candidates, turns)`: humans of the escort before bots; among them the one who was VIP least often in this match, then the lowest id. Turns are kept by the player's stable identity across a reconnect. Reset per match.
   - `pickExit(map, base, roll)`: see EXIT RULE.
   - `dealOutcome(...)`: a discriminated union with exactly one result, in this precedence when several happen in one tick: VIP left -> void (nobody scores, sides do NOT swap, a new VIP is drawn); VIP dead -> rivals ("a dead client signs nothing"); VIP in the signing room -> escort; every rival dead -> escort; clock -> rivals. Losing every escort does not end the round while the VIP lives. Only the VIP inside radius DEAL_EXIT_RADIUS_UNITS (96, tuning) and within one step of the exit's floor height counts, on the ground.
   - `inNoLanding(area, x, z)`: a vertical column of DEAL_NO_LANDING_RADIUS_UNITS around the exit.
   - Numbers (tuning): round 90 s (reuse ELIMINATION_ROUND_MS), 4 rounds to win, VIP armour 200, pause as in the other rounds.
2. Protocol: event `{ k: 'deal', what: 'start'|'signed'|'secured'|'lost'|'late'|'void', team, by }` (signed: VIP arrived; secured: rivals all down; lost: VIP died; late: clock; void: VIP left; team is the winner, or the escort for start and void). Snapshot field `dn: [escort, vipId, exitIndex]` only while a deal round plays or pauses. PROTOCOL_VERSION 62 -> 63, history in docs/protocol.md. Validate and default as the neighbours do.
3. Server (server/src/game.ts). Keep the new logic in its own methods or a small module; Game is already 2661 lines.
   - The escort swaps after every scored round. Autobalance: the existing rule moves someone only when all are on one side; also even the sides (difference 2+) at a round's start, never moving the VIP during a round.
   - The VIP spawns on foot at the escort's base (the walking-height base `ctfBases`), landed, with the normal landing protection, facing the map's centre. The others skydive as today. The VIP kit: PISTOL in both slots plus the hammer, 200 armour, 100 health. The VIP cannot buy, take loot or pick up an airdrop, and a bot VIP does not shop; the client hides those hints and says why the buy menu is closed. Supply stands may heal the VIP but never lower their armour.
   - No landing near the exit, both teams: the spawn draw skips the area, its fallback never lands inside it, and the glide simulation does not let a dropping player enter the column. The rule lives in shared/src/sim.ts (skydive), fed through a field on CollisionWorld like `snowCover`, set by the server and by the client's prediction from `dn`. Remove the inward velocity before the move rather than teleporting the player afterwards, so nobody is pushed into a wall. It only affects a player while `dropping`. Test it on every map, from several headings, at normal and dive speed, including the Shopping's upper floors.
   - The volcano does not erupt in this mode (a flood would cut off the client's only walk). Say so in docs.
   - ZupoCoin: a round win pays through payRound; the VIP who signs gets rewardObjective.
   - A round cut short by the match clock scores for nobody.
   - Per-mode score limit, vote and rotation, warmup (plays as the other elimination modes do), config test count.
4. Bots (server/src/bot.ts): a bot VIP walks to the exit and advances instead of duelling, shooting on the way; escorts keep with the VIP, some ahead; rivals split between guarding the exit (outside the no-landing column is not required once on foot) and hunting the VIP. Bots must not stall: a bot-only match must reach round ends. Extend tools/bot-floors.ts so it runs this mode and prints the outcome tally.
5. Client:
   - mode-brief.ts text; the brief stays about 5 s for a VIP who starts on foot (keepsModeBrief is false for them today).
   - Role line and exit marker: reuse DeliveryTargetView or its pattern; both teams see the signing room and its distance, and the no-landing area while they glide (one cheap ground ring, all tiers).
   - Only the escort sees the VIP's marker through walls (name tag/marker with the briefcase icon). Rivals see the suit but no marker. Spectators see both.
   - The VIP wears a dark suit with a tie and carries a briefcase, generated geometry, over any outfit, on every graphics tier, for bots and humans, also on their corpse and in the debug scene. Follow avatar.ts and outfit-kits.ts. Check the coplanar tests.
   - Banners: signed "CONTRATO ASSINADO", secured "NEGÓCIO GARANTIDO", lost "PERDEMOS O CLIENTE", late "O CLIENTE DESISTIU", void "REUNIÃO REMARCADA". Pick wording for a subtitle from the viewer's side. The generic round banner must not double them. HUD score unit "rodadas"; the timer shows the round clock as in Gincana.
   - A round-end sound from existing generated sounds.
6. MCP: role ("vip"|"escort"|"rival"), the VIP and the exit in get_state (the VIP's live position only for the escort, or when the rival could see them by the same rule the tool uses for enemies), `hunt` follows the objective, docs/play-with-ai.md, tool descriptions, and both copies of the play-calindra-strike skill identical. No new button.
7. Debug: a scene in client/src/debug/scenario-mode.ts and scenario-explorer.ts.
8. Docs in the same change: docs/features.md, docs/game-modes.md, docs/protocol.md, docs/bots-and-mcp.md, docs/debug-mode.md, docs/hosting.md, .env.example, README.md only if it lists modes, FORK_CHANGES.md under 2026-12-29 following .claude/skills/record-fork-changes/SKILL.md. Tuning numbers labelled.
9. Do not delete IDEIA-FECHA-NEGOCIO.md or retomada/; the lead does that.

EXIT RULE: the candidates are the map's deliveries whose straight ground distance from the escort's base is at least DEAL_EXIT_MIN_SHARE (0.6, tuning) of the farthest delivery's; draw evenly, and do not repeat the previous round's exit when there is another. Measured on 2026-12-29: every delivery is reachable on foot from both bases on all five maps; this leaves 4 exits per team on Forja (walks of about 9 to 12 s) and 3 on the Escritório (7 to 9 s); the Shopping has 32 deliveries on three floors, walks up to 19 s, some routes by jump edges or a lift. No delivery is within 500 units of a base. DEAL_NO_LANDING_RADIUS_UNITS starts at 400 (tuning). On Forja, Vulcão and the Escritório the exits lie inside `dropArea`, so test, for every map, team and candidate exit, that at least half of that team's landing half stays free, and lower the radius if the test cannot pass. The walks are short against a 90 s round: report from the bot runs how long rounds last and which outcomes occur, so the lead can tune.

TESTS: node:test, behaviour not implementation. Pure rules (every outcome, the same-tick precedence, VIP rotation, exit draw); Game tests driving a whole match for each of the five endings, side swap, void without swap, late join never VIP, VIP restrictions, no landing inside the column, reconnect; protocol; client pure functions (banner text, role line, who sees the marker); MCP view.

STYLE: no dead code, no `any`, no non-null `!` outside tests, comments say why, small functions, no new dependency, surgical diff.

LIMITS: other agents share this machine. Never run the whole test suite. Run only the test files you touch or that cover what you touched, with --test-concurrency=3, plus the typecheck. No browsers, no dev servers.

FINAL MESSAGE (under 450 words): files changed by area, how each point was met with file:line, deviations or flaws found, exact commands with results, bot-floors outcome tally per map, what you could not verify.
