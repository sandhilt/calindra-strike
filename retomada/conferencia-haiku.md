# Checked against the code (Haiku, 2026-12-29). 37 of ~45 citation groups held.
Corrections to proposta-codex-astra.md:
- Late join is open for 30 s in elimination rounds (ELIMINATION_ENTRY_MS); freezing the roster is a change.
- `p.using` is set per queued command, several per tick at most, not once per tick.
- defuse.ts: no grounded check, no line-of-sight check, 7 s timer, starter is insertion order.
- Hammer also has a heavy swing: 95 damage, 60 ticks (weapons.ts:236).
- Map x mode count: 37 today (5 maps x 8 modes - 3); recount after fecha-negocio lands.
- speech.ts is speechSynthesis only; no siren exists.
Missed integration points: isEliminationMode users; round start waits for a quiet volcano; hasPlayerPoints; announce text in client.ts:2092; score unit bomb.ts:145 and overlays.ts:610; ALL_MODES default rotation; tests pinned to mode lists (protocol, loot, economy, mode-brief, scenario-mode, weapon-skin); tools/brains.ts:32; tools/mcp/tools.ts:132; session.ts:857.
Not checked: the nav clearance probe table, HUD claims.
