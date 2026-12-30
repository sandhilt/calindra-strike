# Stage 6, looks: the rewards of the Base Militar as 3D views

Goal: whoever enters a room sees at once that it holds something worth taking. This task only draws. It does not wire the match.

Read: `AGENTS.md`, `retomada/regras/access-power-defence.md` 10 and 11, `retomada/regras/escape.md` 11, `shared/src/maps/base/rewards.ts`, `shared/src/base/rewards-wire.ts`, and the views to follow in style and cost: `client/src/game/render/base-hazards.ts`, `base-hazard-nitrogen.ts`, `base-escape-props.ts`, `base-dog.ts`, `base-scenery.ts`, `client/src/debug/scenario-hazards.ts` with their tests.

1. `client/src/game/render/base-rewards.ts`: `RewardsView(places, profile)` with `update(picture, dt, eye)`, `setQuality`, `dispose` and `group`. The picture is what `readRewards` returns plus the ages the views need.
   - Gun lockers: open steel doors with the game's own weapon model inside, taken from the function that builds the first person or world weapon. The gun is gone while the locker restocks.
   - Caches: ammunition box, serum in a cold case, vest and rifle on a stand. Closed and dark while restocking.
   - Hidden find: one per kind (ammunition, serum, clean spring, blue crystal, the dog waiting), with a soft glow that shows from about 300 units.
   - Boron bars and blue reagent, on the floor or in the place, and the sample.
   - The being in the laboratory tank: a glass cylinder of murky liquid with something alive in it, slow at rest, agitated while the reactor is hot. Eerie, not gory.
   - The reactor core: glow and rods that follow the heat, steady blue when calm.
   - Patients on the first beds of each ward, still, with a sheet. The sick breathe, the ones in the morgue do not. No faces needed.
   - The dog beside its friend, with a smooth blend between snapshots.
2. A row **recompensas** in the scenario explorer, URL `reward=`, one entry for each of the above, like the row **perigos**.
3. Tests like `client/test/base-hazards-view.test.ts`: what appears for each picture, `dispose` frees everything, `performance` builds no light and no transparent layer it can avoid.
4. Docs: `docs/debug-mode.md` and one line in `FORK_CHANGES.md`.

Limits: no external assets. Merge geometry and share materials: about 25 draw calls for all of it, none for what is over 1400 units away. No coplanar faces. Do not edit `client.ts`, `hud.ts`, `server/`, other worktrees or existing views, except to export a function you reuse. No commit, no push, no server, no browser. Write files as you go. `--test-concurrency=2` at most. Report files, signatures, draw calls, and what you did not verify.
