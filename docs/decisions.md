# Decisions

Decisions where the code alone does not say why it is shaped this way. Ordinary choices live in the code.

## Process

### The game pulls the engine

`@pierre/ecs` changes when a game milestone needs it, never ahead of the game. The engine's "20 games" ladder is paused until M1 is done. A fixed ladder of engine-first prototypes says nothing about what this game needs, and engine churn costs the game a port each time it is left behind.

## Architecture

### Terrain is a dense grid, not entities

`GameMap.tiles[y][x]` holds `{ tileId, visualSeed }` (`src/map/game-map.ts`). Walls and floors are never ECS entities: thousands of immobile entities would bloat the spatial index and make every query terrain-dominated, and a grid gives O(1) access, cache-friendly iteration and trivial serialization. Doors are tiles today. Whether traps, chests and shrines become entities layered on the grid is open (backlog).

### Turn rolls use a stream derived per turn, not a stored run stream

Each tick rolls from `turnRng(worldSeed, turnNumber)` (`src/mechanics/seed.ts`). Saves happen between ticks, so the two numbers already in the save are the entire RNG state, and a capture of (seed, floor, turn) pins the next rolls exactly. One persistent stream for the run was rejected: its state would have to be saved, and the engine's `makeSeededRng` hides that state, so saving it needs an engine change or a local mulberry32 copy.

### `World` exposes typed fields, not `getStore(def)` lookups

`World extends EcsWorld` (`src/game/world.ts`) and exposes `world.fighters`, `world.positions` and so on. This is the engine's documented subclass pattern for a consumer: call sites get typed, discoverable access, and registration stays in one constructor.

### Turns are gated by player input

The scheduler runs only after the player submits an action; no system ticks on its own, and time is measured in turns. Animation and visual effects belong to the canvas and UI layer, not to ECS systems. A real-time or hybrid model would need a separate continuous scheduler next to this one.

### FOV runs once per tick, before AI; AI and Regen run only on a spent turn

The player's visible set depends only on the player's position, the map and stats, none of which AI or Regen change, so one FOV pass before AI serves both the monsters' decisions and the render. A second pass after AI would be redundant. A rejected player action (wall bump, `>` off stairs) leaves `ctx.turnSpent` false, which skips AI and Regen and leaves the turn counters alone; the tick still runs FOV, camera and render and emits `TickCompleted` so the HUD refreshes. Rejected: running every system on every tick and letting each one detect a no-op.

### Canvas for the map, DOM panels for every interactive surface

The canvas fills the viewport. Status, inventory, log, menus and settings are HTML/CSS panels in a `pointer-events: none` overlay (`#ui-root`); each panel opts back in. The UI is therefore identical in ASCII and tile mode, and HTML handles scrollable lists, hover, focus and accessibility better than canvas drawing. Rejected: drawing the UI on the canvas.

### `runTheme.depth` is the absolute floor

`selectThemeForFloor` also returns a 0..1 `localDepth` within a biome (`src/map/generation/floor-schedule.ts`), but `runTheme` keeps receiving the absolute floor. Making `depth` local would change the meaning of every `perDepth` scalable and force every theme's parameters to be rescaled. A theme that wants progression within its biome reads `localDepth` itself.

## Power budget

### Attributes are priced `stat - 10`, so an all-10 creature costs 0

`pBaseRace` and `pAttrsDelta` charge `(stat - 10) * weight` (`ATTRIBUTE_BASELINE`, `src/mechanics/dice.ts`), the `stat - 10` combat reads. Priced on the raw value, a human was 68 of 74 `P` for a baseline that does nothing in a fight, and every ratio dial (`VARIANCE`, `RACE_FRACTION`, `LOOT_FACTOR`, `alpha`) multiplied that constant: floor 1 never reached level 2 and the jitter swung ±21 P on gear averaging 12. Differences of `P` were always right; ratios were not.

### Item `P` is priced from final stats, not as base plus enhancement plus enchantment

Crit and dice depend on the whole weapon, so an enhancement's or enchantment's price is a difference of two whole-item prices, never a term of its own (`pModifiedBaseTypeMaterial`, `src/mechanics/power/p.ts`). `finalItemStats` (`src/mechanics/item-modifiers.ts`) is the one function that builds an item's stats, for the generator and for `materialItem`, so a candidate and the live item cannot disagree about `P`. Rejected: additive per-part prices, which drifted from the live item as soon as weapons were priced on mean damage and crit.

### Depth gates gear through a premium allowance, not per-content bounds

An item's premium is its `P` over the same base type, plain, in a baseline material (`Material.baseline`), and the floor grants `PREMIUM_PER_FLOOR * (floor - 1)` of it (`src/mechanics/power/item-gen.ts`). Floor 1 is plain gear; materials, enchantments and `+N` appear as the allowance covers them. Loot aims its premium at `LOOT_FACTOR` of the allowance, monsters spend their budget slot by slot. Rejected: `minD` on each material and enchantment (manual work that grows with content and defeats the power budget), a rarity ladder through `spawnWeight` (a depth gate in another form), and a tighter softness on its own (cannot sharpen a fit `P` could not resolve). The fixed prior share per axis (`ENCHANT_PRIOR`, `ENHANCE_PRIOR`) exists because a weight per combination made the enchanted share a function of how many enchantments exist.

## Combat

### The attribute modifier is `stat - 10`

No halving: 10 gives +0, 14 gives +4, 6 gives -4 (`attributeModifier` in `src/mechanics/dice.ts`). Every point of a race or class modifier matters, and the arithmetic stays easy to reason about. Rejected: the D&D `(stat - 10) / 2`.

### Hit chance has a 5% floor and no ceiling below 100%

`computeHitChance` (`src/mechanics/combat.ts`) clamps to `MIN_HIT_CHANCE` 5 and `MAX_HIT_CHANCE` 100. The asymmetry is deliberate: a target is always hittable, and a strong attacker is allowed to never miss (missing a rat at level 50 is frustrating, not dramatic). Do not add a ceiling below 100.

### No global armor break; each stat has one combat job

Block, armor and resist can each reduce an attack to zero, so a knight shrugs off rats. If armor stacking trivializes mid-level enemies, a hardiness cap is the designated fix, not a global armor break. Armor comes from gear only (CON governs HP), and shields supply their own block chance: tying STR or DEX to blocking would make those stats too dominant.

### Ranged shots use the melee hit check; falloff is hit-chance points

A ranged shot runs `computeHitChance(accuracy, evasion, falloff * distance)` (`prepareRangedShot`, `src/mechanics/ranged.ts`), and the targeting tooltip calls the same function. Why: AGI must protect against shots as it does against swings, and a tooltip that disagrees with the resolver is a lie. Rejected: the throw-style landing formula (`95 + 3 * DEX_mod - falloff * d`) for ranged weapons, which ignores evasion; falloff in accuracy points, where each point is worth 2.5 percentage points and a Hand Crossbow (falloff 5) would lose 75 points at its 6-tile range.

### `armorPenPercent` is a fraction

It is stored as `0..1` and applied as `armor * (1 - armorPenPercent) - armorPenFlat` (`src/mechanics/combat.ts`); the UI multiplies by 100 only for display. Mixing a 0..100 percent into a fraction formula zeroes all armor.
