import type { AutotileConfig } from './sprite-config';

import { describe, expect, it } from 'vitest';

import { expandAutotile } from './autotile-presets';
import { autotileVariantKey } from './autotile-resolver';

const noDeps = { atlasConfigs: new Map(), atlasImages: new Map() };

describe('expandAutotile - wang4 with rotation', () => {
  const config: AutotileConfig = {
    mode: 'sameSprite',
    preset: 'wang4',
    symmetry: { rotate: true },
    tiles: {
      corner: { orient: 'SE', ref: 'wall_corner' },
      edge: { orient: 'S', ref: 'wall_edge' },
      interior: { orient: 'all4', ref: 'wall_cross' },
      isolated: { atlas: 'k', index: 843, type: 'atlas' },
      pipeV: { orient: 'NS', ref: 'wall_path' },
      tjunction: { orient: 'missingW', ref: 'wall_t' },
    },
  };

  it('covers all 16 masks via rotation derivation', () => {
    const { variants, warnings } = expandAutotile('wall', config, noDeps);
    for (let m = 0; m < 16; m++) {
      expect(variants[String(m)], `mask ${m}`).toBeDefined();
    }
    expect(warnings).toEqual([]);
  });

  it('places the canonical edge at mask 4 (S) and rotates to 1, 2, 8', () => {
    const { variants } = expandAutotile('wall', config, noDeps);
    expect(variants['4']).toEqual({ flipX: undefined, flipY: undefined, ref: 'wall_edge', rotate: undefined });
    expect(variants['8']).toEqual({ flipX: undefined, flipY: undefined, ref: 'wall_edge', rotate: 90 });
    expect(variants['1']).toEqual({ flipX: undefined, flipY: undefined, ref: 'wall_edge', rotate: 180 });
    expect(variants['2']).toEqual({ flipX: undefined, flipY: undefined, ref: 'wall_edge', rotate: 270 });
  });

  it('places the canonical corner at mask 6 (SE) and rotates to 12, 9, 3', () => {
    const { variants } = expandAutotile('wall', config, noDeps);
    expect(variants['6']).toMatchObject({ ref: 'wall_corner' });
    expect(variants['12']).toMatchObject({ ref: 'wall_corner', rotate: 90 });
    expect(variants['9']).toMatchObject({ ref: 'wall_corner', rotate: 180 });
    expect(variants['3']).toMatchObject({ ref: 'wall_corner', rotate: 270 });
  });

  it('places the canonical T-junction at mask 7 (missingW) and rotates to 14, 13, 11', () => {
    const { variants } = expandAutotile('wall', config, noDeps);
    expect(variants['7']).toMatchObject({ ref: 'wall_t' });
    expect(variants['14']).toMatchObject({ ref: 'wall_t', rotate: 90 });
    expect(variants['13']).toMatchObject({ ref: 'wall_t', rotate: 180 });
    expect(variants['11']).toMatchObject({ ref: 'wall_t', rotate: 270 });
  });

  it('rotates pipeV (mask 5) to pipeH (mask 10) once', () => {
    const { variants } = expandAutotile('wall', config, noDeps);
    expect(variants['5']).toMatchObject({ ref: 'wall_path' });
    expect(variants['10']).toMatchObject({ ref: 'wall_path', rotate: 90 });
  });

  it('places isolated and interior on rotation-invariant masks 0 and 15', () => {
    const { variants } = expandAutotile('wall', config, noDeps);
    expect(variants['0']).toMatchObject({ atlas: 'k', index: 843, type: 'atlas' });
    expect(variants['15']).toMatchObject({ ref: 'wall_cross' });
  });
});

describe('expandAutotile - inline canonical with rotation derivation', () => {
  it('rotation-derived masks point at the synthetic autotile variant key', () => {
    const config: AutotileConfig = {
      preset: 'wang4',
      symmetry: { rotate: true },
      tiles: {
        edge: { atlas: 'k', index: 50, orient: 'S', type: 'atlas' },
      },
    };
    const { variants } = expandAutotile('wall', config, noDeps);
    expect(variants['4']).toMatchObject({ atlas: 'k', index: 50, type: 'atlas' });
    expect(variants['8']).toEqual({
      flipX: undefined,
      flipY: undefined,
      ref: autotileVariantKey('wall', 4),
      rotate: 90,
    });
  });
});

