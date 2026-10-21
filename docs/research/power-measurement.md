# Power measurement: how well `P` tracks strength

Research, not a plan. [Power budget](../gamedesign/power-budget.md) prices everything on one axis, `P`. Attributes are zero-anchored, weapons are priced on mean damage, HP has one price and monsters grow like players. This doc collects what is left: where `P` still diverges from actual combat strength, which [encounter locality](encounter-locality.md) depends on.

## Problems

### 1. Attribute weights ignore what an attribute does

All six combat attributes weigh 1.0 "so no build is privileged". Today WIL has no reader in combat and INT only drives MP and MP regen, so a point of either buys a creature nothing in melee. A troll (STR 16, CON 16, INT 4, WIL 6) prices below an all-10 goblin once its INT and WIL deficit is counted, though it is much stronger in melee.

### 2. CON's per-level HP is outside `P`

`deriveMaxHp` grants `conMod` HP per level ([builders.ts](../../src/content/builders.ts)). `P` prices CON by its flat weight and the HP pool by `baseHp + level * hpGrowth`, so the HP that CON adds per level is not priced. The gap grows with level.

### 3. A sum cannot see multiplication

Combat is multiplicative: damage times hit chance against HP, a fight lasts until one side runs out of HP. `P` adds offense and defense, so a glass cannon and a wall of equal `P` are not equally strong, and a group is not the sum of its members (see the square-law note in [encounter-locality.md](encounter-locality.md)). The design doc's "additive, which rules out multiplicative stacking" holds for `P` only, not for the fights it predicts.

## Options

- **C. Usage-aware attribute weights.** Lower INT and WIL until magic and resists exist, or price an attribute per entity from what it uses (a classless melee monster's INT is worth little). Conflicts with the "no build privileged" rule for players, so it needs a decision.
- **F. Validate against simulated fights.** A headless duel harness (see the playtest-tooling backlog idea) fights two entities of equal `P` and reports win rates. It replaces arguing about weights with a number, and it measures problem 3 directly. Without it, C and any CON pricing are guesses.

## Recommended direction

F first: it is the only way to know whether C and the CON gap are worth their cost. C waits for magic.

## Open questions

- Should a player's `P` include things the spawner never gives monsters (potions in the pack, the XP curve), or should those be priced as the player's margin?
- Is `P` the generator for monsters at all (see the den recommendation in [encounter-locality.md](encounter-locality.md)), or only a validator?
