Read /home/sandhilt/.claude-work/plugins/cache/cursor-plugins/pstack/0.15.50/skills/poteto-mode/worker.md before anything else.

Goal: on the Base Militar map of Calindra Strike, survivors of the zombie mode escape by helicopter. You write part of the pure rules, with tests. Another agent wires them into the server later.

Work in /home/sandhilt/workspace/calindra-strike-zombie-map. Read first:
- AGENTS.md (rules of the repo)
- /home/sandhilt/workspace/calindra-strike-zombie/retomada/tarefas/4-fuga.md (the brief, it wins over everything below it)
- /home/sandhilt/workspace/calindra-strike-zombie/retomada/regras/escape.md and /home/sandhilt/workspace/calindra-strike-zombie/retomada/regras/access-power-defence.md (exact numbers, places, texts)
- shared/src/base/barriers.ts and shared/test/barriers.test.ts (the style to follow)
- shared/src/maps/base/geometry.ts and doors.ts (coordinates: the rules use preview units, `scale()` turns them into world units; the map is mirrored)

Rules:
- Pure and deterministic: no Math.random, no clock, no Node or DOM API. Take the tick and a `random: () => number` as arguments. Time constants in ticks, derived from the tick rate, with the unit in the name.
- Plain readonly state, a `step...` function that returns the next state and a list of typed events (discriminated unions). Many players at once, never one "me". No Portuguese text in the rules: the events carry data and the client writes the text.
- Erasable TypeScript only, .ts in imports, node:test and node:assert/strict. No any, no non-null !, short comments that say why.
- Create ONLY the files listed below. Do not edit any existing file, not even index.ts: list the exports you need added in your report. Other agents are editing other files in this same folder.
- Do not commit, do not push, do not start servers or browsers, do not touch other worktrees.
- Check with: node --test <your test files>, and node --run typecheck.
- Report: files, exported names and signatures, choices the brief left open, what you did not verify.

Your files: shared/src/base/helicopter.ts (states, breaking, repair, blast, landing, last call, take-off) and shared/test/base-helicopter.test.ts.
Spare parts, fuel and civilians (helicopter-supplies.ts, civilians.ts), turrets, Code Red, satellite and falling aircraft were written by other agents in the same folder. Take their answers as plain arguments (part in hand, fuel enough, civilians still outside).

Then review those other modules in shared/src/base/, without editing them, against the brief and the rules. In the report list the real defects, worst first, each with file, line and the case that fails.
