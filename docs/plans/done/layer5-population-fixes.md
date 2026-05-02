# Layer 5 — Population: Outstanding Issues

Tracking document for the gaps and regressions identified during
review of the Layer 5 implementation against
[layer5-population.md](./layer5-population.md). Captured 2026-05-01.

The Layer 5 skeleton is structurally sound (file layout, types,
ordering, integration points, docs) and the test suite is green
(1385 passing). What follows are issues to address before this layer
is genuinely "done".

> **Important context — class system is currently empty.** As of
> 2026-05-01, `GameClass` ([src/types/class.ts](../../src/types/class.ts))
> only contains `id`, `name`, `fgColor`, and `startingEquipment`
> (player-only). Classes have **no** power modifier, **no** stat
> modifier, and **no** `Gated` fields. There is no `pBaseClass` and
> no `pBaseRaceClass` because there's nothing for them to compute.
> Issues flagged below as **DEFERRED** depend on the class system
> growing real content; they are not actionable today and would
> produce no observable behavioural change if implemented.

---

## A. Behavioural correctness — monster generation

### A1. Power budget is computed per-race, not per-(race, class) — **DEFERRED**

**Where:** `src/map/generation/population/default-monsters.ts`

```ts
const racePower = pBaseRace(race, 1);
addTemplate(undefined, race.name, '');             // P = racePower
addTemplate(cid, `${race.name} ${cls.name}`, ...); // P = racePower (same)
```

Every classed template inherits the bare race's `P`. In a future
world where classes carry power modifiers, the
`spawnEnemiesForFloor` bin-packer (`src/mechanics/power/spawn-planner.ts`)
would size spends with `cost = P + P × equipFraction` and apply the
§5.2 per-entity cap `cost ≤ kHard × playerBand` — both checks need
class-aware `P` to enforce "Chef Paladin Goblin must not appear on
D1".

**Why deferred:** classes are stat-less placeholders today. A Mage
Goblin is *literally identical* to a Warrior Goblin — `racePower` is
the correct value for both. There is nothing to add to `P`. Fixing
this now would change zero behaviour and add a `pBaseRaceClass`
helper that has nothing to compute.

**Reactivation trigger:** the moment `GameClass` gains a
`powerModifier` (or stat/HP/MP/regen modifiers, or `Gated` fields).
At that point this becomes a one-line change in the template-build
loop: `P: pBaseRace(race) + pBaseClass(class)` (or equivalent).

**Forward link:** see B3 (the helper itself) and B2 (carrying class
`Gated` fields onto templates) — both unblock together.

---

### A2. `MonsterEntry.classId` is silently overridden

**Where:** `default-monsters.ts` template-build loop

```ts
if (!requiresClass(race)) {
  addTemplate(undefined, race.name, '');
}
const validClasses = allClassIds.filter(/* every class */);
for (const cid of validClasses) {
  addTemplate(cid, ..., `-${cid}`);   // ignores entry.classId
}
```

The populator auto-expands every entry into "classless +
every-class-id-in-the-game", regardless of whether the entry already
declares a `classId`. The volcanic + stone-dungeon themes both list
explicit classed entries (`{ raceId: 'orc', classId: 'warrior' }` etc.)
which are then double-counted against the auto-expansion.

**Consequence:** `MonsterEntry.classId` is currently dead syntax. The
race × class compatibility matrix in the registry is bypassed.

**Fix direction:** decide which side owns class expansion (see B1)
and remove the duplicate path.

---

### A3. Race gear-capability flags are ignored

**Where:** `default-monsters.ts` creature template construction

```ts
const template = creature({
  ...,
  hasEquipment: true,
  hasInventory: true,
});
```

