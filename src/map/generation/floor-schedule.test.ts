import { describe, expect, it } from 'vitest';

import { DEFAULT_FLOOR_SCHEDULE } from '@/content/floor-schedule';

import {
  defineFloorSchedule,
  selectThemeForFloor,
} from './floor-schedule';

describe('defineFloorSchedule', () => {
  it('accepts a single entry starting at 1', () => {
    const s = defineFloorSchedule([{ range: [1, 10], themeId: 'a' }]);
    expect(s.entries).toHaveLength(1);
  });

  it('accepts contiguous entries', () => {
    expect(() =>
      defineFloorSchedule([
        { range: [1, 4], themeId: 'a' },
        { range: [5, 10], themeId: 'b' },
        { range: [11, 99], themeId: 'c' },
      ]),
    ).not.toThrow();
  });

  it('rejects empty schedule', () => {
    expect(() => defineFloorSchedule([])).toThrow(/at least one entry/);
  });

  it('rejects schedule not starting at 1', () => {
    expect(() =>
      defineFloorSchedule([{ range: [2, 10], themeId: 'a' }]),
    ).toThrow(/first entry must start at floor 1/);
  });

  it('rejects non-contiguous ranges', () => {
    expect(() =>
      defineFloorSchedule([
        { range: [1, 4], themeId: 'a' },
        { range: [6, 10], themeId: 'b' },
      ]),
    ).toThrow(/contiguous/);
  });

  it('rejects overlapping ranges', () => {
    expect(() =>
      defineFloorSchedule([
        { range: [1, 5], themeId: 'a' },
        { range: [5, 10], themeId: 'b' },
      ]),
    ).toThrow(/contiguous/);
  });

  it('rejects inverted range', () => {
    expect(() =>
      defineFloorSchedule([{ range: [10, 1], themeId: 'a' }]),
    ).toThrow(/start.*<=.*end/);
  });

  it('rejects non-integer ranges', () => {
    expect(() =>
      defineFloorSchedule([{ range: [1.5, 10], themeId: 'a' }]),
    ).toThrow(/integers/);
  });
});

describe('selectThemeForFloor', () => {
  const schedule = defineFloorSchedule([
    { range: [1, 5], themeId: 'caves' },
    { range: [6, 10], themeId: 'dungeon' },
    { range: [11, 15], themeId: 'volcanic' },
  ]);

  it('picks the right theme', () => {
    expect(selectThemeForFloor(schedule, 1).themeId).toBe('caves');
    expect(selectThemeForFloor(schedule, 5).themeId).toBe('caves');
    expect(selectThemeForFloor(schedule, 6).themeId).toBe('dungeon');
    expect(selectThemeForFloor(schedule, 11).themeId).toBe('volcanic');
  });

  it('computes localDepth across the range', () => {
    expect(selectThemeForFloor(schedule, 1).localDepth).toBe(0);
    expect(selectThemeForFloor(schedule, 3).localDepth).toBe(0.5);
    expect(selectThemeForFloor(schedule, 5).localDepth).toBe(1);
  });

  it('clamps floors past the last range to final theme with localDepth=1', () => {
    const sel = selectThemeForFloor(schedule, 999);
    expect(sel.themeId).toBe('volcanic');
    expect(sel.localDepth).toBe(1);
  });

  it('handles single-floor ranges with localDepth=0', () => {
    const single = defineFloorSchedule([
      { range: [1, 1], themeId: 'tutorial' },
      { range: [2, 10], themeId: 'main' },
    ]);
    expect(selectThemeForFloor(single, 1).localDepth).toBe(0);
  });

  it('rejects floor < 1', () => {
    expect(() => selectThemeForFloor(schedule, 0)).toThrow(/integer >= 1/);
    expect(() => selectThemeForFloor(schedule, -3)).toThrow(/integer >= 1/);
  });

  it('rejects non-integer floor', () => {
    expect(() => selectThemeForFloor(schedule, 1.5)).toThrow(/integer >= 1/);
  });
});

describe('dEFAULT_FLOOR_SCHEDULE', () => {
  it('starts with stone-dungeon on floor 1', () => {
    expect(selectThemeForFloor(DEFAULT_FLOOR_SCHEDULE, 1).themeId).toBe(
      'stone-dungeon',
    );
  });

  it('switches to volcanic at floor 5', () => {
    expect(selectThemeForFloor(DEFAULT_FLOOR_SCHEDULE, 5).themeId).toBe(
      'volcanic',
    );
  });
});
