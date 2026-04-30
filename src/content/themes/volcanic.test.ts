import { describe, expect, it } from 'vitest';

import { runTheme } from '@/map/generation/run-theme';

import '@/map/generation/generators/index';
import './index';

describe('volcanic theme', () => {
  it('generates successfully at 80x60', () => {
    const result = runTheme({
      depth: 1,
      height: 60,
      seed: 12345,
      themeId: 'volcanic',
      width: 80,
    });
    if ('error' in result)
      throw new Error(`Volcanic generation failed: ${result.error}`);
    expect(result.tiles.length).toBeGreaterThan(0);
    expect(result.tiles[0].length).toBeGreaterThan(0);
  });

  it('generates at multiple seeds', () => {
    const seeds = [1, 42, 100, 555, 9999];
    const failures: string[] = [];
    for (const seed of seeds) {
      const result = runTheme({
        depth: 1,
        height: 60,
        seed,
        themeId: 'volcanic',
        width: 80,
      });
      if ('error' in result)
        failures.push(`seed=${seed}: ${result.error}`);
    }
    expect(failures).toEqual([]);
  });
});
