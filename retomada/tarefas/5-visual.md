# Stage 5, looks: the hazards of the Base Militar

Goal: a player on the Base Militar sees each hazard and understands it before it hurts. You write the views. They are pictures only: the server owns the rules.

Read in this folder: `AGENTS.md` (sections "Keep the performance tier light" and "Clean code"), `shared/src/base/hazards/*.ts` (the states you draw), `shared/src/maps/base/hazards.ts` (`BASE_HAZARDS`, every place, world units), `client/src/game/render/base-escape-props.ts` and `client/src/game/render/base-helicopter.ts` (style, pooled smoke, `dispose`), `client/src/game/render/eruption-view.ts` or whichever file draws the Forja volcano's lava (reuse its lava look), and `client/src/game/render/quality.ts`.

## Files

`client/src/game/render/base-hazards.ts`, split into more `base-hazard-*.ts` files if it passes 500 lines, and `client/test/base-hazards-view.test.ts`.

`export class HazardsView { constructor(places: BaseHazards, profile?: QualityProfile); readonly group: THREE.Group; update(state: HazardPictures, dt: number, eye?: Vec3): void; setQuality(profile): void; dispose(): void }`

`HazardPictures` is an interface you export: every field optional, each one the state type of its rule module. A missing field means at rest.

## What the owner wants to see

- Electric fire in a sealed room: flames only while it burns, sprinklers raining from the ceiling, then steam. No standing bonfires anywhere.
- Radiation: a cask that tips over, leaks and is upright again later. Drips from the ceiling and seeps down walls look liquid, like the Forja lava but green. No fire near radiation.
- Flood: a water surface that rises and falls in each zone, with a flat ripple.
- Lava: comes out of storm drains in the floor and spreads, like the Forja volcano.
- Quake: rubble boxes that block a passage, with dust when they fall.
- Loose cable: hangs, sparks and crackles near a breaker box.
- Duct events: steam, gas or sparks out of the vent, with a pulse before it hurts.
- Mines: low discs half in the sand, a blink when armed, a blast with sand.
- Lightning: a bolt on a lightning rod, sometimes on the ground, with a ring where it will hit.
- Nitrogen: a white cloud low on the floor, frost on the tanks.
- Accidents: something breaks, burns with black smoke that turns white, and goes back to its place.

## Limits

- No THREE light, no shadow, no post effect, no external asset, no `Math.random` (derive variation from an index).
- Pool and share: `InstancedMesh`, shared geometry and materials. At rest, at most 12 draw calls. With everything on, at most 45.
- On the `performance` tier halve the particles and skip decoration through a profile number. Never hide the danger itself.
- Objects at rest are not updated.
- TypeScript that Node can strip: no enum, namespace or constructor parameter properties. Keep `.ts` in imports. No `any`, no non-null `!`.
- Create only the files listed. Do not edit existing files. Do not commit.
- Tests: `node --test client/test/base-hazards-view.test.ts`. Cover each hazard at rest and active, draw calls, both tiers, dispose.
- Report: files, exports, draw calls at rest and with everything on, what you did not check.
