# Backlog

## Bugs

- Descending a floor can merge the player into a monster or item: the new world is populated before `transferPlayer` claims the player's id, and the engine's `claim` is a no-op when that index is already live at the same generation, so the player's components land on an existing entity (seen with `AI` on the player in 7 of 105 simulated descents). Transfer or reserve the player's id before population. `src/game/game.ts:422-433`, `src/game/world.ts:132`
- Dev teleport writes the position in place instead of `world.move`, leaving the spatial index stale (ghost blocker at the old tile, none at the new one). `src/game/devtools.ts:280-281`
