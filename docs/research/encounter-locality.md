# Encounter Locality vs Budget Globality — Research

> Open design problem surfaced while building the power budget. The floor-wide
> sub-budgets, bin-packer and section numbers named below belong to an earlier
> design; [power-budget.md](../gamedesign/power-budget.md) §4 describes the
> per-encounter model the code uses. Not a plan. A problem statement, a vocabulary, and a set of candidate
> solutions with tradeoffs. Will inform step 6 tuning and follow-up
> features (group spawning, AI alerting, dungeon layout v2).

---

## 1. The Problem

The power-budget design prices a floor as a single number `D(floor)`
— the total challenge a player should face to clear the floor —
subdivided into enemy / loot / hazard sub-budgets (§2.2). The
bin-packer (§4.1) then spawns enemies whose combined `P` fills the
enemy share.

**This is a global budget. Combat is local.**

A floor with `D_enemy = 30` spawning three `P=10` goblins scattered
across the map produces three independent 1v1 fights, each ~`P=10`
vs a `P=30` player. Each fight is trivial in isolation. The floor
feels underwhelming even though the generator "spent" every point
of its budget honestly.

Concrete floor-1 case observed:

- `α = 1.0` → `D_0 = mean(P_player) ≈ 27.2`.
- `D_enemy(1) = 0.7 · D_0 ≈ 19`.
- One dwarf warrior at `P ≈ 9`, cost `P · 1.5 ≈ 13` (base + equip
  slice), eats most of the budget → total floor enemy count: 1.
- Result: the "balanced" floor — where by construction the whole
  floor is worth one starting-player's `P` — contains a single
  enemy much weaker than the player.

**The §5.2 per-entity cap (`P_entity ≤ k_hard · playerBand`) makes
this worse on purpose.** We explicitly forbid spending the whole
budget on one enemy because `P=30` vs `P=30` with single-roll combat
is a coinflip wall, not a fight. So the generator is structurally
pushed toward several small enemies — the exact shape that reads as
trivial when they're spread out.

## 2. The Core Insight: Encounter ≠ Enemy

The budget formula assumes **"floor challenge"** is well-defined.
Implicitly the design treated `challenge = Σ P(enemy)`. Combat in
practice is:

```
challenge_floor = Σ challenge(encounter)
```

where **an encounter is any coherent unit of combat the player has
to resolve in one tactical context**:

- A pack of three goblins in a tight room.
- A single orc warrior patrolling a corridor.
- A weak bat in a trapped room (bat + trap together).
- Two isolated skeletons who can't see each other, both in line of
  sight of the player, becoming a de-facto pack only because of the
  map layout.
- A choke-point ambush: 1 archer at the end of a hallway with 2
  melee flanking from side doors.

`P(encounter) ≠ Σ P(enemy_in_encounter)`. Hazards, positioning,
sight-lines, terrain, and AI coordination all contribute. A pack
that actively converges on the player is worth more than the same
enemies standing still in different rooms.

**The budget should price encounters, not raw enemies.** This is
the philosophy shift this doc recommends adopting.

## 3. Why This Shift Matters for Future Systems

Several planned features land on top of this assumption:

### 3.1 Dungeon generation v2

Current map generation is "rooms connected by hallways" (see
[docs/technical/map-generation.md](../technical/map-generation.md)),
but the roadmap includes cellular/organic cave layouts, theme-gated
biomes, and set-piece rooms. **Encounter boundaries stop being
obvious** — in a cave there is no "room" to place enemies in. The
budget/placement system needs an encounter concept that survives
layout changes, not one that assumes discrete rooms.

### 3.2 Stealth / vision

If the player can see enemies before being seen — or use sound,
cover, distraction — **they choose the order** in which to engage
encounters. A well-designed floor becomes a meta-puzzle: clear the
weak patrol first, use the loot from it on the archer ambush,
finally tackle the elite. This only works if encounters are
authored/generated as distinct units with identifiable difficulty,
not as a uniform sea of independent enemies.

### 3.3 Group spawning (§5.4)

Group templates are one *source* of encounters, not the whole
solution. A floor that's 100 % groups still has the same locality
problem between groups. Groups solve "this specific fight is a
pack"; they don't solve "the map as a whole has coherent
encounters".

### 3.4 AI behaviors

Alerting, coordination, patrolling, and line-of-sight memory
(planned in [ai-behaviors.md](ai-behaviors.md)) all turn nominal
individual enemies into de-facto encounters. Two goblins who aggro
each other on alert become an encounter. The budget system should
be aware this is happening, not just count bodies.

## 4. Candidate Solutions

These are not mutually exclusive. A mature system will combine
several.

### 4.1 Encounter-first generation (recommended long-term)

Redesign the spawner so the primary output is **encounters**, not
individual enemy rolls. An encounter has:

- A **budget** drawn from the floor's enemy sub-budget.
- A **target difficulty band** relative to `playerBand`, e.g.
  `0.5 · playerBand` (easy) up to `2.0 · playerBand` (hard).
- A **composition rule**: pure single, pure group, single + hazard,
  mixed, elite + minions, etc.
- An **anchor location**: a room, a corridor junction, a cave
  alcove — layout-agnostic as long as the generator can identify
  "one tactical context".

The floor's total enemy budget is split across 4-8 encounter slots
(not evenly — weighted by encounter-slot difficulty tag). The
bin-packer then runs *per encounter* with the encounter's local
budget and composition rule.

**This is the per-encounter philosophy Pierre highlighted as the
right one.** It generalizes to every other candidate below:

