# Character XP and Leveling

## Goal

Add XP-driven character progression for every fighter entity (player and non-player), with level-ups that apply:

- explicit per-race stat growth via `statGrowth` when provided,
- weighted growth from `baseStats` when `statGrowth` is empty,
- configurable weighted-growth exclusions and disparity factor,
- HP/MP recalculation on level-up.

## Requirements (EARS)

- WHEN an entity with a Fighter component kills another Fighter entity, THE SYSTEM SHALL grant XP to the killer.
- WHEN a fighter reaches the XP threshold for the next level, THE SYSTEM SHALL increase the fighter level and apply progression effects.
- WHEN `race.statGrowth` is non-empty, THE SYSTEM SHALL use it as the stat growth source on level-up.
- IF `race.statGrowth` is empty, THEN THE SYSTEM SHALL distribute a fixed number of stat points by weighted `baseStats` using disparity: `(base^disparity) / sum(base^disparity)`.
- WHEN weighted growth is applied, THE SYSTEM SHALL ignore excluded attributes (`lck`, `per` by default).
- WHEN a fighter levels up, THE SYSTEM SHALL recompute max HP/MP and clamp current HP/MP safely.
- WHEN XP and level-up events occur, THE SYSTEM SHALL emit typed events suitable for logs/UI updates.

## Checklist

- [x] Extend fighter/race/config types for XP and weighted growth settings.
- [x] Implement progression mechanics (XP thresholds, kill XP reward, level-up pipeline).
- [x] Integrate progression into all kill paths (melee and throw).
- [x] Add XP + next-level data to UI status state and display.
- [x] Add or update tests for progression math, kill XP, and UI projection.
- [x] Update technical docs and feature list.
- [x] Validate with lint, build, and tests.
- [x] Run mandatory peer review and resolve findings.
