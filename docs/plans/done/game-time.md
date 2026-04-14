# Game Time System

## Overview

Add an in-game calendar that advances per turn. Time is displayed on the HUD.
The calendar is fully configurable (minutes per turn, days/week, weeks/month, months/year, day/month names).

## Requirements (EARS)

- WHEN a turn completes, THE SYSTEM SHALL advance in-game time by the configured minutes-per-turn value.
- THE SYSTEM SHALL derive day-of-week, day-of-month, month, and year from total accumulated game minutes using the configured calendar.
- THE SYSTEM SHALL display the current in-game date and time on the HUD strip.
- THE SYSTEM SHALL persist `gameMinutes` in the save blob and restore it on load.
- WHERE the time configuration is changed, THE SYSTEM SHALL use the new values without code changes (data-driven config object).

## Design

### No new ECS component

Game time is **global engine state** (like `turnNumber`, `elapsedTime`, `dungeonLevel`). It lives in the `Game` class, not as a per-entity component.

### New files

| File | Purpose |
|---|---|
| `src/config/time.ts` | `TimeConfig` interface + `DEFAULT_TIME_CONFIG` constant |
| `src/game/game-time.ts` | Pure functions: `secondsToGameDate()`, `formatGameTime()` |
| `src/game/game-time.test.ts` | Unit tests for date math + formatting |

### Modified files

| File | Change |
|---|---|
| `src/game/game.ts` | Add `gameSeconds` field; increment in `runSystems()`; include in `syncPlayerStatus()` and `getSerializableState()` / `loadFromState()` |
| `src/ui/store.ts` | Add `gameTime: string` to `PlayerStatus` |
| `src/ui/components/HudStrip.tsx` | Render `status.gameTime` |
| `src/persistence/save-load.ts` | Add `gameSeconds` to `SavedEngineData`; handle missing field (default `0`) on load |
| `src/config/constants.ts` | _(optional)_ Re-export or reference time config if needed |

### `TimeConfig` shape

```ts
interface TimeConfig {
  secondsPerTurn: number;    // default: 600 (10 minutes)
  secondsPerMinute: number;  // default: 60
  minutesPerHour: number;    // default: 60
  hoursPerDay: number;       // default: 24
  daysPerWeek: number;       // default: 7
  weeksPerMonth: number;     // default: 4
  monthsPerYear: number;     // default: 12
  dayNames: string[];        // length = daysPerWeek
  monthNames: string[];      // length = monthsPerYear
  startYear: number;         // default: 1 (Year 1)
}
```

### Date derivation (pure function)

```
totalSeconds → minutes, remainderSeconds
totalMinutes → hours, remainderMinutes
totalHours   → days, remainderHours
totalDays    → years (via daysPerYear = daysPerWeek * weeksPerMonth * monthsPerYear)
             → months (within year)
             → dayOfMonth (0-indexed → 1-indexed for display)
             → dayOfWeek (for day name)
```

### HUD format

`"Day 3, Month 1, Year 1 — 14:30"` (or similar concise format)

Configurable via the format function; initially hardcoded to a sensible default.

## Tasks

- [x] Create `src/config/time.ts` with `TimeConfig` + `DEFAULT_TIME_CONFIG`
- [x] Create `src/game/game-time.ts` with `tickToGameDate()` + `formatGameTime()`
- [x] Write unit tests in `src/game/game-time.test.ts`
- [x] Add `gameSeconds` to `Game` class — increment in `runSystems()`, persist in save/load
- [x] Add `gameTime` to `PlayerStatus` in `src/ui/store.ts`
- [x] Display time in `HudStrip.tsx`
- [x] Run tests + build to validate

## Confidence

**High (90%)** — Small feature, well-understood patterns, no cross-cutting complexity. Straightforward implementation following existing conventions.
