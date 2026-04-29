import type { AtlasIndexSpriteEntry, AtlasRegionSpriteEntry, ImageSpriteEntry, LoadedSpriteSource, SpriteEntry } from './sprite-config';

import { describe, expect, it } from 'vitest';

import { ensureTintedSprite, isAtlasIndex, isSpriteRefEntry, normalizeAtlas, normalizeEntry, parseHexColor } from './sprite-loader';

// ---------------------------------------------------------------------------
// parseHexColor
// ---------------------------------------------------------------------------
describe('parseHexColor', () => {
  it('parses white', () => {
    expect(parseHexColor('#FFFFFF')).toEqual([255, 255, 255]);
  });

  it('parses black', () => {
    expect(parseHexColor('#000000')).toEqual([0, 0, 0]);
  });

  it('parses arbitrary color', () => {
    expect(parseHexColor('#1A2B3C')).toEqual([26, 43, 60]);
  });

  it('is case-insensitive', () => {
    expect(parseHexColor('#aabbcc')).toEqual([170, 187, 204]);
  });

  it('expands shorthand #RGB to full values', () => {
    expect(parseHexColor('#fff')).toEqual([255, 255, 255]);
    expect(parseHexColor('#a86')).toEqual([170, 136, 102]);
    expect(parseHexColor('#000')).toEqual([0, 0, 0]);
  });

  it('throws on missing hash', () => {
    expect(() => parseHexColor('FFFFFF')).toThrow('Invalid hex color');
  });

  it('throws on 4- or 5-digit hex', () => {
    expect(() => parseHexColor('#abcd')).toThrow('Invalid hex color');
  });

  it('throws on invalid hex digits', () => {
    expect(() => parseHexColor('#GGGGGG')).toThrow('Invalid hex color');
  });

  it('throws on empty string', () => {
    expect(() => parseHexColor('')).toThrow('Invalid hex color');
  });
});

// ---------------------------------------------------------------------------
// normalizeEntry
// ---------------------------------------------------------------------------
describe('normalizeEntry', () => {
  it('converts string to ImageSpriteEntry', () => {
    const result = normalizeEntry('/sprites/player.png');
    expect(result).toEqual({ type: 'image', url: '/sprites/player.png' });
  });

  it('passes through image entry unchanged', () => {
    const entry: ImageSpriteEntry = { type: 'image', url: '/a.png' };
    expect(normalizeEntry(entry)).toBe(entry);
  });

  it('passes through atlas index entry unchanged', () => {
    const entry: AtlasIndexSpriteEntry = { atlas: 'main', index: 5, type: 'atlas' };
    expect(normalizeEntry(entry)).toBe(entry);
  });

  it('passes through atlas region entry unchanged', () => {
    const entry: AtlasRegionSpriteEntry = { atlas: 'main', type: 'atlas', x: 0, y: 0 };
    expect(normalizeEntry(entry)).toBe(entry);
  });
});

// ---------------------------------------------------------------------------
// normalizeAtlas
// ---------------------------------------------------------------------------
describe('normalizeAtlas', () => {
  it('converts string to AtlasConfig', () => {
    expect(normalizeAtlas('/tileset.png')).toEqual({ url: '/tileset.png' });
  });

  it('passes through object unchanged', () => {
    const cfg = { tileHeight: 16, tileWidth: 16, url: '/tileset.png' };
    expect(normalizeAtlas(cfg)).toBe(cfg);
  });
});

