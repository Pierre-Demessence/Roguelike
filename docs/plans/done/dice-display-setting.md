# Dice Display Setting

## Overview

Add a global preference to toggle how dice expressions are shown across the UI:

- **Dice notation** (default): `2d8+1` — the D&D/tabletop standard
- **Range notation**: `3–17` — shows min–max possible values

This applies everywhere dice/damage rolls are formatted for display.

## Naming

| Option | Display |
|--------|---------|
| `dice` | `2d8+1` |
| `range` | `3–17` |

Setting name: **"Dice Display"** with options **"Dice Notation"** / **"Range"**.

## Affected locations

1. **`src/ui/components/ItemTooltip.tsx`** — `WeaponStatsBlock` damage label (`1d6 + 2`)
2. **`src/ui/panels/CharacterPanel.tsx`** — `Dmg` stat row (reads `status.damageExpr`)
3. **`src/game/game.ts:231`** — item pickup log message (`1d6+0 dmg`)
4. **`src/game/game.ts:1041–1044`** — `syncPlayerStatus()` computes `damageExpr`

## Implementation plan

- [x] **1. Create `formatDice()` utility** in `src/mechanics/dice.ts`
  - Signature: `formatDice(dice: number, sides: number, bonus: number, mode: DiceDisplayMode): string`
  - `DiceDisplayMode = 'dice' | 'range'`
  - Dice mode: `${dice}d${sides}` + optional `+bonus` / `-bonus` (skip if 0)
  - Range mode: compute min (`dice * 1 + bonus`) and max (`dice * sides + bonus`), format as `min–max`

- [x] **2. Add `diceDisplay` to `GlobalPreferences`** in `src/persistence/settings.ts`
  - Add `diceDisplay?: DiceDisplayMode` field
  - Create a reactive signal `diceDisplayMode` in `src/ui/store.ts` (default `'dice'`)
  - Wire `loadPreferences()` to restore it, `savePreferences()` to persist it

- [x] **3. Add UI toggle in Settings screen** (`src/ui/screens/Settings.tsx`)
  - Show a "Dice Display" row with "Dice Notation" / "Range" toggle buttons
  - This should appear as a **global** setting (visible even outside a game)

- [x] **4. Update all display sites to use `formatDice()`**
  - `ItemTooltip.tsx` — `WeaponStatsBlock`: use `formatDice(stats.damageDice, stats.damageSides, stats.damageBonus, diceDisplayMode.value)`
  - `CharacterPanel.tsx` — still reads `status.damageExpr`, so `syncPlayerStatus()` must use `formatDice()`
  - `game.ts:231` — item pickup log: use `formatDice()`
  - `game.ts:syncPlayerStatus()` — use `formatDice()` for `damageExpr`

- [x] **5. Handle reactivity** — when the setting changes, `CharacterPanel` auto-updates via signal. Item tooltips re-render on hover. The pickup log uses the setting at log-time (acceptable: no retroactive reformatting needed).

- [x] **6. Lint, build, test**
