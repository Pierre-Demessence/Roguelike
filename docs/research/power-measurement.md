# Power measurement: how well `P` tracks strength

Research, not a plan. [Power budget](../gamedesign/power-budget.md) prices everything on one axis, `P`. This doc collects the ways `P` diverges from actual combat strength, because both [early-game over-gearing](early-game-overgear.md) and [encounter locality](encounter-locality.md) depend on it. Fixing the measurement comes before tuning either.

## Measured values

Measured with a throwaway script against the real content and picker (300 goblins and 300 loot drops per floor):

| Quantity | Value |
| --- | --- |
| `pBaseRace` at level 1, humanoid races | 68.8 (troll) to 78.0 (dwarf); human, goblin, gnome, skeleton, ogre 73.8 |
| Share of that from the all-10 attribute baseline | 68 of 73.8 for a human |
| Starting kits | warrior 26 P, rogue 16.6, mage 14.1; hunter, paladin, necromancer, priest 0 (no `startingEquipment`, `src/content/classes.ts`) |
| `D_0` | 84.0, spread 0.36 (the overlay flags anything above 0.20) |
| Weapons, iron or baseline material | 12.6 (club) to 22 (battleaxe) |
| Material range on one base | dagger 13.1 (bone) to 21.1 (adamantite); every shield material equal; every ring and amulet material 0 |
| Enchantments | 1.0 per attribute point, 0.4 for PER and LCK, 0.5 Vicious, -1 Bulky |

## Problems

### 1. A large constant offset

Attributes are priced on their raw value ([weights.ts](../../src/mechanics/power/weights.ts)), but combat reads `stat - 10` ([combat.ts:106-113](../../src/mechanics/combat.ts#L106-L113)). A human with all 10s has no combat modifier and costs 68 P. About 80 % of every entity's `P` is a constant that does nothing in a fight.

Every dial that multiplies `P` therefore multiplies the constant too:

- `VARIANCE` (±25 %) is ±21 P on floor 1. The race part of a monster is fixed at level 1, so the whole swing lands on a gear budget that averages 12 P.
- `RACE_FRACTION * targetP` is 42 on floor 1, below every race's base, so the level solver returns level 1 until about floor 8 and the dial does nothing early.
- Raising `alpha` adds `0.3 * 84 = 25` P to floor 1, all of it gear (see [encounter-locality.md](encounter-locality.md)).
- `LOOT_FACTOR` is a fraction of an entity-sized number (see [early-game-overgear.md](early-game-overgear.md)).

Differences of `P` are meaningful; ratios are not.

### 2. Weapon damage is priced additively

`damageDice * 4 + damageSides * 1` ([p.ts](../../src/mechanics/power/p.ts)), while mean damage is `dice * (sides + 1) / 2`:

| Weapon | Dice | Mean damage | Dice P |
| --- | --- | --- | --- |
| Long Sword | 1d6 | 3.5 | 10 |
| Battleaxe | 1d12 | 6.5 | 16 |
| Greatsword | 2d6 | 7.0 | 14 |
| Scythe | 2d8 | 9.0 | 16 |

The greatsword deals twice the long sword's damage for 40 % more `P`. The crit multiplier is also priced on its own absolute value (×2 is 4 P), though it only pays off times the crit chance.

### 3. Attribute weights ignore what an attribute does

All six combat attributes weigh 1.0 "so no build is privileged". Today WIL has no reader in combat and INT only drives MP and MP regen. A troll (STR 16, CON 16, INT 4, WIL 6) prices at 68.8, below an all-10 goblin at 73.8, though it is much stronger in melee.

### 4. HP is priced inconsistently

`baseHp` costs 0.2 P per HP; `hpGrowth` costs 1.0 P per HP per level. `deriveMaxHp` also grants `conMod` HP per level ([builders.ts:21-25](../../src/content/builders.ts#L21-L25)), which flat CON pricing does not see. `deriveMaxHp` and `deriveMaxMp` grant growth at level 1 too (`baseHp + level * growth`, 23 HP for a human), while `pBaseRace` prices `(level - 1) * growth`, so every entity is under-priced by one level of growth. A level bought by the monster solver buys about a fifth of the HP that the same `P` buys at level 1.

### 5. Monsters and players grow differently per level

A player level-up grants `LEVEL_UP_ATTRIBUTE_POINTS = 6` attribute points (`src/config/constants.ts`, applied in `src/mechanics/progression.ts`), priced through `pAttrsDelta`: about 10.6 P per level for a human. A monster spawned at level `N` keeps the race baseline attributes ([builders.ts:60-76](../../src/content/builders.ts#L60-L76)) and gains 4.6 P per level. A level-5 player and a level-5 monster of the same race differ by 24 P before gear.

### 6. `D_0` averages in placeholder classes

Four of the seven classes have no starting kit, so they price at the bare race. They pull `D_0` down to 84 (the three kitted classes average about 95) and push the spread to 0.36. They are selectable at character creation.

### 7. A sum cannot see multiplication

Combat is multiplicative: damage times hit chance against HP, a fight lasts until one side runs out of HP. `P` adds offense and defense, so a glass cannon and a wall of equal `P` are not equally strong, and a group is not the sum of its members (see the square-law note in [encounter-locality.md](encounter-locality.md)). The design doc's "additive, which rules out multiplicative stacking" holds for `P` only, not for the fights it predicts.

## Options

- **A. Zero-anchor attributes.** Price `stat - 10` (or `stat - race baseline` for the race term), so an all-10 creature with no gear is near `P = 0`. Ratio dials then mean what they say. This shifts `D_0` and every derived number; the dev overlay and tests are the check. Highest leverage.
- **B. Price weapons on mean damage.** `meanDamage * k` instead of separate dice and sides; price crit as `chance * (multiplier - 1) * meanDamage`. Removes most hand tuning of the dice weights.
- **C. Usage-aware attribute weights.** Lower INT and WIL until magic and resists exist, or price an attribute per entity from what it uses (a classless melee monster's INT is worth little). Conflicts with the "no build privileged" rule for players, so it needs a decision.
- **D. One HP price.** Price HP per point, whatever its source (base, growth, CON per level), and price per-level attribute growth in `pBaseRace` or grant monsters the same growth as players.
- **E. Calibrate on finished classes.** Leave classes with an empty kit out of `D_0` until they have one, or give them a placeholder kit.
- **F. Validate against simulated fights.** A headless duel harness (see the playtest-tooling backlog idea) fights two entities of equal `P` and reports win rates. It replaces arguing about weights with a number, and it measures problem 7 directly.

## Recommended direction

A and E first: they are small, and they make the dials in the two other research docs meaningful. Then F, because it is the only way to know whether B, C and D are worth their cost. B and D are likely; C waits for magic.

## Open questions

- Should a player's `P` include things the spawner never gives monsters (potions in the pack, the XP curve), or should those be priced as the player's margin?
- Is `P` the generator for monsters at all (see the den recommendation in [encounter-locality.md](encounter-locality.md)), or only a validator?