describe('expandAutotile - validation and warnings', () => {
  it('warns when masks are uncovered without throwing', () => {
    const config: AutotileConfig = {
      preset: 'wang4',
      symmetry: { rotate: true },
      tiles: {
        edge: { orient: 'S', ref: 'wall_edge' },
      },
    };
    const { variants, warnings } = expandAutotile('wall', config, noDeps);
    expect(variants['0']).toBeUndefined();
    expect(variants['4']).toBeDefined();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/uncovered/);
  });

  it('rejects unknown roles for the preset', () => {
    const config: AutotileConfig = {
      preset: 'wang4',
      tiles: { somethingWeird: { ref: 'x' } },
    };
    expect(() => expandAutotile('wall', config, noDeps)).toThrow(/role "somethingWeird" is not valid/);
  });

  it('rejects unsupported flipX/flipY symmetry for now', () => {
    const config: AutotileConfig = {
      preset: 'wang4',
      symmetry: { flipX: true },
      tiles: {},
    };
    expect(() => expandAutotile('wall', config, noDeps)).toThrow(/flipX\/flipY symmetry not yet supported/);
  });

  it('applies overrides on top of preset expansion', () => {
    const config: AutotileConfig = {
      preset: 'wang4',
      symmetry: { rotate: true },
      overrides: {
        4: { atlas: 'k', index: 999, type: 'atlas' },
      },
      tiles: {
        edge: { orient: 'S', ref: 'wall_edge' },
      },
    };
    const { variants } = expandAutotile('wall', config, noDeps);
    expect(variants['4']).toMatchObject({ index: 999 });
  });

  it('applies role-keyed fallbacks', () => {
    const config: AutotileConfig = {
      fallbacks: { isolated: 'interior' },
      preset: 'wang4',
      symmetry: { rotate: true },
      tiles: {
        interior: { orient: 'all4', ref: 'wall_cross' },
      },
    };
    const { variants } = expandAutotile('wall', config, noDeps);
    expect(variants['0']).toMatchObject({ ref: 'wall_cross' });
  });

  it('applies mask-keyed fallbacks', () => {
    const config: AutotileConfig = {
      fallbacks: { 7: '15' },
      preset: 'wang4',
      symmetry: { rotate: true },
      tiles: {
        interior: { orient: 'all4', ref: 'wall_cross' },
      },
    };
    const { variants } = expandAutotile('wall', config, noDeps);
    expect(variants['7']).toMatchObject({ ref: 'wall_cross' });
  });

  it('detects role-to-role fallback cycles', () => {
    const config: AutotileConfig = {
      fallbacks: { interior: 'isolated', isolated: 'interior' },
      preset: 'wang4',
      symmetry: { rotate: true },
      tiles: {},
    };
    expect(() => expandAutotile('wall', config, noDeps)).toThrow(/cycle/);
  });
});

describe('expandAutotile - wang4-9tile contiguous', () => {
  it('reads 9 cells from the atlas and covers 9 of 16 masks', () => {
    const atlasConfigs = new Map([['k', { tileHeight: 16, tileWidth: 16, url: 'x' }]]);
    const atlasImages = new Map([['k', { width: 160 } as HTMLImageElement]]);
    const config: AutotileConfig = {
      preset: 'wang4-9tile',
      source: { atlas: 'k', layout: 'contiguous', origin: [0, 0] },
    };
    const { variants, warnings } = expandAutotile('wall', config, { atlasConfigs, atlasImages });
    // Atlas is 160 wide / 16 = 10 tiles per row.
    // Cell (col=1, row=0) → orient N (mask 1) → atlas index = 0 * 10 + 1 = 1.
    expect(variants['1']).toMatchObject({ atlas: 'k', index: 1, type: 'atlas' });
    // Cell (col=1, row=1) → orient all4 (mask 15) → atlas index = 1 * 10 + 1 = 11.
    expect(variants['15']).toMatchObject({ atlas: 'k', index: 11, type: 'atlas' });
    // Cell (col=2, row=2) → orient SE (mask 6) → atlas index = 2 * 10 + 2 = 22.
    expect(variants['6']).toMatchObject({ atlas: 'k', index: 22, type: 'atlas' });
    // Mask 0 (isolated) is uncovered.
    expect(variants['0']).toBeUndefined();
    expect(warnings).toHaveLength(1);
  });

  it('maps every contiguous cell to its expected mask (regression guard)', () => {
    const atlasConfigs = new Map([['k', { tileHeight: 16, tileWidth: 16, url: 'x' }]]);
    const atlasImages = new Map([['k', { width: 48 } as HTMLImageElement]]);
    const config: AutotileConfig = {
      preset: 'wang4-9tile',
      source: { atlas: 'k', layout: 'contiguous', origin: [0, 0] },
    };
    const { variants } = expandAutotile('wall', config, { atlasConfigs, atlasImages });
    // 48 / 16 = 3 tiles per row. Atlas index = row * 3 + col.
    // The 9-tile preset uses standard RPG Maker 3x3 layout.
    const expected: Record<string, number> = {
      // mask: atlas index (row * 3 + col)
      1: 1, // N edge: (col=1, row=0)
      2: 5, // E edge: (col=2, row=1)
      3: 2, // NE corner: (col=2, row=0)
      4: 7, // S edge: (col=1, row=2)
      6: 8, // SE corner: (col=2, row=2)
      8: 3, // W edge: (col=0, row=1)
      9: 0, // NW corner: (col=0, row=0)
      12: 6, // SW corner: (col=0, row=2)
      15: 4, // interior: (col=1, row=1)
    };
    for (const [maskStr, atlasIndex] of Object.entries(expected)) {
      expect(variants[maskStr], `mask ${maskStr}`).toMatchObject({ atlas: 'k', index: atlasIndex });
    }
  });
});
