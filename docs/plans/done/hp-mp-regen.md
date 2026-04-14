# HP / MP Regeneration

## Overview

Passive per-turn HP and MP regeneration for all entities (player and enemies).
Regen rates are attribute-driven: **CON** governs HP regen, **INT** governs MP regen.
Same stat drives both max pool and regen for consistency (CON→HP, INT→MP).

## Requirements (EARS)

- **R1**: WHILE an entity has a Fighter component, THE SYSTEM SHALL regenerate HP each turn
  based on the entity's CON modifier and race-defined base regen rate.
- **R2**: WHILE an entity has a Fighter component, THE SYSTEM SHALL regenerate MP each turn
  based on the entity's INT modifier and race-defined base regen rate.
- **R3**: THE SYSTEM SHALL NOT regenerate HP or MP above maxHp / maxMp.
- **R4**: THE SYSTEM SHALL use fractional accumulation so low-regen entities still heal
  over multiple turns (e.g. +0.3/turn accumulates to +1 HP after ~3 turns).
- **R5**: THE SYSTEM SHALL expose regen constants in `config/constants.ts` for tuning.
- **R6**: THE SYSTEM SHALL display effective regen rates on the character panel.
- **R7**: WHEN regen is applied, THE SYSTEM SHALL apply it for ALL Fighter entities
  (player and enemies alike) — Troll's high CON naturally grants fast HP regen.

## Design

### Regen Formula

```
hpRegenPerTurn = max(0, race.baseHpRegen + conMod * HP_REGEN_PER_CON)
mpRegenPerTurn = max(0, race.baseMpRegen + intMod * MP_REGEN_PER_INT)
```

Where `conMod = attributeModifier(clampStat(attrs.con))` (existing formula: stat - 10).

INT drives both maxMP and MP regen for consistency. May move to WIL later.

### Per-Race Base Regen

Each `Race` gets two new fields: `baseHpRegen` and `baseMpRegen`.
This replaces global base constants — each race has its own baseline.

### Constants (tunable)

| Constant              | Value | Rationale                                       |
|-----------------------|------:|-------------------------------------------------|
| `HP_REGEN_PER_CON`    |  0.15 | CON 14 (+4) → +0.6 HP/turn from attribute alone |
| `MP_REGEN_PER_INT`    |  0.15 | INT 14 (+4) → +0.6 MP/turn from attribute alone |

### Race Regen Baselines

| Race      | baseHpRegen | baseMpRegen | Rationale                                |
|-----------|------------:|------------:|------------------------------------------|
| Human     |        0.50 |        0.30 | Average baseline                         |
| Dwarf     |        0.60 |        0.15 | Hardy, poor magic recovery               |
| Elf       |        0.30 |        0.50 | Fragile body, strong mana flow           |
| Orc       |        0.55 |        0.10 | Tough, nearly no mana                    |
| Troll     |        0.80 |        0.05 | Iconic fast regen, barely any mana       |
| Construct |      100.00 |        0.00 | Extreme HP regen (training dummies)      |

### Example Effective HP Regen Rates

| Race      | CON | conMod | baseHpRegen | Total HP/turn | Turns for +1 HP |
|-----------|-----|--------|-------------|---------------|-----------------|
| Human     |  10 |      0 | 0.50        | 0.50          | 2               |
| Dwarf     |  14 |     +4 | 0.60        | 1.20          | ~1              |
| Elf       |   8 |     -2 | 0.30        | 0.00 (floored)| never (needs buff)|
| Troll     |  16 |     +6 | 0.80        | 1.70          | ~1              |
| Construct |  10 |      0 | 0.00        | 0.00          | never            |

### Fractional Accumulation

Add `hpRegenAccum` and `mpRegenAccum` fields to the `Fighter` component.
Each turn, add the regen rate to the accumulator. When accumulator >= 1,
subtract 1 and heal +1 HP/MP. This avoids floating-point drift and gives
clean integer HP/MP values.

```
hpRegenAccum += regenRate
while hpRegenAccum >= 1.0:
    hp = min(hp + 1, maxHp)
    hpRegenAccum -= 1.0
```

### New System: `RegenSystem`

- **Name**: `Regen`
- **runAfter**: `['AI']` — regen happens after all actions in a turn
- **runBefore**: `['FOV']` — before rendering/visibility updates
- Iterates all Fighter entities, computes regen, applies accumulation
- **No combat log output** — regen is silent. Shown on character panel instead.

### Component Changes

**Fighter** — add two fields:

```typescript
hpRegenAccum: number;  // default 0
mpRegenAccum: number;  // default 0
```

Existing builders (player, enemies) need to initialize these to 0.

### CombatStats Extension (required)

Add `hpRegen` and `mpRegen` to `CombatStats` so the character panel
can display the effective regen rate. This is the primary way the
player sees their regen — no combat log spam.

## Subtasks

- [x] 1. Add regen constants to `config/constants.ts` (`HP_REGEN_PER_CON`, `MP_REGEN_PER_INT`)
- [x] 2. Add `baseHpRegen` / `baseMpRegen` to Race type and populate in `races.ts`
- [x] 3. Add `hpRegenAccum` / `mpRegenAccum` fields to Fighter component
- [x] 4. Update all Fighter creation points (player builder, enemy builder, save migration)
- [x] 5. Implement `computeRegenRate()` in `mechanics/combat.ts`
- [x] 6. Add `hpRegen` / `mpRegen` to `CombatStats` and wire into character panel
- [x] 7. Create `RegenSystem` in `systems/regen.ts`
- [x] 8. Register system in Game scheduler (after AI, before FOV)
- [x] 9. Write unit tests for regen formula, accumulation, and capping
- [x] 10. Update IDEA-BOX.md — add HP/MP regen entry
- [x] 11. Update docs (architecture, features, tech docs as needed)

## Dependencies

- Existing: Fighter component, attribute system, combat module, scheduler
- None blocked — this is self-contained

## Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Regen trivializes combat | High | Tune BASE values low; player can kite to regen — intended tradeoff. Enemies also regen, so stalling is punished. |
| Save/load breaks | Medium | Migration adds default `0` for accum fields |
| Floating-point drift | Low | Accumulation model with integer healing prevents drift |
| Future status effects override | Low | Status effects (when implemented) can set regen multiplier to 0 (poison) or 2× (regen buff) |

## Open Questions

- Should regen be suppressed in combat (only regen out-of-combat)?
  → **Lean no** — simpler, enemies regen too so it's symmetric. Revisit if balance demands it.
- Should there be a "poisoned" state that halts or reverses regen?
  → Deferred to status effects feature.
- Should regen scale with level?
  → Not initially — attribute growth at level-up naturally increases regen via higher CON/WIL.
- Should MP regen eventually move from INT to WIL?
  → Possible. For now INT drives both maxMP and MP regen for consistency. Revisit after spell system.
