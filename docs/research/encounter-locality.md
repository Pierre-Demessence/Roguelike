# Encounter locality

Research, not a plan. How the spawner should size and group monsters so a floor produces fights worth having. Feeds the M1 den slices ([roadmap](../roadmap.md) slices 3 and 4) and the group / den spawning backlog idea.

## Current model

Per [power-budget.md](../gamedesign/power-budget.md) §4, every monster is sized independently at `D(floor) * (1 ± VARIANCE)`, where `D(1)` is the mean starting-player `P`. About 24 monsters are scattered over a 60x80 floor (`MONSTER_DENSITY = 0.012`), each placed alone, each nominally a peer of the player. There is no group spawning: `packSize` and `eliteOrBoss` on spawn templates are reserved with no behaviour ([spawn-planner.ts](../../src/mechanics/power/spawn-planner.ts)).

## Observation

Floors read as a sequence of independent 1v1 fights that feel trivial, even though each monster is priced at the player's own power.

## Likely causes

### 1. The player outgrows `D`

`D` depends on the floor number only, but player power depends on kills. An estimate, inferred from the constants, not measured in a run:

- Clearing floor 1 kills about 24 level-1 monsters at `XP_REWARD_BASE = 25` each: 600 XP.
- Thresholds are 100, 150, 200, 250 (`XP_TO_LEVEL_BASE`, `XP_TO_LEVEL_GROWTH`): the player reaches level 4.
- Each player level is about 7 P for a human (6 attribute points plus HP and MP growth); a monster of level `N` has the attributes of a player after `N - 1` level-ups, so a level buys it the same.
- So the player gains about 21 P on floor 1 (three level-ups), plus picked-up gear, while `D(2) - D(1) = 8.4`.

If this holds, every later floor is under-sized by a growing margin, and locality is secondary. Check first: the dev overlay shows `P(player)` against `D` on each floor.

### 2. `P` parity is not fight parity

`P` still mis-prices some things ([power-measurement.md](power-measurement.md)), and the player has resources outside `P` (potions, doors and corridors, choosing when to fight, a basic AI that walks straight in). A monster at equal `P` is weaker than the number says.

### 3. Fights are local, the budget is not

The budget sums monsters across the floor, but the player meets them one at a time. Two goblins in the same room and two goblins on opposite sides of the map cost the same and are very different fights.

## Groups are not sums

When several enemies fight the player at once, each of them deals damage every turn while the player kills them one by one. Two equal enemies together are much harder than two fought in sequence: the first one survives longer because the player is also absorbing the second one's damage. In the simple model (Lanchester's square law), a side's strength grows with the square of its numbers, so a group of `N` peers is roughly `N²` times as dangerous as one, not `N` times.

This matters in both directions:

- An encounter's price must grow faster than the sum of its members' `P`.
- Once monster perception lands (roadmap slice 2: sight, noise, hunting), scattered peers start converging. Twenty-four player-sized monsters that answer noise turn from trivial into lethal without any change to the spawner.

## Encounter, not enemy

The useful unit is the encounter: any group of threats the player resolves in one tactical context. Examples: a pack in a room, a lone patrol in a corridor, a weak monster beside a trap, an archer at the end of a hallway with two melee monsters behind side doors, two singles who aggro each other. Its difficulty depends on composition, terrain, sight lines and AI coordination, not on `Σ P`.

The roadmap's dens are encounters: a group, a home, a faction, a stash. The den slices are where the spawner's unit changes.

## Options

### A. Authored dens with depth bands, `P` as a validator (recommended for M1)

A den template names a leader and members, a depth band, a frequency, a placement (room, dead end, cave pocket) and a faction, in the style of Brogue's horde catalog. The spawner picks dens per floor; members get gear from the item generator (with the premium budget from [power-budget.md](../gamedesign/power-budget.md#43-item-premium-and-enemy-equipment)). `P` checks each den: a test asserts that its priced difficulty at its band, using a group formula that grows faster than the sum, lies within a target range of the expected player `P` at that depth.

Why: the M1 pillar needs learnable species. Slice 4's kill signal is "after five runs, your notes cannot predict what a species does". Fully generated monsters (a naked goblin here, a mithril-and-four-enchantments goblin there) work against that. Depth bands on about ten dens are cheap; the no-gating constraint targets hundreds of item combinations, not a short den list.

### B. Encounter-first generation from the budget

The spawner rolls encounter slots per floor, each with a difficulty tag (easy, balanced, hard) and a composition rule (single, pack, elite plus minions, monster plus hazard), then fills it from the budget. More general than A and closer to the original power-budget intent, but it generates the species identity that A authors. A reasonable M3 direction if content volume makes authoring dens the bottleneck.

### C. Per-room pinning (interim)

Each spawnable room gets a difficulty roll and is filled to it. Works with rooms-and-corridors only; caves break it.

### D. Ambient plus set-pieces

Split the population into ambient singles and pairs that wander, and two to four set-piece encounters (ambush, elite room, den). Combines naturally with A: dens are the set-pieces.

### E. Deliberate difficulty mix

Whatever the generator, not every encounter should be fair: for example 40 % easy (0.5x), 40 % balanced, 20 % hard (1.5x). Easy fights give confidence and loot, balanced ones are the meat, hard ones are where runs are remembered and lost.

### F. AI alerting and leashing

Monsters converge on sight and noise, with a leash radius so one alert does not pull the whole floor. Already roadmap slice 2. It makes placement matter, which is why the group price above is needed before it ships at scale.

Rejected: raising `alpha`. It adds `P` to floor 1 that lands almost entirely on gear (about 6 P per 0.3 on the zero-anchored scale) and does not touch causes 1 to 3.

## Recommended direction

1. Measure cause 1 in a real run before tuning anything.
2. Decide the progression model early (an M2 item, but it decides whether `D(floor)` can work). With items-only progression the player's power comes from loot the budget controls, and cause 1 mostly disappears. With XP, `D` needs to follow the expected player level per floor, or monsters need the same per-level growth as players.
3. Build the den slices on option A, with D and E. Price groups with a formula that grows faster than the sum.
4. Ship perception (F) together with group pricing, not before it.

## Open questions

- How is an encounter identified in a cave layout: distance clustering, sight-range clustering, or anchor points from the layout?
- If the player pulls two encounters together, does anything compensate (bonus loot), or is it accepted as emergent difficulty?
- Does skipping an encounter by stealth count for progression? With XP, skipping is a cost; with items-only, it is a valid play.
- A boss floor concentrates the whole floor into one encounter; does the den format cover it?

## References

- [power-budget.md](../gamedesign/power-budget.md) §4: the per-encounter parity model.
- [power-measurement.md](power-measurement.md): where `P` diverges from fight strength.
- [ai-behaviors.md](ai-behaviors.md): perception and decision pipeline behind option F.
- [map-generation.md](../technical/map-generation.md): layouts that decide what a room or anchor is.