// ---------------------------------------------------------------------------
// isAtlasIndex
// ---------------------------------------------------------------------------
describe('isAtlasIndex', () => {
  it('returns true for atlas entry with index', () => {
    const entry: SpriteEntry = { atlas: 'main', index: 3, type: 'atlas' };
    expect(isAtlasIndex(entry)).toBe(true);
  });

  it('returns false for atlas entry with x/y', () => {
    const entry: SpriteEntry = { atlas: 'main', type: 'atlas', x: 0, y: 0 };
    expect(isAtlasIndex(entry)).toBe(false);
  });

  it('returns false for image entry', () => {
    const entry: SpriteEntry = { type: 'image', url: '/a.png' };
    expect(isAtlasIndex(entry)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// isSpriteRefEntry
// ---------------------------------------------------------------------------
describe('isSpriteRefEntry', () => {
  it('returns true for ref entries', () => {
    expect(isSpriteRefEntry({ ref: 'target' })).toBe(true);
  });

  it('returns false for concrete entries', () => {
    expect(isSpriteRefEntry({ type: 'image', url: '/a.png' })).toBe(false);
    expect(isSpriteRefEntry({ atlas: 'a', index: 1, type: 'atlas' })).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// loadSpritePack — autotile & families validation
// ---------------------------------------------------------------------------
describe('loadSpritePack validation', () => {
  const baseConfig = {
    name: 'test',
    atlases: {
      kenney: { tileHeight: 16, tileWidth: 16, transparencyColor: '#000000', url: '/sprites/tileset-kenney.png' },
    },
    sprites: {
      floor: { atlas: 'kenney', index: 0, materialChromakey: true, type: 'atlas' as const },
    },
  };

  it('throws when a family references an unknown sprite', async () => {
    const { loadSpritePack } = await import('./sprite-loader');
    await expect(loadSpritePack({
      ...baseConfig,
      families: { walls: ['basalt_wall'] },
    }, [])).rejects.toThrow(/unknown sprite/i);
  });

  it('throws when autotile family does not exist in families map', async () => {
    const { loadSpritePack } = await import('./sprite-loader');
    await expect(loadSpritePack({
      ...baseConfig,
      sprites: {
        ...baseConfig.sprites,
        wall: {
          atlas: 'kenney',
          autotile: { family: 'nonexistent', mode: 'family' as const, preset: 'wang4', tiles: {} },
          index: 843,
          type: 'atlas' as const,
        },
      },
    }, [])).rejects.toThrow(/unknown family/i);
  });

  it('throws when a sprite ref points to an unknown sprite', async () => {
    const { loadSpritePack } = await import('./sprite-loader');
    await expect(loadSpritePack({
      ...baseConfig,
      sprites: {
        ...baseConfig.sprites,
        alias: { ref: 'nonexistent' },
      },
    }, [])).rejects.toThrow(/unknown sprite/i);
  });

  it('throws when a sprite ref points to another ref (chains not allowed)', async () => {
    const { loadSpritePack } = await import('./sprite-loader');
    await expect(loadSpritePack({
      ...baseConfig,
      sprites: {
        ...baseConfig.sprites,
        alias1: { ref: 'floor' },
        alias2: { ref: 'alias1' },
      },
    }, [])).rejects.toThrow(/chains not allowed|points to another ref/i);
  });

  it('throws when a sprite ref points to an autotile sprite', async () => {
    const { loadSpritePack } = await import('./sprite-loader');
    await expect(loadSpritePack({
      ...baseConfig,
      sprites: {
        ...baseConfig.sprites,
        alias: { ref: 'wall' },
        wall: {
          atlas: 'kenney',
          autotile: { mode: 'sameSprite' as const, preset: 'wang4', tiles: {} },
          index: 843,
          type: 'atlas' as const,
        },
      },
    }, [])).rejects.toThrow(/points to autotile sprite/i);
  });
});

// ---------------------------------------------------------------------------
// ensureTintedSprite — lazy chromakey variant generation
// ---------------------------------------------------------------------------
describe('ensureTintedSprite', () => {
  const fakeCanvas = {} as HTMLCanvasElement;

  function makeSource(opts: { withBase?: boolean; withTint?: boolean; preCachedVariant?: boolean } = {}): LoadedSpriteSource {
    const sprites: Record<string, HTMLCanvasElement> = { armor: fakeCanvas };
    if (opts.preCachedVariant)
      sprites['armor-iron'] = fakeCanvas;
    return {
      autotile: {},
      chromakeyBases: opts.withBase ? new Map([['armor', { canvas: fakeCanvas, chromakeyColor: '#ffffff' }]]) : new Map(),
      generatedSpriteKeys: new Set<string>(),
      spriteRefs: {},
      spriteRules: [],
      sprites,
      tintColors: opts.withTint ? new Map([['iron', '#888888']]) : new Map(),
    };
  }

  it('returns the cached variant key when sprites already contains it', () => {
    const source = makeSource({ preCachedVariant: true, withBase: true, withTint: true });
    expect(ensureTintedSprite(source, 'armor', 'iron')).toBe('armor-iron');
  });

  it('returns undefined when the base sprite has no chromakey metadata', () => {
    const source = makeSource({ withBase: false, withTint: true });
    expect(ensureTintedSprite(source, 'armor', 'iron')).toBeUndefined();
    expect(source.sprites['armor-iron']).toBeUndefined();
  });

  it('returns undefined when the tint id is not registered', () => {
    const source = makeSource({ withBase: true, withTint: false });
    expect(ensureTintedSprite(source, 'armor', 'iron')).toBeUndefined();
    expect(source.sprites['armor-iron']).toBeUndefined();
  });

  it('returns undefined for an unknown base sprite key', () => {
    const source = makeSource({ withBase: true, withTint: true });
    expect(ensureTintedSprite(source, 'unknown', 'iron')).toBeUndefined();
  });
});
