import type { Theme } from './theme';
import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { getTheme, registerTheme } from './theme-registry';

function makeTheme(id: string): Theme {
  return {
    id,
    displayName: id,
    loot: { entries: [] },
    monsters: { entries: [] },
    pipeline: [],
    tileFor: { Floor: 'flagstone_floor' as TileId, Wall: 'basalt_wall' as TileId } as Theme['tileFor'],
  };
}

describe('themeRegistry', () => {
  it('registers and retrieves a theme', () => {
    const t = makeTheme('test_theme_reg_1');
    registerTheme(t);
    expect(getTheme('test_theme_reg_1').displayName).toBe('test_theme_reg_1');
  });

  it('throws on duplicate registration', () => {
    const t = makeTheme('test_theme_reg_dup');
    registerTheme(t);
    expect(() => registerTheme(t)).toThrow(/already registered/);
  });

  it('throws on unknown id', () => {
    expect(() => getTheme('nonexistent_theme_id')).toThrow(/Unknown theme/);
  });
});
