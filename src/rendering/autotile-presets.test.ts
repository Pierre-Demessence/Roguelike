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

describe('expandAutotile - blob47-partial-rotate', () => {
  const config: AutotileConfig = {
    mode: 'sameSprite',
    preset: 'blob47-partial-rotate',
    symmetry: { rotate: true },
    tiles: {
      corner: { ref: 'liquid_corner' },
      cornerFull: { ref: 'liquid_cornerfull' },
      crossDoublePartial: { ref: 'liquid_crossdoublepartial' },
      crossPartial: { ref: 'liquid_crosspartial' },
      edge: { ref: 'liquid_end' },
      interior3: { ref: 'liquid_tfull' },
      interiorBare: { ref: 'liquid_cross' },
      interiorFull: { ref: 'liquid_middle' },
      pipeV: { ref: 'liquid_path' },
      tjunction: { ref: 'liquid_t' },
      tjunctionFull: { ref: 'liquid_pathfull' },
      tjunctionPartial: { ref: 'liquid_tpartial' },
    },
  };

  // Mask helpers (kept here as constants for readability):
  // cardinals: N=1, E=2, S=4, W=8 ; corners shifted left by 4 within the mask.
  const cornerNE = 16;
  const cornerSE = 32;
  const cornerSW = 64;
  const cornerNW = 128;

  it('places canonical edge at mask 4 (S) and rotates to W=8, N=1, E=2', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    expect(variants['4']).toMatchObject({ ref: 'liquid_end' });
    expect(variants['8']).toMatchObject({ ref: 'liquid_end', rotate: 90 });
    expect(variants['1']).toMatchObject({ ref: 'liquid_end', rotate: 180 });
    expect(variants['2']).toMatchObject({ ref: 'liquid_end', rotate: 270 });
  });

  it('places canonical corner at mask 6 (SE) and rotates corners CW90', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    // SE → SW (mask 12), NW (mask 9), NE (mask 3).
    expect(variants['6']).toMatchObject({ ref: 'liquid_corner' });
    expect(variants['12']).toMatchObject({ ref: 'liquid_corner', rotate: 90 });
    expect(variants['9']).toMatchObject({ ref: 'liquid_corner', rotate: 180 });
    expect(variants['3']).toMatchObject({ ref: 'liquid_corner', rotate: 270 });
  });

  it('places cornerFull (mask 6 + SE corner = 38) and rotates cardinals + corners together', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    expect(variants[String(6 | cornerSE)]).toMatchObject({ ref: 'liquid_cornerfull' });
    // CW90: cardinals SE → SW, corner SE → SW. mask = 12 | 64 = 76.
    expect(variants[String(12 | cornerSW)]).toMatchObject({ ref: 'liquid_cornerfull', rotate: 90 });
    expect(variants[String(9 | cornerNW)]).toMatchObject({ ref: 'liquid_cornerfull', rotate: 180 });
    expect(variants[String(3 | cornerNE)]).toMatchObject({ ref: 'liquid_cornerfull', rotate: 270 });
  });

  it('places tjunctionFull (mask 7 + NE + SE = 55) and rotates 4-way', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    // canonical: cardinals NES (7), corners NE+SE (16+32 = 48). mask = 55.
    expect(variants['55']).toMatchObject({ ref: 'liquid_pathfull' });
    // CW90: cardinals 7 (NES) → 14 (ESW); corners NE+SE → SE+SW (32+64=96). mask = 14 | 96 = 110.
    expect(variants['110']).toMatchObject({ ref: 'liquid_pathfull', rotate: 90 });
    // CW180: cardinals → 13 (NSW); corners → SW+NW (64+128=192). mask = 13 | 192 = 205.
    expect(variants['205']).toMatchObject({ ref: 'liquid_pathfull', rotate: 180 });
    // CW270: cardinals → 11 (NEW); corners → NW+NE (128+16=144). mask = 11 | 144 = 155.
    expect(variants['155']).toMatchObject({ ref: 'liquid_pathfull', rotate: 270 });
  });

  it('interior3 (mask 15 + 3 corners = 127) rotates to 4 distinct missing-corner variants', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    // canonical: cardinals NESW + NE+SE+SW corners (missing NW). mask = 15 | 112 = 127.
    expect(variants['127']).toMatchObject({ ref: 'liquid_tfull' });
    // CW90: cardinals stay 15; corners shift NE→SE→SW→NW. Missing-NW becomes missing-NE → corners SE+SW+NW = 32+64+128 = 224. mask = 15 | 224 = 239.
    expect(variants['239']).toMatchObject({ ref: 'liquid_tfull', rotate: 90 });
    expect(variants['223']).toMatchObject({ ref: 'liquid_tfull', rotate: 180 });
    expect(variants['191']).toMatchObject({ ref: 'liquid_tfull', rotate: 270 });
  });

  it('places rotation-invariant interiorBare (15) and interiorFull (255)', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    expect(variants['15']).toMatchObject({ ref: 'liquid_cross' });
    expect(variants['255']).toMatchObject({ ref: 'liquid_middle' });
  });

  it('pipeV (mask 5) rotates to pipeH (mask 10) once (rot2 symmetry)', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    expect(variants['5']).toMatchObject({ ref: 'liquid_path' });
    expect(variants['10']).toMatchObject({ ref: 'liquid_path', rotate: 90 });
  });

  it('does not produce a mask-0 (isolated) entry', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    expect(variants['0']).toBeUndefined();
  });

  it('fills uncovered masks by dropping corner bits to nearest covered cardinal-equivalent', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    // Mask 39 = cards NES (7) + corner SE (32). Canonical tjunctionPartial.
    expect(variants['39']).toMatchObject({ ref: 'liquid_tpartial' });
    // Mask 23 = cards NES (7) + corner NE (16). Mirror via flipY.
    expect(variants['23']).toMatchObject({ flipY: true, ref: 'liquid_tpartial' });
    // Mask 95 = cards NESW (15) + corners NE+SW (diagonal pair, 5 << 4 = 80).
    // Uncovered (no role for cross + diagonal corners). Degrades to crossPartial
    // canonical (mask 79, NESW + SW) by dropping the NE corner bit.
    expect(variants['95']).toEqual(variants['79']);
    // Every mask 1..255 that can actually be produced by the resolver
    // (corner bit set only when both adjacent cardinals are also set)
    // should resolve to some entry. The 47 canonical masks plus their
    // partial-corner subsets all qualify.
    for (let m = 1; m <= 255; m++) {
      const cards = m & 0x0F;
      const corners = (m >> 4) & 0x0F;
      const ne = corners & 1;
      const se = (corners >> 1) & 1;
      const sw = (corners >> 2) & 1;
      const nw = (corners >> 3) & 1;
      const n = cards & 1;
      const e = (cards >> 1) & 1;
      const s = (cards >> 2) & 1;
      const w = (cards >> 3) & 1;
      const reachable = (!ne || (n && e)) && (!se || (s && e)) && (!sw || (s && w)) && (!nw || (n && w));
      if (!reachable)
        continue;
      expect(variants[String(m)], `mask ${m}`).toBeDefined();
    }
  });

  it('does not warn about uncovered masks (47-mask topology has no warning)', () => {
    const { warnings } = expandAutotile('liquid_wave', config, noDeps);
    expect(warnings).toEqual([]);
  });

  it('rejects unknown roles for blob47-partial-rotate', () => {
    const bad: AutotileConfig = {
      preset: 'blob47-partial-rotate',
      symmetry: { rotate: true },
      tiles: { isolated: { ref: 'x' } },
    };
    expect(() => expandAutotile('lake', bad, noDeps)).toThrow(/role "isolated" is not valid for preset "blob47-partial-rotate"/);
  });

  it('rejects orient on blob47-partial-rotate tiles (orient is wang4-only)', () => {
    const bad: AutotileConfig = {
      preset: 'blob47-partial-rotate',
      symmetry: { rotate: true },
      tiles: { tjunction: { orient: 'N', ref: 'x' } },
    };
    expect(() => expandAutotile('lake', bad, noDeps)).toThrow(/"orient" is not supported for preset "blob47-partial-rotate"/);
  });

  it('tjunctionPartial covers all 8 "3-cards-1-corner" masks via rotate + flipY', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    // 4 rotations of canonical (NES + SE = mask 39): 39, 78, 141, 27.
    expect(variants['39']).toMatchObject({ ref: 'liquid_tpartial' });
    expect(variants['78']).toMatchObject({ ref: 'liquid_tpartial', rotate: 90 });
    expect(variants['141']).toMatchObject({ ref: 'liquid_tpartial', rotate: 180 });
    expect(variants['27']).toMatchObject({ ref: 'liquid_tpartial', rotate: 270 });
    // 4 rotations of vertically-flipped (NES + NE = mask 23): 23, 46, 77, 139.
    expect(variants['23']).toMatchObject({ flipY: true, ref: 'liquid_tpartial' });
    expect(variants['46']).toMatchObject({ flipY: true, ref: 'liquid_tpartial' });
    expect(variants['77']).toMatchObject({ flipY: true, ref: 'liquid_tpartial' });
    expect(variants['139']).toMatchObject({ flipY: true, ref: 'liquid_tpartial' });
  });

  it('crossPartial covers all 4 "cross-with-1-corner" masks via rotate', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    // Canonical NESW + SW (mask 79) and 3 rotations.
    expect(variants['79']).toMatchObject({ ref: 'liquid_crosspartial' });
    expect(variants['143']).toMatchObject({ ref: 'liquid_crosspartial', rotate: 90 });
    expect(variants['31']).toMatchObject({ ref: 'liquid_crosspartial', rotate: 180 });
    expect(variants['47']).toMatchObject({ ref: 'liquid_crosspartial', rotate: 270 });
  });

  it('crossDoublePartial covers all 4 "cross-with-2-adjacent-corners" masks via rotate', () => {
    const { variants } = expandAutotile('liquid_wave', config, noDeps);
    // Canonical NESW + SE+SW (south pair, mask 111) and 3 rotations.
    expect(variants['111']).toMatchObject({ ref: 'liquid_crossdoublepartial' });
    expect(variants['207']).toMatchObject({ ref: 'liquid_crossdoublepartial', rotate: 90 });
    expect(variants['159']).toMatchObject({ ref: 'liquid_crossdoublepartial', rotate: 180 });
    expect(variants['63']).toMatchObject({ ref: 'liquid_crossdoublepartial', rotate: 270 });
  });

  it('requires symmetry.rotate=true', () => {
    const bad: AutotileConfig = {
      preset: 'blob47-partial-rotate',
      tiles: { edge: { ref: 'x' } },
    };
    expect(() => expandAutotile('lake', bad, noDeps)).toThrow(/requires symmetry\.rotate=true/);
  });

  it('rejects fallbacks (paired with map-gen invariant instead)', () => {
    const bad: AutotileConfig = {
      fallbacks: { edge: 'corner' },
      preset: 'blob47-partial-rotate',
      symmetry: { rotate: true },
      tiles: { edge: { ref: 'x' } },
    };
    expect(() => expandAutotile('lake', bad, noDeps)).toThrow(/fallbacks are not supported for blob47/);
  });

  it('accepts overrides up to mask 255', () => {
    const overridden: AutotileConfig = {
      overrides: { 200: { atlas: 'k', index: 99, type: 'atlas' } },
      preset: 'blob47-partial-rotate',
      symmetry: { rotate: true },
      tiles: { edge: { ref: 'liquid_end' } },
    };
    const { variants } = expandAutotile('lake', overridden, noDeps);
    expect(variants['200']).toMatchObject({ atlas: 'k', index: 99 });
  });
});