Repo memory ("Race canHaveInventory/canHaveEquipment flags default
true and false values override creature builder requests for non-gear
races") and the prior `spawnEnemy` path both honored these flags. The
new path hardcodes both to `true`.

**Consequence:** non-gear races (e.g. animals, oozes, slimes if any)
spawn with inventories/equipment slots they shouldn't have.
`equipMonster` will then attempt to fill those slots from the equip
budget, polluting the world with items on non-gear actors.

**Fix direction:** read `race.canHaveEquipment` /
`race.canHaveInventory` and pass them through to `creature(...)`.

---

### A4. `MonsterEntry.minDepth` migration was skipped

**Where:** `src/content/themes/stone-dungeon.ts`,
`src/content/themes/volcanic.ts`

Plan Phase 7:
> Emit one `MonsterEntry` per `(race, classOption)` with
> `minDepth = race.minDepth`, `weight = race.spawnWeight ?? 1`.
> Emit a snapshot test [...] this serves as the migration gate.

What shipped: every entry is `{ raceId, classId?, weight: 1 }` — no
`minDepth`, uniform weight 1 across the board. `race.minDepth` and
`race.spawnWeight` from the content registry are not copied into
theme tables.

**Consequence:** depth gating is not preserved on the new path. Early
floors will spawn races that previously didn't appear until deeper.
Spawn distribution diverges from main.

**Fix direction:** see B2 — the right fix is to consume `Gated` fields
directly off the registry, not to materialize them into theme tables.

---

## B. Architectural — registry-level gating is unused

The codebase already has a depth/theme/weight gating system —
`src/mechanics/power/range-gating.ts`'s `Gated` interface (`minD`,
`maxD`, `spawnWeight`, `themes`) plus `poolForFloor` filter and
`pickWeighted` picker. `SpawnTemplate extends Gated`, so
`spawnEnemiesForFloor` filters its pool through `poolForFloor` on
every call.

The new monster pipeline doesn't carry `Gated` fields onto its
templates, so that filter is a no-op for population output.

### B1. Theme tables duplicate the race × class matrix

**Where:** stone-dungeon and volcanic theme entries

Both themes list `(race, class)` cross-products explicitly:

```ts
{ raceId: 'orc', weight: 1 },
{ raceId: 'orc', classId: 'warrior', weight: 1 },
{ raceId: 'orc', classId: 'rogue', weight: 1 },
{ raceId: 'orc', classId: 'mage', weight: 1 },
```

This is pure noise today (classes don't differentiate spawns) **and**
it's structurally wrong even after classes gain content: the
populator should be generating those combinations from the race
registry plus a compatibility matrix, not maintaining the matrix
inline per theme.

This issue stands independently of A1 / B3 — the duplication problem
is about theme authoring ergonomics and registry bypass, not about
power computation.

**Proposed shape:** themes declare a list of races (and any
theme-level overrides), and the populator expands compatible
classes:

```ts
monsters: {
  races: [
    { raceId: 'orc' },                     // inherits race registry gates
    { raceId: 'goblin', spawnWeightMul: 2 }, // theme bias
    { raceId: 'fire_elemental', minD: 5 },   // theme override
  ],
}
```

`MonsterEntry` becomes "race-centric with optional overrides", not
"explicit (race, class) pair".

---

### B2. `Gated` fields aren't carried onto `SpawnTemplate`

**Where:** `default-monsters.ts` template build

`SpawnTemplate` extends `Gated`. The race (and its compatible
classes) declare `minD` / `maxD` / `spawnWeight` / `themes` in the
content registry. The current populator copies none of those fields
onto the templates it builds.

**Consequence:**
- `poolForFloor(pool, D, theme)` inside `spawnEnemiesForFloor` keeps
  every template (no depth/theme filtering).
- The `entry.minDepth` field on `MonsterEntry` exists only to
  approximate this on the theme side — it's a parallel mechanism
  that papers over the missing carry-through.

**Fix direction:** when building each `SpawnTemplate`, set:

```ts
minD: max(race.minD, class?.minD, entry.minD)
maxD: min(race.maxD, class?.maxD, entry.maxD)   // narrowest wins
spawnWeight: race.spawnWeight × (class?.spawnWeight ?? 1) × (entry.spawnWeightMul ?? 1)
themes: intersect(race.themes, class?.themes)   // if both declared
```

Then `MonsterEntry.minDepth` can be dropped (entry overrides become
optional `minD` / `maxD` / `spawnWeightMul`), and `poolForFloor`
inside the planner enforces the right behaviour automatically.

---

### B3. Per-(race, class) power needed for §5.2 cap to work — **DEFERRED**

This is the same root cause as A1, restated as an architectural gap:
the §5.2 per-entity cap (`cost ≤ kHard × playerBand`) is the system
that prevents Chef Paladin Goblins from appearing on D1. It only
works when class-level power is in `template.P`.

**Why deferred:** `GameClass` has no fields a power function could
read. Adding `pBaseRaceClass` today would either return
`pBaseRace(race)` unchanged (pointless) or fabricate a
class-modifier scheme out of thin air ahead of design intent.

**Reactivation trigger:** same as A1 — when `GameClass` gains
stat/power modifiers. At that point add `pBaseClass(cls)` next to
`pBaseRace`, and have `default_monsters` compose
`P = pBaseRace(race) + pBaseClass(cls)`.

---

## C. Correctness — loot

### C1. Template lookup uses `name` instead of `id`

**Where:** `src/map/generation/population/default-loot.ts`

```ts
const template = content.items.find(t => t.name === source.id);
```

`LootEntry.source.id` is documented as a template *id*. The current
lookup matches against `name`, which works only as long as a
template's name happens to equal its id (true for `'healPotion'` —
fragile by accident).

