# Novidades upstream recordings

Run one script at a time from the repository root with Node 24. For example, run
`node tools/video/episodes/novidades-upstream/recorders/xctf.ts`.
Reserve loopback ports 7461–7469 for these temporary servers. Each take replaces
`tools/video/out/novidades-upstream/match-<recording>.json`. Keep these files local.
Run carrapeta before h12-forja. The two peek views share a clock and a single run.

| Recording | Script | Shots (including composition inputs) | Same scene on rerun? |
| --- | --- | --- | --- |
| carrapeta | carrapeta.ts | m4, s13c | No, bot match |
| h12-forja | h12-forja.ts | y26a, y26b, y26c, y20, y05, vs2, y23c, y23d, y27b | Same as the local carrapeta take with weather seed 9. New bot matches differ |
| lms | lms.ts | e13a, m5, y07, y27a | No, bot match |
| gincana | gincana.ts | m6, e13b, s13b | No, bot match |
| xctf | xctf.ts | e03e2, y01b, e16k, y27c | No, bot match |
| xagents | xagents.ts | e10a, e10b, e10d | No, scripted chat with bots |
| xlunch | xlunch.ts | m2 | No, four pilots hunt |
| xnatal | record-natal.ts | y03a, y03b | Scripted lineup, spawn and standing order vary |
| xmove | xmove.ts | e08a, e18b, e08c | Scripted route, timing varies |
| xzpc | xzpc.ts | e06, y10b, y11, y12, y11d, y22b, y07o | Scripted buys, landing time varies |
| xgold | act-h14.ts | y29 for y29x | Scripted buy, landing and purchase times vary |
| xshield | xshield.ts | y04 | No, actors find a firing lane at runtime |
| xjam | xjam.ts | y06 | No, waits for a random jam |
| xstreak | act-streak.ts | y08 | No, pilot combat and kill times vary |
| xpick | act-pick.ts | e16q | No, pilot combat and loot position vary |
| xespiarF | act-h15.ts | y33a | Scripted peek, approach time varies |
| xespiarN | act-h15.ts | y33b | Same peek as xespiarF, first person |

The e03e2 and y01b shots use the xctfm variant of xctf. The flaglessTdm replay transform sets match.mode to tdm and clears fl in every snapshot in memory. No second recording is needed.

The scene scripts share the launchers in act.ts, act-h2.ts and record.ts.
The original spectator recorder took an already running room. The three bot
launchers approximate those rooms using the recorded map, mode and player count.
The weather variant derives from the new recording. The player replay starts
at welcome, so xgold retains the wallet without a separate xgoldw patch.

Read the printed event times before filming. Repeat failed takes and check
the actor names, camera targets and `from` in takes.ts against the new rows.
For example, set y29 to the buy time minus 4.4 seconds and both y33 views to
the lean time minus 0.6 seconds. The original y23c camera follows the original
crate path. Reframe it for the new drop. A different player name can also
make the spectator follow action fail. Review the stills before the full run.

## Old start screen on the cover

The delivered cut opens with the original game's start screen before `e00`. The episode does not rebuild that part, because the screen only exists in `upstream/main`. To film it, check out `upstream/main` in a temporary worktree, start its server with `node --experimental-transform-types server/src/index.ts`, serve its client with Vite (`VITE_GAME_SERVER` pointing at that server) and capture the page at 1920 × 1080. Remove the worktree afterwards.

## Parts that only exist in the delivered cut

The delivered cut has two parts that this module cannot rebuild from the repository. The before and after of six original guns needs the old models from `upstream/main`, which this branch does not contain. The turning 3D models of the Carrapeta and the Azeitadora on the Carrapeta cards exist only as rendered sheets, and those sheets are not committed.
