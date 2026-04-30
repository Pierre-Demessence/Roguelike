/**
 * Floor schedule: maps absolute dungeon floor (1-indexed) to a theme +
 * a `localDepth` (0..1) within the entry's range.
 *
 * V1 keeps it strictly sequential: ranges must be contiguous, start at 1,
 * and floors past the last range clamp to the final entry with
 * `localDepth = 1`. Branches/side dungeons are out of scope.
 *
 * `runTheme.depth` continues to receive the absolute floor; `localDepth`
 * is exposed for callers/themes that want to scale within a biome.
 */

export interface FloorScheduleEntry {
  readonly range: readonly [number, number];
  readonly themeId: string;
}

export interface FloorSchedule {
  readonly entries: readonly FloorScheduleEntry[];
}

export interface FloorThemeSelection {
  readonly localDepth: number;
  readonly themeId: string;
}

export function defineFloorSchedule(
  entries: readonly FloorScheduleEntry[],
): FloorSchedule {
  if (entries.length === 0) {
    throw new Error('defineFloorSchedule: at least one entry required');
  }

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const [start, end] = entry.range;
    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      throw new TypeError(
        `defineFloorSchedule: entry ${i} range must be integers, got [${String(start)}, ${String(end)}]`,
      );
    }
    if (start > end) {
      throw new Error(
        `defineFloorSchedule: entry ${i} range start (${start}) must be <= end (${end})`,
      );
    }
    if (i === 0 && start !== 1) {
      throw new Error(
        `defineFloorSchedule: first entry must start at floor 1, got ${start}`,
      );
    }
    if (i > 0) {
      const prevEnd = entries[i - 1].range[1];
      if (start !== prevEnd + 1) {
        throw new Error(
          `defineFloorSchedule: entry ${i} starts at ${start} but previous entry ends at ${prevEnd}; ranges must be contiguous`,
        );
      }
    }
  }

  return { entries };
}

export function selectThemeForFloor(
  schedule: FloorSchedule,
  floor: number,
): FloorThemeSelection {
  if (!Number.isInteger(floor) || floor < 1) {
    throw new RangeError(
      `selectThemeForFloor: floor must be integer >= 1, got ${floor}`,
    );
  }

  const { entries } = schedule;
  // Safe: defineFloorSchedule rejects empty input.
  const last = entries.at(-1)!;
  if (floor > last.range[1]) {
    return { localDepth: 1, themeId: last.themeId };
  }

  for (const entry of entries) {
    const [start, end] = entry.range;
    if (floor >= start && floor <= end) {
      const span = end - start;
      const localDepth = span === 0 ? 0 : (floor - start) / span;
      return { localDepth, themeId: entry.themeId };
    }
  }

  // Unreachable when defineFloorSchedule validates contiguity from 1.
  throw new Error(
    `selectThemeForFloor: floor ${floor} not covered by schedule`,
  );
}
