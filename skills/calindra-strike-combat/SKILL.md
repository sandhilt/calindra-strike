---
name: calindra-strike-combat
description: Fire discipline and weapon handling for Calindra Strike, taken from how the server bots fight. Use when choosing between attack, hunt and move_to in a fight, picking a weapon or range, deciding when to reload, scope or retreat, or when an agent is losing duels.
---

# Calindra Strike combat

The server bots in `server/src/bot.ts` play by the same rules as you, so their habits are a tested recipe. The pilot behind `attack`, `hunt` and `move_to` is that same brain (`BotBrain`), with its skill set by the MCP's `--skill` option (0 to 1, default 0.7). This skill is for the decisions that stay with you.

## Aim

- Aim point is the chest by default. Standing, the chest is 44 units above the feet and the head 64. Crouching, 20 and 30.
- Headshots multiply damage by 4 for pistols, rifles, SMGs, snipers and LMGs, by 2 for each shotgun pellet and by 1.4 for the hammer. The hitbox is small. A shot only lands when your aim is inside `atan(12 / distance)` plus 0.6 degrees of the target for the body, and `atan(7 / distance)` plus 0.6 for the head. At 1000 units the head window is about 1 degree.
- Do not fire while still turning toward the target. Bots wait until the aim error is under that tolerance and only then press fire.
- Switching targets costs a fresh reaction and fresh aim error. Bots even bias toward the current target (a 30 percent distance discount) to avoid flicking between people. Prefer finishing one enemy with `attack` over re-running `hunt` mid-duel.

## Firing

| Weapon type | How to fire |
| --- | --- |
| Automatic (rifle, SMG, LMG) | Bursts of 3 to 8 rounds, then release for about a quarter of a second so recoil resets. Do not hold the trigger down. |
| Semi-automatic | One fresh press per shot. |
| Burst (Skuld G18, Freyr F2) | One fresh press fires up to three rounds on the same tick. MCP `fire {ms}` taps throughout the request and can fire several bursts. |
| Shotgun | Close range only. Pellet damage falls off fast past about 3000 units. |
| Hammer | Run straight at the target and swing inside about 80 units. Holding it runs at 280 units per second, 12 percent faster than a pistol. `fire {heavy: true}` is the heavy swing: 95 damage once a second instead of 55 every 0.45 s. |

## Movement while fighting

- Stand still to shoot and strafe between bursts. Spread grows when you run. The bots counter-strafe for 20 to 50 ticks (a third to nearly a second) in a random direction, then reverse.
- Bots walk toward a target that is farther than about 1100 units while they strafe. Do the same instead of trading shots at the edge of your weapon's range.
- Crouching shrinks your hitbox and tightens spread. Use `crouch {on: true}` for a held position and `crouch {on: false}` before you move again, because crouched you walk at 34 percent speed. `walk {on: true}` (`Alt`) is silent but slower, and `walk {on: false}` goes back to running.

Heimdall M4 and Hel TMP have reduced shot gain in `get_state.sounds` and can be heard over a shorter distance.

## Scopes

- Vidar AUG and Odin SG accept `zoom` levels 0 and 1. Mjölnir, Ullr Scout, Fenrir G3 and Surtr 550 accept 0 to 2. Level 0 drops the scope. Read `you.maxZoom` for the supported level. On guns with ADS, level 1 holds the sights up.

### The AWP (Mjölnir)

- Scope in before the shot when the target is farther than about 350 units. `zoom {level: 1}` or `{level: 2}` scopes (FOV 40 then 10) and `{level: 0}` leaves the scope. Close up, scoping only costs you time.
- Once you call `zoom` the pilot stops scoping on its own until you respawn. Call it again for each target distance. Scoped, you move at 150 units per second instead of 210 unscoped, so stand still before the shot.
- 115 damage kills with one body shot. The scope drops while you work the bolt and returns on its own.
- Unscoped shots are inaccurate. Do not use it as a rifle at close range, `switch_weapon {slot: "secondary"}`.

## Ammo discipline

- Reload when no enemy is in view and the magazine is under 40 percent. The pilot does this itself, so call `reload` (`R`) only when you want a full magazine before a fight you can see coming. It errors for the hammer and does nothing with a full magazine or no reserve. Reloading drops the scope.
- `switch_weapon {slot}` is the `1` `2` `3` `Q` keys: `primary`, `secondary` (alias `pistol`), `hammer` or `last` (the weapon before this one). `get_state` shows what each slot holds in `you.slots`; `last` is null when no previous weapon is available. A switch takes a moment to deploy and cancels a reload and the scope, so do it before the duel, not in it. The pilot adapts to the weapon in hand, so with the hammer it rushes in instead of shooting.
- If a weapon is empty with no reserve, fall back at once. Bots fall back to the carried secondary and then the hammer. A bought pistol occupies the secondary slot.
- Pick up an air drop to refill health and armour. See `calindra-strike-skydive-airdrops`.

## When to leave a fight

Retreat with `move_to` when health is low and more than one enemy is near, then `hunt` again once you have broken line of sight. A bot loses you the moment it cannot trace a clear line to your chest or head, so a wall is often a better defence than armour. See `calindra-strike-vs-bots` for exactly how bots see.
