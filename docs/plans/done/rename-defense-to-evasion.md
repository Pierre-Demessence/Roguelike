# Rename `defense` → `evasion`

Rename all occurrences of the `defense` property/variable to `evasion`
in source code and docs, to match the game design terminology.

**Context:** The stat was always meant to be called "evasion" (AGI-based
dodge chance). "Defense" is an overloaded generic term; the UI already
displays it as "Evasion" but the code still uses `defense` internally.

---

## Checklist

### Source code (runtime + tests)

- [x] `src/mechanics/combat.ts` — `CombatStats.defense` property (line 41),
      `const defense` local (line 109), return object key (line 122),
      `computeHitChance` param name (line 141), usage (line 142),
      `defenderStats.defense` (line 161)
- [x] `src/ui/store.ts` — `defense: number` in status type (line 67)
- [x] `src/game/game.ts` — `defense: stats.defense` mapping (line 1063)
- [x] `src/ui/panels/CharacterPanel.tsx` — `status.defense` reads (line 126),
      "Defense" heading text (line 124)
- [x] `src/mechanics/combat.test.ts` — test descriptions and
      `stats.defense` / `makeStats({ defense: ... })` assertions
      (lines 41, 50, 87, 120, 158, 191)

### Docs (excluding decisions.md and research/ which reference other games)

- [x] `docs/technical/architecture.md` — `defense: number;` in interface
      snippet (line 108)
- [x] `docs/gamedesign/combat/attributes.md` — "dodge defense" phrasing
      (lines 12, 64) — adjust to just "Evasion"

### Docs to leave as-is

These use "defense" in a generic or historical sense and should NOT be
changed:

- `docs/gamedesign/combat/decisions.md` — rationale text
- `docs/gamedesign/research/combat-system-comparison.md` — references
  other games' terminology
- `docs/technical/save-load.md` — "layered defense against corruption"
  (unrelated to the combat stat)
- `docs/plans/done/*` — archived plans, frozen

---

## Approach

Use `vscode_renameSymbol` on `CombatStats.defense` in `combat.ts` to
propagate the rename through all TypeScript usages automatically, then
manually update test descriptions, UI heading text, and doc snippets.
