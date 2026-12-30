---
name: calindra-strike-navigation
description: How movement and pathing work in Calindra Strike (nav grid, steps, jumps, drops, getting unstuck). Use when move_to fails or is slow, when picking destinations on Forja or Escritório, or when an agent stands still or loops against a wall.
---

# Calindra Strike navigation

The pilot routes with `NavGrid` from `server/src/nav.ts`, the same grid the server bots walk. Knowing its rules tells you which `move_to` targets will work.

## What the grid is

- One node per standable surface in every 48 unit column of the map. That includes floors, crate tops, desks and roofs, so one `x, z` can have several heights.
- Nodes connect to their 8 neighbours when the hull fits and a clear line exists between them.
- Edge types.

| Edge | Height change | Cost |
| --- | --- | --- |
| Walk | up to 18 units (stairs, kerbs) | distance |
| Jump | up to 40 units (a plain jump reaches 45) | 1.8 times distance plus 30 |
| Drop | down up to 300 units (roofs, perches) | 1.3 times distance |
| Lift | between the floors of a glass lift (Shopping Valhalla) | ride time at walking speed |

Anything above 40 units up, or farther than 300 down, is not an edge (except a lift ride). The sky clip above y 600 is ignored.

## Floors and lifts (Shopping Valhalla)

- Three floors: térreo (y 0), praça de alimentação (y 192) and Mirante (y 384). `get_state` `you.floor` names yours and `lifts[].floors` lists the heights. `move_to` takes an optional `y`: give the floor height to go to another floor, and the pilot takes escalators or the glass lift by itself. Without `y` the goal is on the floor you stand on (a goal moved out of a lift shaft returns the exit floor's `y` in the intent, with a `note`).
- A glass lift is a field, not a vehicle: stand inside its shaft and you rise at a constant speed (crawling at each floor, holding at the top), hold `crouch` to go down. Step out through the doorway while the cab is level with the floor; the ground floor doorway faces the atrium, the others open across the atrium edge. Jumping does nothing inside. If you ride by hand, `crouch({ on: true })` to go down and turn it off again (`on: false`) before you hand navigation back to `move_to` or `hunt`: the latched crouch is added to the pilot's commands and would keep the cab going down.
- The pilot and the server bots use the same grid: lift edges join the shaft cells of each floor, and nothing else leads into or out of a shaft between floors.

## Choosing destinations

- `move_to` is checked before it starts. With no `y`, a goal the height you stand at cannot reach is first tried on the other reachable floors at its x,z (nearest height first), and the `note` names the floor taken. The point must be within 72 units of a standable node, must be connected to you by a path, and is moved when it sits inside solid geometry: the call goes to the nearest standable spot you can walk to within 160 units (height counts as distance, so a platform a step above beats ground far off; with `y` given only spots on that floor; never a lift shaft; not while skydiving without `y`) and the reply says so in `note` and `snapped` (`from`, `to`, `offsetUnits`; `intent` holds the new x, z, y, and `get_state` `you.intent.note` keeps it while this `move_to` is the intent, also after you arrive, until another intent replaces it). The boundary wall counts as solid, so a point outside the map that lies in it is moved inside the same way (Forja `-1600,-1600` goes to `-1512,-1512`), unless no reachable standable spot is within 160 units (Forja `-1700,-1700`: solid refusal); a point past the wall's outer face has no solid and no ground within 72 units and fails as unreachable (Forja `1900,0`); a point outside the map with a ground node within 72 units but the `y` of another floor fails as "No floor near y=192 at that x,z (the nearest is at y=0)" (Shopping `1518,-1504` with `y` 192), and one in the wall with no spot within 160 units on the asked floor gets the solid refusal. A point in or beside a lift shaft is moved to the floor's doorway first (the `note` says so; a floor with no walkable way out of the shaft fails with "Target is inside the lift shaft and floor y=N has no walkable way out of it"); if a bug's desk or crate stands on that doorway the snap runs from the doorway and the `note` holds both sentences joined by "; ", the shaft one first. Otherwise the call fails with an error that says which. A point inside solid geometry with no such spot near (past 160 units, or none on the `y` you asked) fails with "Target intersects solid map geometry at y=..." and lists, in brackets, the floors near that x,z that `move_to` can be asked for with `y`, each marked `walkable from here` (a retry with that `y` is accepted) or `not reachable on foot from here` (a floor the call would refuse for another reason is left out); "Target unreachable on navigation grid" means no standable ground there or no path to it (it also lists other floors, or says "outside the map or in lava" when there are none). Each `get_state` `scene.landmarks` entry gives its authored floor as `y` beside `pos: [x,z]`; pass that `y` to `move_to` to reach its floor: retry with a `y` from the list, or move about 45 units off. Landmark notes:

  | Landmark | What to give `move_to` |
  | --- | --- |
  | Forja / Vulcão Bigorna centre | It is the anvil's core. Without `y` it goes to the platform step beside it; use `y` 96 around it (for example `0,-160,y96`, where airdrops lie); only the core's top, `y` 208, is ground at the centre and is not reachable on foot |
  | Centre `(0,0)`: Bigorna (Forja, Vulcão), Copa (Escritório), Chafariz (Shopping, Natal) | A solid object stands on the centre (core, kitchen island, fountain), so `move_to 0,0` goes to the spot beside it (the Bigorna: the y 96 platform step 76 units away; with `y` 0 it is refused, as no ground step of that floor is near) |
  | Poleiro (four) | Skydive-only perches (`y` 232); not reachable on foot |
  | Contêiner landmark | Its `y` is 0, the ground beside it; give `y` 104 for the roof |
  | Mirante shops and supplies | Landmark `y` is 384 |
  | Food court and the Mirante escalator foot | Landmark `y` is 192 |
  | Shopping escalator from the ground floor | The landmark is mid-body; use the reported `y` 0 and it goes to the spot beside it |
  | Escritório Mezanino | Landmark `y` is 128 |
  | Planted bug | A 50 x 50 x 30 desk plus the hull radius around it |

  Right after a join or a map change, while dead, or while you are still skydiving (without `y`), `move_to` waits up to 8 s for a landed living snapshot before checking, and if none comes it fails with `Waited 8.0 s for a living player snapshot: ...` followed by the reason (no snapshot received yet, you are dead and waiting to respawn, the match is on the podium, or the elimination round is waiting or paused); a later `hunt`, `stop`, `aim` or `move_to` cancels the waiting call.
- A goal with no connected path returns no route. Pick another point. Do not retry the same one.
- Re-issue `move_to` only when the goal changes. The intent persists between your calls and the pilot keeps following it. Server bots re-plan every 1.5 seconds and after every fight.
- Higher ground is reachable by jump edges and then usable as cover. Dropping off a roof is allowed and fast but loses height you may not get back.

## How the pilot walks

- A waypoint counts as reached within 26 units horizontally and 40 vertically.
- It only walks forward once it faces the waypoint within about 70 degrees, so sharp turns cost a moment.
- It jumps when it is within 72 units of a jump edge and standing on the ground.

## Getting unstuck

Every 0.75 seconds the pilot checks whether you moved less than 10 units. While you `hunt`, three failed checks in a row make it jump, pick a random reachable goal and re-plan. With `move_to` or `attack` it only jumps and keeps your original goal. If `get_state` shows the same position for several waits, send a different `move_to` instead of waiting.

## Jump and crouch yourself

- `jump` is a single jump and fails in the air. Use it to clear a ledge or a low crate when `get_state` shows the same position after a wait. It does not replace `move_to`.
- `crouch {on: true}` stays set, even while idle, until `crouch {on: false}` or until you respawn. You move at 34 percent of top speed while it is on, so turn it off before a long `move_to`.
- `walk {on: true}` is the `Shift` key. It stays set, also while idle, until `walk {on: false}` or until you respawn. Walking is silent for human players but you move at 52 percent of running speed, so turn it off before a long `move_to`. Bot hearing does not depend on it.
- All of them need a living player. `get_state` shows `you.onGround`, `you.ducked` and `you.actions` (`crouch`, `zoom`, `walk`).

## Numbers worth remembering

| Fact | Value |
| --- | --- |
| Standing and crouched height | 72 and 36 units |
| Top speed | 250 units per second |
| Crouched, walking | 34 percent and 52 percent of top speed |
| Hammer in hand | 280 units per second |
| Bunny hop speed cap | 1.2 times top speed |