**Fix direction:** match on `t.id === source.id`. Verify the items
registry exposes `id` (it should — content registries are id-keyed
elsewhere).

---

## D. Dead code

### D1. Populator registry is unused in the production path

**Where:** `src/map/generation/population/registry.ts`,
`src/map/generation/population/built-ins.ts`,
`src/map/generation/population/run-population.ts`

`built-ins.ts` registers the three populators on import. `index.ts`
imports `built-ins` for its side effect. But `run-population.ts`
imports the populator objects directly:

```ts
const populators = [defaultMonsters, defaultLoot, prefabStamp];
```

The registry is only exercised by `registry.test.ts`. It's not the
contract `run-population` uses.

**Decision needed:**
- (a) Make `runPopulation` look up populators by id from the registry
  (registry becomes the contract — themes could in theory override
  the order or list), or
- (b) Delete `registry.ts`, `built-ins.ts`, and the registry test
  until a real need for dynamic lookup appears.

Per AGENTS.md "no relay/dead-code shims", (b) is the default unless
(a) unblocks a near-term feature.

---

## E. Missing tests (plan delivered none of these)

The Layer 5 plan listed unit tests in every phase as risk-mitigation
gates. The shipped suite covers only `registry.test.ts` and
`placement-context.test.ts`. The following are missing:

### E1. `default_monsters` parity gate
> *"Snapshot test: same seed + depth + stone-dungeon theme produces
> same monster ids as current `populateEnemies`. Run before deleting
> the old code."*

The old code is already deleted, so a strict parity gate is no longer
authorable. The closest substitute is a **regression snapshot of the
new path** at fixed seeds across depths 1, 3, 5, 7, 10, locked in
once the A/B fixes above land.

### E2. `default_loot` density calibration
> *"Tune density so expected item count matches current rooms × MAX
> × 0.4 within ±10 % across depths 1–10."*

Not present. Worth at least a sanity test that
`floor(density × eligibleCells)` produces the documented count for
the shipped `density: { base: 0.04 }`.

### E3. Determinism snapshot
> *"A snapshot test ((seed=42, depth=3, theme='stone-dungeon')
> → entity ids + tile positions) locks the contract."*

Not present. Trivial to add once A1–A4 / B-series stabilize the
output.

### E4. Per-populator behavioural tests
- `default_monsters`: empty table → no placements; `minDepth` /
  `minD` excludes entries; variant placement filters; race
  capability flags honored (after A3 fix).
- `default_loot`: zero-density → zero items; both `template` and
  `material` source kinds work; per-entry placement filters work
  without shrinking the global pool.
- `prefab_stamp`: empty pool → no placements; with Vault cells +
  pool, diagnostics report expected `maxCount`.

### E5. `runPopulation` orchestration tests
- Order: `default_monsters` → `default_loot` → `prefab_stamp`.
- A throwing populator surfaces as an error.
- Reports aggregate correctly under each populator id.

### E6. `runTheme` integration tests for population
- Regenerated maps don't carry stale entities (each retry uses a
  fresh world or clears prior population).
- Failed validation never invokes population (population only runs on
  the first successful attempt).

---

## F. Minor