- A group (§5.4) becomes one composition rule.
- AI alerting (§4.4) becomes a soft encounter — nominal singles
  that merge at runtime, pre-priced assuming they will.
- Traps & hazards fold naturally into composition ("weak enemy +
  trap" is a composition rule).

### 4.2 Per-room budget pinning (interim)

While room-based maps still dominate, treat each spawnable room as
an encounter slot with budget roughly `playerBand · r` where
`r ∈ [0.4, 1.6]` rolled per room for difficulty variety. Sum
across rooms overshoots the floor budget by design — replace the
current "divide floor budget by room count" with "pick a room
difficulty profile, sum the actual spend at the end".

Simple. Works today. Doesn't generalize to cave layouts.

### 4.3 AI alerting / grouping (orthogonal, high-leverage)

Independently of how enemies are *placed*, make them *behave* more
like encounters:

- Line-of-sight-aware aggro: enemies who see the player OR hear
  nearby combat converge.
- Leash radius so alerted enemies don't drag in half the floor.
- Patrol routes so enemies pass near each other periodically,
  making "isolated" placement less isolated in practice.

Cheapest win for the feel problem. Doesn't fix the *accounting*
mismatch — five alerted goblins fought as one pack still costs
five goblin-worths of budget — but largely obscures it.

See [ai-behaviors.md](ai-behaviors.md) §Perceive and §Decide.

### 4.4 Mixed floor structure: patrols + set-pieces

Split each floor's enemy budget 60/40 between:

- **Ambient** — 60 %, spread as individual patrols and small pairs
  roaming the floor. Trivial in isolation, annoying en masse if the
  player alerts them (§4.3).
- **Set-pieces** — 40 %, concentrated in 2-4 designated encounter
  rooms (ambush, elite chamber, pack den) with difficulty roughly
  equal to `playerBand`.

Hand-tuneable per biome/theme. Fits rooms-and-corridors today.

### 4.5 Higher α — brute force

Raise `α` above 1.0 so floor 1 budget is larger than the starting
player (`α = 1.3` → budget ≈ 35 vs player ≈ 27). More enemies even
in scattered placement → fewer 1v0.5 fights.

Cheap one-liner tune. Does not fix the philosophy. Floor 1 becomes
punishing for weak character rolls. Keep as a tuning dial, not a
solution.

### 4.6 Encounter difficulty variance (deliberate)

Regardless of the approach chosen, accept that **not every
encounter should be "fair"**. A 40/40/20 split across
`easy (0.5x) / balanced (1.0x) / hard (1.5x)` encounters per floor
is a more interesting curve than uniform fair fights:

- Easy fights give the player confidence, resource refunds, and
  loot to spend.
- Balanced fights are the meat of the game.
- Hard fights are the memorable beats and the places you lose a
  run.

This works with any of §4.1-§4.5.

## 5. Recommended Direction

1. **Adopt the per-encounter philosophy** as the aspirational v2
   model (§4.1). Power-budget math stays; the scope unit changes
   from "floor" to "encounter within floor".
2. **Don't block on it.** Ship step 5c as-is (per-floor bin-packer,
   individual placement). It's the honest v1 for the current map
   generator and gives us something to tune against.
3. **Short-term mitigations** (any of them, cheap to add):
   - Bump `α` to 1.2-1.3 during step 6 tuning (§4.5).
   - Add 60/40 ambient/set-piece split (§4.4) once we have a room
     typing concept.
4. **Medium-term**:
   - Build group spawning (§5.4 in the design doc) as one
     composition rule in the encounter-first system — don't ship it
     standalone.
   - Land AI alerting (§4.3 here, §Perceive in ai-behaviors.md).
5. **When dungeon generation v2 lands** (cave / biome / set-piece
   mix), build the encounter-first generator then. Room-based
   maps are a special case where "room = encounter slot" is a
   natural fit; caves will force the encounter concept to stand on
   its own.

## 6. Open Questions

- **How do we identify "an encounter" in a cave layout?** Distance
  clustering? Sight-range clustering? Authored anchor points in the
  layout metadata?
- **Do encounters have soft or hard boundaries?** If the player
  sneaks two encounters together, the combined fight is worth more
  than the sum — do we refund budget? Pay the player in bonus
  loot? Just accept emergent difficulty?
- **How does the loot sub-budget attach to encounters?** Per-
  encounter drop tables? Floor-wide pool that biases toward the
  encounters the player actually cleared?
- **Stealth gameplay**: if the player skips an encounter, does
  that count as "cleared" for floor progression? If yes, the
  budget was wasted. If no, the player is forced to engage.
- **Can an encounter be "the floor itself"?** A single boss-room
  floor (descent dungeon, arena) is a degenerate case where the
  whole enemy budget concentrates into one encounter. Current
  per-entity cap (§5.2) needs an opt-out for that.

## 7. References

- [docs/gamedesign/power-budget.md](../gamedesign/power-budget.md) §2.2, §4.1,
  §5.1, §5.2, §5.4 — the budget machinery this doc critiques.
- [docs/research/ai-behaviors.md](ai-behaviors.md) —
  AI pipeline that provides the alerting primitives for §4.3.
- [docs/technical/map-generation.md](../technical/map-generation.md) —
  dungeon layout directions that change what "room" / "encounter
  slot" means.
- [docs/backlog.md](../backlog.md) — the **Group
  / pack spawning**, **Class equipment restrictions** and **Enemy
  inventory & equipping** ideas are all sub-pieces of the
  encounter-first model.
