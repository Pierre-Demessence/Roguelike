# Plan — Encounter-parity power budget refactor

> **Source:** [docs/gamedesign/research/encounter-power-budget.md](../gamedesign/research/encounter-power-budget.md)
>
> **Owner:** Pierre / agent
> **Status:** Active
> **Last updated:** 2026-05-02

## Goal

Replace the current resource-attrition power budget (`subBudgets(D)` + bin-pack consume) with a per-encounter parity model:

- Each entity rolled with `targetP ≈ T(depth)`, with global `±variance` jitter.
- Entity counts driven by `density × eligibleCells` (per-theme override; **no depth scaling**).
- Loot lags enemy power: `lootTargetP = T × lootFactor` (`lootFactor = 0.85`).
- OOD spice monsters in a separate populator pass with weighted count (`P(0)=0.10, P(1)=0.50, P(2)=0.30, P(3)=0.10`, floor-1 forced 0), targeting `T(depth + 3)`.
- Future-proofing: add `packSize` to `SpawnTemplate` (default 1) and `theme.milestone` (default 'normal'), no behavior yet.

Decisions locked in research §5: Q4 (depth-shift +3), Q5 (weighted, floor-1=0), Q7 (per-theme density override = yes), Q8 (packSize field now), Q9 (milestone field now). Numerical baselines: `monsterDensity = 0.012`, `lootDensity = 0.006` (≈half), `lootFactor = 0.85`, `variance = 0.25`, `equipFraction = 0.5`.

## Implementation checklist

### Phase 1 — Data model (no behavior change yet)

- [x] **P1.1** — Add `packSize?: number` (default 1) to `SpawnTemplate` in `src/mechanics/power/spawn-planner.ts`. No logic uses it yet.
- [x] **P1.2** — Add `monsterDensity?: number` and `lootDensity?: number` to `Theme` interface in `src/map/generation/theme.ts`. Optional with documented defaults.
- [x] **P1.3** — Add `milestone?: 'boss' | 'shop' | 'normal'` to `Theme` interface (default `'normal'`). No consumer yet.
- [x] **P1.4** — Add tunable constants module `src/mechanics/power/encounter-tuning.ts` exporting `MONSTER_DENSITY`, `LOOT_DENSITY`, `LOOT_FACTOR`, `VARIANCE`, `SPICE_DEPTH_SHIFT`, `SPICE_COUNT_WEIGHTS`. All tested for sane defaults. (`EQUIP_FRACTION` from the original plan was dropped — the V1 implementation uses the full `targetP - templateP` gap as the equipment budget; a per-race override slot is the future swap point if a fraction is needed.)

### Phase 2 — Replace monster spawning model

- [x] **P2.1** — Refactor `default-monsters.ts` to compute `monsterCount = floor(density × eligibleCells)` instead of bin-pack-by-budget. Density = `theme.monsterDensity ?? MONSTER_DENSITY`.
- [x] **P2.2** — For each placement: pick a template via weighted random over the depth-/theme-filtered pool (existing `poolForFloor` keeps working), compute `targetP = D(depth) × (1 + uniform(-VARIANCE, +VARIANCE))`, derive `equipBudget = max(0, targetP - templateP)`. Drop `subBudgets(Dthis).enemy` and `MonsterTable.budgetOverride`.
- [x] **P2.3** — Drop the `spawnEnemiesForFloor` bin-packer (or mark deprecated for one cycle if external callers exist). Move per-entity §5.2 cap into the new picker if still relevant.
- [x] **P2.4** — Update `default-monsters.test.ts` to assert: count tracks density × cells (not budget); `targetP` falls within `D × (1 ± VARIANCE)`; entries without `themes` match all themes; existing class-expansion tests still pass.

### Phase 3 — Spice monster pass