### F1. `prefab_stamp` diagnostics behind `import.meta.env.DEV`
The V1 stub only logs in DEV. Diagnostics are returned in the
report regardless, but the console line is the part most useful for
authoring themes — consider gating the log on a more discoverable
flag (or just always log; it's a stub).

### F2. Variant fallback is silent
When `variantCellsOf(role, variant)` is empty, both populators fall
back to `roleCellsOf(role)` without any diagnostic. Probably correct
behaviour, but worth a code comment so a future reader doesn't
mistake it for a bug.

### F3. Unused-ish: `evaluateScalable` import path
`default-monsters.ts` imports `evaluateScalable` only for the rarely-
used `budgetOverride` path. Fine, just noting.

---

## Suggested fix order

1. **B1 + B2 + A2 + A3 + A4 together.** They're one refactor:
   collapse `MonsterEntry` to race-centric, expand classes from the
   registry (one template per compatible class — even if they all
   share `pBaseRace`), carry race-level `Gated` fields onto
   `SpawnTemplate`, honor race capability flags. Drop
   `MonsterEntry.minDepth` / `weight` overrides in favor of
   `Gated`-style optional overrides on the entry. **A1 and B3 stay
   deferred** — `P = pBaseRace(race)` for every classed template is
   correct given current class content, and the call-site is set up
   so the future class-power addition is a one-line change.
2. **C1.** One-line fix.
3. **D1.** Decide registry contract; delete or wire up.
4. **E-series tests.** Lock the new behaviour in once 1–3 land.

After step 1 the `volcanic` and `stone-dungeon` theme tables shrink
to ~5–6 race entries each, the duplicate `(race, class)` rows
disappear, and the depth-gating story works the way the rest of the
codebase already expects.

### Reactivation when classes get content

When `GameClass` grows power-relevant fields, revisit A1 + B3:

- Add `pBaseClass(cls, level)` next to `pBaseRace`.
- In `default_monsters` template build, set
  `P: pBaseRace(race, 1) + pBaseClass(cls, 1)` for classed templates.
- If `GameClass` also gains `Gated` fields, intersect them with the
  race's `Gated` fields when composing the template (`minD = max(...)`,
  `maxD = min(...)`, `spawnWeight = product`).
- Add a §5.2 cap regression test: a high-power class on a low-D
  floor must be filtered out by the planner.

---

## Implementation Checklist

**Actionable now:**

- [x] A2 — single class-expansion path (collapsed with B1)
- [x] A3 — honor `race.canHaveEquipment` / `canHaveInventory` (already
      enforced inside `creature(...)`; verified)
- [x] A4 — drop `MonsterEntry.minDepth` (subsumed by B2)
- [x] B1 — race-centric `MonsterEntry`; expand classes from registry
- [x] B2 — carry race-level `Gated` fields (`minD` / `maxD` /
      `spawnWeight` / `themes`) onto built `SpawnTemplate`s
- [x] C1 — loot template lookup via dedicated `getItemTemplate(id)`
      registry helper
- [x] D1 — populator registry: deleted (`registry.ts`, `built-ins.ts`,
      `registry.test.ts` removed; side-effect import dropped)
- [ ] E1 — regression snapshot for `default_monsters` (post-fix) — *partial:
      determinism snapshot covered by E3, full id-snapshot deferred*
- [ ] E2 — `default_loot` density calibration test — *deferred (tuning task)*
- [x] E3 — determinism snapshot (`seed=42, depth=3, stone-dungeon`) —
      covered in `default-monsters.test.ts` and `run-population.test.ts`
- [x] E4 — per-populator behavioural tests (default-monsters: empty,
      class expansion, race lookup, determinism; default-loot: zero
      density, no table, both source kinds, unknown id)
- [x] E5 — `runPopulation` orchestration tests (fixed order, report
      shape, determinism)
- [ ] E6 — `runTheme` integration tests for population — *deferred
      (covers `runTheme` retry semantics, separate concern)*
- [x] F2 — comment the variant→role silent fallback

**Deferred until class system has content:**

- [ ] A1 — per-(race, class) power on `SpawnTemplate.P`
- [ ] B3 — `pBaseClass` / `pBaseRaceClass` helper
- [ ] §5.2 cap regression test (high-power class blocked at low D)
