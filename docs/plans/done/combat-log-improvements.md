# Combat Log Improvements

Enrich combat log messages to show the full damage pipeline and
context-dependent negation text.

## Requirements

- WHEN an attack hits and deals damage, THE SYSTEM SHALL display
  "X hits Y for N damage." (or "X critically hits Y for N damage."
  on crit) with a detail line showing the pipeline breakdown.
- WHEN an attack hits but is fully blocked (damage reduced to 0 by
  shield), THE SYSTEM SHALL display "X hits Y but the attack was
  blocked." (or "X critically hits Y but the attack was blocked.")
- WHEN an attack hits but is fully absorbed (damage reduced to 0 by
  armor), THE SYSTEM SHALL display "X hits Y but the attack was
  shrugged off."
- WHEN an attack hits but is fully resisted (future, damage reduced
  to 0 by resistance), THE SYSTEM SHALL display "X hits Y but the
  attack was resisted."
- WHEN an attack hits, THE SYSTEM SHALL show in the detail line:
  hit chance, raw damage, and only the pipeline layers that actually
  participated (skip layers with 0 effect).
- Detail parentheticals show the **stat value** (effective armor,
  shield block value), not the amount subtracted. The reader deduces
  the reduction from the arrow deltas.
- Armor penetration and block bypass are shown **only when they
  trigger** (pen reduces effective armor, bypass skips block).
- WHEN an attack misses, THE SYSTEM SHALL continue to show the
  current miss message with hit chance.

## Examples

### Main text

| Scenario | Main text |
|----------|-----------|
| Normal hit | `X hits Y for 4 damage.` |
| Critical hit | `X critically hits Y for 12 damage.` |
| Hit, fully blocked by shield | `X hits Y but the attack was blocked.` |
| Crit, fully blocked by shield | `X critically hits Y but the attack was blocked.` |
| Hit, fully absorbed by armor | `X hits Y but the attack was shrugged off.` |
| Crit, fully absorbed by armor | `X critically hits Y but the attack was shrugged off.` |
| Hit, fully resisted (future) | `X hits Y but the attack was resisted.` |
| Miss | `X attacks Y with sword but misses.` (unchanged) |

### Detail line

Format: `{hitChance}% hit — {pipeline trace}`

Parentheticals show the **defender's stat**: effective armor value,
shield block value. When reduction overkills (stat > remaining
damage), the result clamps to 0 and the full stat is still shown
— this tells the player how much defensive headroom the target has.

Only show layers that participated. Pen/bypass shown only when
they triggered.

| Scenario | Detail |
|----------|--------|
| Clean hit, no reductions | `55% hit — 5 dmg` |
| Hit with armor | `55% hit — 8 → 3 dmg (5 armor)` |
| Hit with block + armor | `55% hit — 12 → 7 (5 block) → 2 dmg (5 armor)` |
| Crit, no reductions | `55% hit — 5 → 7 (crit ×1.5) dmg` |
| Crit with armor | `55% hit — 5 → 7 (crit ×1.5) → 2 dmg (5 armor)` |
| Crit with block + armor | `55% hit — 5 → 7 (crit ×1.5) → 2 (5 block) → 0 (5 armor)` |
| Fully blocked | `55% hit — 5 → 0 (5 block)` |
| Block overkill | `55% hit — 3 → 0 (5 block)` |
| Fully absorbed | `55% hit — 5 → 0 (8 armor)` |
| Armor overkill | `55% hit — 8 → 0 (50 armor)` |
| Block + armor absorb | `55% hit — 10 → 7 (5 block) → 0 (8 armor)` |
| Crit, fully absorbed | `55% hit — 3 → 4 (crit ×1.5) → 0 (8 armor)` |
| Armor with pen | `55% hit — 8 → 4 dmg (8 → 4 armor, pen)` |
| Block bypassed | `55% hit — 8 → 3 dmg (5 armor, block bypassed)` |
| Miss | `55% hit — miss` (unchanged) |

## Changes

### 1. Extend `AttackResult` in `src/mechanics/combat.ts`

- [x] Add `effectiveArmor: number` (armor after pen, the stat shown in log)
- [x] Add `negatedBy: 'block' | 'armor' | 'resist' | null` (which layer
  zeroed the damage, null if damage > 0)
- [x] Add `blockBypassed: boolean` (block bypass triggered)
- [x] Keep existing `rawDamage`, `blocked`, `blockReduction` (shield
  blockValue), `isCrit`, `critMultiplier`

### 2. Extend `DamageTakenEvent` in `src/types/events.ts`

- [x] Add `effectiveArmor: number`
- [x] Add `negatedBy: 'block' | 'armor' | 'resist' | null`
- [x] Add `rawDamage: number`
- [x] Add `critMultiplier: number`
- [x] Add `blockBypassed: boolean`
- [x] Add `blockValue: number` (shield's block value, 0 if no shield)

### 3. Pass new fields in `performSingleAttack` (`src/mechanics/combat.ts`)

- [x] Forward all new `AttackResult` fields into the `DamageTakenEvent`

### 4. Rework `combat-log-listener.ts`

- [x] Main text: crit → "critically hits", negated → " but the attack
  was blocked/shrugged off/resisted"
- [x] Detail line: build pipeline trace string from event data
- [x] Show layers only when they participated
- [x] Show pen/bypass only when they triggered

### 5. Update tests

- [x] Update `combat.test.ts` for new `AttackResult` fields
- [x] Add/update `combat-log-listener` tests if they exist

### 6. Verify

- [x] All tests pass
- [x] Build succeeds