- [x] **P3.1** — New populator `src/map/generation/population/spice-monsters.ts` (`default_monster_spice`). Rolls count from `SPICE_COUNT_WEIGHTS` (forced 0 on depth 1). For each, rolls a template against `T(depth + SPICE_DEPTH_SHIFT)` so deeper-tier templates become eligible. Tags placed entities with a `spice` flag for future visual treatment.
- [x] **P3.2** — Register `default_monster_spice` between `default_monsters` and `default_loot` in `run-population.ts`.
- [x] **P3.3** — Tests: count distribution matches weights over many seeds; depth-1 always yields 0; spice templates use shifted D for gating.

### Phase 4 — Loot model alignment

- [x] **P4.1** — Refactor `default-loot.ts` to compute `count = floor(density × eligibleCells)` using `theme.lootDensity ?? LOOT_DENSITY`. Drop `subBudgets(Dthis).loot`.
- [x] **P4.2** — Per-drop `targetP = D(depth) × LOOT_FACTOR × (1 + uniform(-VARIANCE, +VARIANCE))`. Apply to both `material` and `template` source kinds (template kind ignores targetP for the actual generation but reports it in diagnostics).
- [x] **P4.3** — Update `default-loot.test.ts` for new density formula + jitter bounds.

### Phase 5 — Theme migration

- [x] **P5.1** — `src/content/themes/stone-dungeon.ts`: add `monsterDensity` / `lootDensity` (use defaults), `milestone: 'normal'`. Drop `monsters.budgetOverride` / `loot.density` in old shape if present.
- [x] **P5.2** — `src/content/themes/volcanic.ts`: same. Slightly higher monster density allowed if theme calls for it; otherwise default.
- [x] **P5.3** — Drop `MonsterTable.budgetOverride` field from `population/types.ts`.

### Phase 6 — UI / consumer updates

- [x] **P6.1** — `src/ui/ui-sync-listener.ts` HUD/debug currently shows `subBudgets(D)`. Replace with: `T (target P)`, expected monster count = `density × cells`, expected loot count, plus the spice expectation. Or remove the panel pending redesign — pick whichever is less work.
- [x] **P6.2** — Drop `subBudgets` and `BUDGET_SHARES` from `mechanics/power/difficulty.ts` (or leave deprecated for one cycle with a TODO). Run global search for stragglers.

### Phase 7 — Integration & verification

- [x] **P7.1** — `run-population.test.ts` updated for new populator order (`default_monsters` → `default_monster_spice` → `default_loot` → `prefab_stamp`).
- [x] **P7.2** — `npx tsc --noEmit` clean.
- [x] **P7.3** — `npm test` 100% green; record before/after counts.
- [x] **P7.4** — Manual playthrough of D1, D5, D10: verify monster counts feel right and difficulty curve is monotone-increasing without atomization or starvation.

### Phase 8 — Docs & wrap-up

- [x] **P8.1** — Update `docs/technical/population.md` to describe the new model (density-driven, T+jitter, spice pass, lootFactor).
- [x] **P8.2** — Update `docs/agent/README.md` reference to bin-packer (now obsolete).
- [x] **P8.3** — Move research doc reference and this plan to `docs/plans/done/encounter-power-budget.md` in the final commit.
- [x] **P8.4** — Peer review via subagent. LGTM required.

## Out of scope (deferred to follow-ups)

- Pack placement behavior (only the data field lands here).
- Milestone floor behavior (only the field lands here).
- Treasure room loot clustering (research §6.B).
- Regional tagging within floors (research §6.C).
- Elite/normal 2-tier split (research §6.D).
- Equipment-as-loot leak audit (research §6.E).
- Encounter prefabs (waiting on real `prefab_stamp`).

## Reactivation triggers

- When any of §5 numerical baselines turn out to be wrong in playtesting → tweak the constants in `encounter-tuning.ts`.
- When pack content is ready → wire `packSize > 1` into placement.
- When milestone-floor content is ready → wire `theme.milestone` into pipeline selection.
